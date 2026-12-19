"use server";

import { createHash, randomBytes } from "node:crypto";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";
import { validasiAmbang, type PetaAmbang } from "@/lib/sensor";

type MutationResult = { ok: boolean; message: string; token?: string };

const KODE_PERANGKAT = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;
const JENIS_SASARAN = new Set(["lahan", "kolam", "kandang", "lainnya"]);
const STATUS_BARU = new Set(["active", "paused", "retired"]);

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Daftarkan perangkat sensor baru. Token perangkat dibuat di sini dan
 * **hanya ditampilkan sekali** — yang disimpan sistem hanyalah hash-nya.
 * Guard: `field:<bidang>:manage`.
 */
export async function createSensorDevice(input: {
  fieldKey: string;
  deviceCode: string;
  name: string;
  targetKind: string;
  targetLabel?: string;
  locationNote?: string;
  thresholds?: unknown;
}): Promise<MutationResult> {
  const fieldKey = String(input?.fieldKey ?? "").trim();
  const deviceCode = String(input?.deviceCode ?? "").trim();
  const name = String(input?.name ?? "").trim();
  const targetKind = String(input?.targetKind ?? "").trim();
  const targetLabel = String(input?.targetLabel ?? "").trim();
  const locationNote = String(input?.locationNote ?? "").trim();
  const identity = await requireIdentity(`field:${fieldKey}:manage`);

  if (!FIELDS_BY_SLUG[fieldKey] || !KODE_PERANGKAT.test(deviceCode) || name.length < 2 || name.length > 120 ||
      !JENIS_SASARAN.has(targetKind) || targetLabel.length > 160 || locationNote.length > 300) {
    return { ok: false, message: "Periksa kode perangkat, nama, jenis sasaran, dan catatan lokasi." };
  }
  let petaAmbang: PetaAmbang = {};
  if (input?.thresholds !== undefined && input?.thresholds !== null) {
    const validasi = validasiAmbang(input.thresholds);
    if (!validasi.valid) return { ok: false, message: validasi.alasan ?? "Ambang batas tidak sah." };
    petaAmbang = validasi.hasil ?? {};
  }

  const token = `sens_${randomBytes(36).toString("base64url")}`;
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH inserted AS (
        INSERT INTO v9.sensor_devices (
          organization_id, field_key, device_code, name, target_kind, target_label,
          location_note, secret_hash, thresholds, created_by, updated_by
        )
        VALUES (
          ${identity.organizationId}, ${fieldKey}, ${deviceCode}, ${name}, ${targetKind}, ${targetLabel},
          ${locationNote}, ${hashToken(token)}, ${JSON.stringify(petaAmbang)}::jsonb,
          ${identity.userId}, ${identity.userId}
        )
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId},
          'sensor_device.created', 'sensor_device', inserted.id::text,
          jsonb_build_object('device_code', ${deviceCode}::text, 'name', ${name}::text,
            'target_kind', ${targetKind}::text, 'field_key', ${fieldKey}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Perangkat tidak dapat didaftarkan. Periksa data lalu coba lagi." };
    return {
      ok: true,
      message: "Perangkat terdaftar. Salin token di bawah sekarang — token hanya ditampilkan sekali ini.",
      token,
    };
  } catch (reason) {
    console.warn("[sensor-device] create failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Kode perangkat sudah terpakai atau pendaftaran gagal. Ubah kode lalu coba lagi." };
  }
}

/**
 * Ubah status perangkat (aktifkan / jeda / pensiunkan) dengan alasan tercatat.
 * Guard: `field:<bidang>:manage` pada bidang perangkat.
 */
