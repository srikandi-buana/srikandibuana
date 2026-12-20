"use server";

import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { validasiStatistik, validasiTitikAnotasi } from "@/lib/citra-lahan";

type MutationResult = { ok: boolean; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUMBER = new Set(["drone", "manual", "lainnya"]);

/**
 * Catatkan capture citra lahan baru (langkah 50). Berkasnya sudah diunggah
 * lewat `POST /api/files` (kategori `citra-lahan`) — aksi ini menambatkan
 * aset tersebut ke catatan capture beserta waktu pengambilan menurut
 * pengunggah. Guard: `field:<bidang>:data:write`.
 */
export async function registerCitraCapture(input: {
  fieldKey: string;
  assetId: string;
  plotId?: string | null;
  capturedAt: string;
  altitudeM?: number | null;
  source?: string;
  note?: string;
}): Promise<MutationResult & { captureId?: string }> {
  const fieldKey = String(input?.fieldKey ?? "").trim();
  const assetId = String(input?.assetId ?? "").trim();
  const plotId = input?.plotId ? String(input.plotId).trim() : null;
  const source = String(input?.source ?? "drone").trim();
  const note = String(input?.note ?? "").trim();
  const identity = await requireIdentity(`field:${fieldKey}:data:write`);

  if (!UUID.test(assetId) || (plotId !== null && !UUID.test(plotId)) || !SUMBER.has(source) || note.length > 500) {
    return { ok: false, message: "Periksa aset, petak, sumber, dan catatan capture." };
  }
  const capturedAt = new Date(String(input?.capturedAt ?? ""));
  if (Number.isNaN(capturedAt.getTime())) return { ok: false, message: "Waktu pengambilan tidak sah." };
  if (capturedAt.getTime() > Date.now() + 5 * 60_000) {
    return { ok: false, message: "Waktu pengambilan tidak boleh di masa depan." };
  }
  const altitudeRaw = input?.altitudeM;
  const altitudeM = altitudeRaw === null || altitudeRaw === undefined || altitudeRaw === ("" as unknown) ? null : Number(altitudeRaw);
  if (altitudeM !== null && (!Number.isFinite(altitudeM) || altitudeM < 0 || altitudeM > 10000)) {
    return { ok: false, message: "Ketinggian harus 0–10.000 meter atau dikosongkan." };
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH eligible AS (
        SELECT a.id
        FROM v9.file_assets AS a
        WHERE a.id = ${assetId}::uuid
          AND a.organization_id = ${identity.organizationId}
          AND a.mime_type IN ('image/png', 'image/jpeg', 'image/webp')
          AND NOT EXISTS (
            SELECT 1 FROM v9.field_imagery_captures AS c WHERE c.asset_id = a.id
          )
        LIMIT 1
      ), inserted AS (
        INSERT INTO v9.field_imagery_captures (
          organization_id, field_key, asset_id, plot_id, captured_at, altitude_m, source, note, created_by
        )
        SELECT ${identity.organizationId}, ${fieldKey}, eligible.id, ${plotId}::uuid,
          ${capturedAt.toISOString()}::timestamptz, ${altitudeM}::float8, ${source}, ${note}, ${identity.userId}
        FROM eligible
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId},
          'imagery.capture_registered', 'field_imagery_capture', inserted.id::text,
          jsonb_build_object('asset_id', ${assetId}::text, 'captured_at', ${capturedAt.toISOString()}::text,
            'source', ${source}::text, 'field_key', ${fieldKey}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ok: false, message: "Aset tidak sah (bukan gambar organisasi ini, sudah terpakai capture lain, atau tidak ditemukan)." };
    }
    return { ok: true, message: "Capture citra tercatat.", captureId: rows[0].id };
  } catch (reason) {
    console.warn("[citra-lahan] register failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Capture belum dapat disimpan. Periksa petak tujuan lalu coba lagi." };
  }
}

/**
 * Simpan anotasi + statistik warna terukur (diukur dari piksel nyata di
 * peramban pengguna). Statistik diperiksa ulang rentangnya; indeks kehijauan
 * dihitung ulang di server agar konsisten dengan rumusnya.
 */
