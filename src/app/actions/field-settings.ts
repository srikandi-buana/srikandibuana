"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { FIELDS_BY_SLUG } from "@/config/fields";

export async function saveFieldSettings(_state: { message: string }, formData: FormData) {
  const identity = await requireIdentity();
  // Structural settings belong to organization leadership (Matriks 2.4:
  // "Ketua/Admin Organisasi saja"), not field:* holders and not the platform
  // administrator (Gap G1 — no business data for platform admin). Super user
  // (pendiri) termasuk leadership — kunci super_admin dibuka lewat migrasi.
  if (!["super_admin", "organization_admin", "chair"].includes(identity.roleKey)) {
    return { message: "Hanya pengurus organisasi berwenang yang dapat mengubah pengaturan bidang." };
  }
  const field = String(formData.get("field_key") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const shortName = String(formData.get("short_name") ?? "").trim();
  const mandate = String(formData.get("mandate") ?? "").trim();
  const version = String(formData.get("version") ?? "");
  if (!FIELDS_BY_SLUG[field] || name.length < 3 || name.length > 200 || shortName.length < 2 || shortName.length > 80 || mandate.length < 3 || mandate.length > 5000 || !version || version.length > 64 || !Number.isFinite(Date.parse(version))) {
    return { message: "Isian tidak valid. Periksa nama, nama singkat, mandat, dan versi data." };
  }
  try {
    const sql = getV9Sql();
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH before_row AS MATERIALIZED (
        SELECT * FROM v9.field_applications
        WHERE organization_id = ${identity.organizationId} AND field_key = ${field}
          AND updated_at = ${version}::timestamptz
        FOR UPDATE
      ), changed AS (
        UPDATE v9.field_applications AS app
        SET name = ${name}, short_name = ${shortName}, mandate = ${mandate}, updated_at = clock_timestamp()
        FROM before_row
        WHERE app.organization_id = before_row.organization_id AND app.field_key = before_row.field_key
          AND app.updated_at = before_row.updated_at
        RETURNING app.*
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'field.settings.updated', 'field_application', changed.field_key,
          jsonb_build_object('name', before_row.name, 'short_name', before_row.short_name, 'mandate', before_row.mandate),
          jsonb_build_object('name', changed.name, 'short_name', changed.short_name, 'mandate', changed.mandate)
        FROM changed JOIN before_row USING (organization_id, field_key) RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { message: "Data berubah atau tidak tersedia. Muat ulang sebelum menyimpan agar perubahan petugas lain tidak tertimpa." };
    revalidatePath(`/app/bidang/${field}`, 'layout');
    revalidatePath('/app');
    revalidatePath('/');
    return { message: "Pengaturan tersimpan dan tercatat dalam riwayat." };
  } catch {
    console.error('[field-settings] save failed');
    return { message: "Perubahan gagal disimpan. Tidak ada status sukses lokal; muat ulang atau coba kembali." };
  }
}

function isIsoDate(value: string): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Editor struktur & masa jabatan bidang: mencatat dasar keputusan (nomor dan
 * tanggal SK), koordinator definitif, serta masa jabatan sebagai kolom data
 * organisasi. Mengikuti aturan yang sama dengan pengaturan bidang (Matriks
 * 2.4 — Ketua/Admin Organisasi saja), dilindungi penimpaan versi lama, dan
 * diaudit. Mengosongkan isian berarti mengembalikan status "belum dicatat".
 */
export async function saveFieldStructure(_state: { message: string }, formData: FormData) {
  const identity = await requireIdentity();
  if (!["super_admin", "organization_admin", "chair"].includes(identity.roleKey)) {
    return { message: "Hanya pengurus organisasi berwenang yang dapat mengubah struktur bidang." };
  }
  const field = String(formData.get("field_key") ?? "");
  const version = String(formData.get("version") ?? "");
  const decisionNumber = String(formData.get("decision_number") ?? "").trim();
  const decisionDate = String(formData.get("decision_date") ?? "").trim();
  const decisionNote = String(formData.get("decision_note") ?? "").trim();
  const coordinatorName = String(formData.get("coordinator_name") ?? "").trim();
  const coordinatorNote = String(formData.get("coordinator_note") ?? "").trim();
  const periodStart = String(formData.get("period_start") ?? "").trim();
  const periodEnd = String(formData.get("period_end") ?? "").trim();
  const opt = (value: string) => (value ? value : null);
  if (
    !FIELDS_BY_SLUG[field] || !version || version.length > 64 || !Number.isFinite(Date.parse(version)) ||
    decisionNumber.length > 200 || decisionNote.length > 1000 ||
    coordinatorName.length > 200 || coordinatorNote.length > 500 ||
    !isIsoDate(decisionDate) || !isIsoDate(periodStart) || !isIsoDate(periodEnd)
  ) {
    return { message: "Isian tidak valid. Periksa nomor keputusan, tanggal, koordinator, dan masa jabatan." };
  }
  if (periodStart && periodEnd && periodEnd < periodStart) {
    return { message: "Masa jabatan tidak valid: tanggal akhir sebelum tanggal mulai." };
  }
  try {
    const sql = getV9Sql();
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH before_row AS MATERIALIZED (
        SELECT * FROM v9.field_applications
        WHERE organization_id = ${identity.organizationId} AND field_key = ${field}
          AND updated_at = ${version}::timestamptz
        FOR UPDATE
      ), changed AS (
        UPDATE v9.field_applications AS app
        SET decision_number = ${opt(decisionNumber)},
            decision_date = ${opt(decisionDate)}::date,
            decision_note = ${opt(decisionNote)},
            coordinator_name = ${opt(coordinatorName)},
            coordinator_note = ${opt(coordinatorNote)},
            period_start = ${opt(periodStart)}::date,
            period_end = ${opt(periodEnd)}::date,
            updated_at = clock_timestamp()
        FROM before_row
        WHERE app.organization_id = before_row.organization_id AND app.field_key = before_row.field_key
          AND app.updated_at = before_row.updated_at
        RETURNING app.*
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'field.structure.updated', 'field_application', changed.field_key,
          jsonb_build_object('decision_number', before_row.decision_number, 'decision_date', before_row.decision_date,
            'coordinator_name', before_row.coordinator_name, 'period_start', before_row.period_start, 'period_end', before_row.period_end),
          jsonb_build_object('decision_number', changed.decision_number, 'decision_date', changed.decision_date,
            'coordinator_name', changed.coordinator_name, 'period_start', changed.period_start, 'period_end', changed.period_end)
        FROM changed JOIN before_row USING (organization_id, field_key) RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { message: "Data berubah atau tidak tersedia. Muat ulang sebelum menyimpan agar perubahan petugas lain tidak tertimpa." };
    revalidatePath(`/app/bidang/${field}`, 'layout');
    revalidatePath('/app');
    return { message: "Struktur dan masa jabatan tersimpan dan tercatat dalam riwayat." };
  } catch {
    console.error('[field-structure] save failed');
    return { message: "Perubahan gagal disimpan. Tidak ada status sukses lokal; muat ulang atau coba kembali." };
  }
}