export async function updateSensorDeviceStatus(
  deviceId: string,
  status: string,
  reason: string,
): Promise<MutationResult> {
  const id = String(deviceId ?? "").trim();
  const tujuan = String(status ?? "").trim();
  const alasan = String(reason ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !STATUS_BARU.has(tujuan)) {
    return { ok: false, message: "Perangkat atau status tujuan tidak valid." };
  }
  if (alasan.length < 3 || alasan.length > 500) {
    return { ok: false, message: "Alasan perubahan status wajib diisi (3–500 karakter)." };
  }

  const sql = getV9Sql();
  const [perangkat] = rowsFromResult<{ id: string; field_key: string; status: string; organization_id: string }>(await sql`
    SELECT id::text AS id, field_key, status, organization_id::text AS organization_id
    FROM v9.sensor_devices WHERE id = ${id}::uuid LIMIT 1
  `);
  if (!perangkat) return { ok: false, message: "Perangkat tidak ditemukan." };
  const identity = await requireIdentity(`field:${perangkat.field_key}:manage`);
  if (perangkat.status === tujuan) {
    return { ok: false, message: "Perangkat sudah berstatus demikian. Tidak ada perubahan yang disimpan." };
  }

  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE v9.sensor_devices
        SET status = ${tujuan}, updated_by = ${identity.userId}, updated_at = now()
        WHERE id = ${id}::uuid AND status <> ${tujuan}
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT updated.organization_id, ${identity.userId},
          'sensor_device.status_changed', 'sensor_device', updated.id::text,
          jsonb_build_object('status', ${perangkat.status}::text),
          jsonb_build_object('status', ${tujuan}::text, 'reason', ${alasan}::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Status perangkat berubah oleh proses lain. Muat ulang lalu coba lagi." };
    return { ok: true, message: `Status perangkat kini ${tujuan}.` };
  } catch {
    return { ok: false, message: "Perubahan status belum dapat disimpan." };
  }
}

/**
 * Perbarui ambang batas per perangkat (tanpa ambang bawaan yang dikarang —
 * kosongkan metrik untuk menghapus klaim ambangnya).
 */
export async function updateSensorThresholds(deviceId: string, thresholds: unknown): Promise<MutationResult> {
  const id = String(deviceId ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { ok: false, message: "Perangkat tidak valid." };
  }
  const validasi = validasiAmbang(thresholds);
  if (!validasi.valid) return { ok: false, message: validasi.alasan ?? "Ambang batas tidak sah." };

  const sql = getV9Sql();
  const [perangkat] = rowsFromResult<{ id: string; field_key: string; thresholds: unknown; organization_id: string }>(await sql`
    SELECT id::text AS id, field_key, thresholds, organization_id::text AS organization_id
    FROM v9.sensor_devices WHERE id = ${id}::uuid LIMIT 1
  `);
  if (!perangkat) return { ok: false, message: "Perangkat tidak ditemukan." };
  const identity = await requireIdentity(`field:${perangkat.field_key}:manage`);

  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE v9.sensor_devices
        SET thresholds = ${JSON.stringify(validasi.hasil ?? {})}::jsonb, updated_by = ${identity.userId}, updated_at = now()
        WHERE id = ${id}::uuid
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT updated.organization_id, ${identity.userId},
          'sensor_device.thresholds_changed', 'sensor_device', updated.id::text,
          ${JSON.stringify(perangkat.thresholds ?? {})}::jsonb,
          ${JSON.stringify(validasi.hasil ?? {})}::jsonb
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Ambang batas belum dapat disimpan." };
    return { ok: true, message: "Ambang batas perangkat diperbarui." };
  } catch {
    return { ok: false, message: "Ambang batas belum dapat disimpan." };
  }
}

/**
 * Ganti token perangkat (token lama langsung tidak berlaku). Token baru
 * hanya ditampilkan sekali.
 */
export async function rotateSensorSecret(deviceId: string): Promise<MutationResult> {
  const id = String(deviceId ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { ok: false, message: "Perangkat tidak valid." };
  }
  const sql = getV9Sql();
  const [perangkat] = rowsFromResult<{ id: string; field_key: string; organization_id: string }>(await sql`
    SELECT id::text AS id, field_key, organization_id::text AS organization_id
    FROM v9.sensor_devices WHERE id = ${id}::uuid LIMIT 1
  `);
  if (!perangkat) return { ok: false, message: "Perangkat tidak ditemukan." };
  const identity = await requireIdentity(`field:${perangkat.field_key}:manage`);

  const token = `sens_${randomBytes(36).toString("base64url")}`;
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE v9.sensor_devices
        SET secret_hash = ${hashToken(token)}, updated_by = ${identity.userId}, updated_at = now()
        WHERE id = ${id}::uuid
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT updated.organization_id, ${identity.userId},
          'sensor_device.secret_rotated', 'sensor_device', updated.id::text,
          jsonb_build_object('rotated', true)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Token belum dapat diganti." };
    return {
      ok: true,
      message: "Token baru dibuat. Token lama langsung tidak berlaku. Salin token baru sekarang — hanya ditampilkan sekali.",
      token,
    };
  } catch {
    return { ok: false, message: "Token belum dapat diganti." };
  }
}