export async function simpanAnotasiCitra(input: {
  captureId: string;
  label: string;
  note?: string;
  points: unknown;
  stats: unknown;
}): Promise<MutationResult & { annotationId?: string }> {
  const captureId = String(input?.captureId ?? "").trim();
  const label = String(input?.label ?? "").trim();
  const note = String(input?.note ?? "").trim();
  if (!UUID.test(captureId) || label.length < 2 || label.length > 80 || note.length > 300) {
    return { ok: false, message: "Periksa capture, label anotasi (2–80 karakter), dan catatan." };
  }
  const titik = validasiTitikAnotasi(input?.points);
  if (!titik.valid) return { ok: false, message: titik.alasan ?? "Titik anotasi tidak sah." };
  const statistik = validasiStatistik(input?.stats);
  if (!statistik.valid) return { ok: false, message: statistik.alasan ?? "Statistik warna tidak sah." };

  const sql = getV9Sql();
  const [capture] = rowsFromResult<{ id: string; field_key: string; organization_id: string }>(await sql`
    SELECT id::text AS id, field_key, organization_id::text AS organization_id
    FROM v9.field_imagery_captures WHERE id = ${captureId}::uuid LIMIT 1
  `);
  if (!capture) return { ok: false, message: "Capture tidak ditemukan." };
  const identity = await requireIdentity(`field:${capture.field_key}:data:write`);
  if (capture.organization_id !== identity.organizationId) {
    return { ok: false, message: "Capture tidak ditemukan." };
  }

  try {
    const hasil = statistik.hasil!;
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH inserted AS (
        INSERT INTO v9.field_imagery_annotations (
          organization_id, capture_id, label, note, points, mean_r, mean_g, mean_b, greenness, pixel_count, created_by
        )
        VALUES (
          ${identity.organizationId}, ${captureId}::uuid, ${label}, ${note},
          ${JSON.stringify(titik.hasil)}::jsonb,
          ${hasil.meanR}::float8, ${hasil.meanG}::float8, ${hasil.meanB}::float8,
          ${hasil.greenness}::float8, ${hasil.pixelCount}, ${identity.userId}
        )
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId},
          'imagery.annotation_saved', 'field_imagery_annotation', inserted.id::text,
          jsonb_build_object('label', ${label}::text, 'greenness', ${hasil.greenness}::float8,
            'pixel_count', ${hasil.pixelCount}::int, 'capture_id', ${captureId}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Anotasi belum dapat disimpan." };
    return { ok: true, message: "Anotasi tersimpan beserta statistik warna terukur.", annotationId: rows[0].id };
  } catch (reason) {
    console.warn("[citra-lahan] annotate failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Anotasi belum dapat disimpan." };
  }
}

/** Hapus capture beserta seluruh anotasi (audit tercatat; aset berkas tetap di arsip). */
export async function hapusCitraCapture(captureId: string, reason: string): Promise<MutationResult> {
  const kunci = String(captureId ?? "").trim();
  const alasan = String(reason ?? "").trim();
  if (!UUID.test(kunci)) return { ok: false, message: "Objek tidak valid." };
  if (alasan.length < 3 || alasan.length > 500) {
    return { ok: false, message: "Alasan penghapusan wajib diisi (3–500 karakter)." };
  }
  const sql = getV9Sql();
  const [baris] = rowsFromResult<{ id: string; field_key: string; organization_id: string }>(await sql`
    SELECT id::text AS id, field_key, organization_id::text AS organization_id
    FROM v9.field_imagery_captures WHERE id = ${kunci}::uuid LIMIT 1
  `);
  if (!baris) return { ok: false, message: "Objek tidak ditemukan." };
  const identity = await requireIdentity(`field:${baris.field_key}:manage`);
  if (baris.organization_id !== identity.organizationId) return { ok: false, message: "Objek tidak ditemukan." };

  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH deleted AS (
        DELETE FROM v9.field_imagery_captures
        WHERE id = ${kunci}::uuid
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT deleted.organization_id, ${identity.userId},
          'imagery.capture_deleted', 'field_imagery_capture', deleted.id::text,
          jsonb_build_object('capture_id', ${kunci}::text),
          jsonb_build_object('deleted', true, 'reason', ${alasan}::text)
        FROM deleted
        RETURNING id
      )
      SELECT deleted.id::text AS id FROM deleted INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Objek sudah terhapus atau tidak dapat dihapus." };
    return { ok: true, message: "Capture beserta anotasi dihapus; aset berkas tetap di arsip." };
  } catch {
    return { ok: false, message: "Penghapusan belum dapat disimpan." };
  }
}

/** Hapus satu anotasi citra (audit tercatat). */
export async function hapusAnotasiCitra(annotationId: string, reason: string): Promise<MutationResult> {
  const kunci = String(annotationId ?? "").trim();
  const alasan = String(reason ?? "").trim();
  if (!UUID.test(kunci)) return { ok: false, message: "Objek tidak valid." };
  if (alasan.length < 3 || alasan.length > 500) {
    return { ok: false, message: "Alasan penghapusan wajib diisi (3–500 karakter)." };
  }
  const sql = getV9Sql();
  const [baris] = rowsFromResult<{ id: string; field_key: string; organization_id: string }>(await sql`
    SELECT a.id::text AS id, cap.field_key, a.organization_id::text AS organization_id
    FROM v9.field_imagery_annotations AS a
    INNER JOIN v9.field_imagery_captures AS cap ON cap.id = a.capture_id
    WHERE a.id = ${kunci}::uuid LIMIT 1
  `);
  if (!baris) return { ok: false, message: "Objek tidak ditemukan." };
  const identity = await requireIdentity(`field:${baris.field_key}:data:write`);
  if (baris.organization_id !== identity.organizationId) return { ok: false, message: "Objek tidak ditemukan." };

  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH deleted AS (
        DELETE FROM v9.field_imagery_annotations
        WHERE id = ${kunci}::uuid
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT deleted.organization_id, ${identity.userId},
          'imagery.annotation_deleted', 'field_imagery_annotation', deleted.id::text,
          jsonb_build_object('annotation_id', ${kunci}::text),
          jsonb_build_object('deleted', true, 'reason', ${alasan}::text)
        FROM deleted
        RETURNING id
      )
      SELECT deleted.id::text AS id FROM deleted INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Objek sudah terhapus atau tidak dapat dihapus." };
    return { ok: true, message: "Anotasi dihapus." };
  } catch {
    return { ok: false, message: "Penghapusan belum dapat disimpan." };
  }
}
