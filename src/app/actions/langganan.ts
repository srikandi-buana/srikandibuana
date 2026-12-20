"use server";

import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { isTierKey, type TierKey } from "@/config/subscription-plans";

export interface HasilLangganan {
  ok: boolean;
  message: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS_LANGGANAN = new Set(["aktif", "masa_tenggang", "berakhir"]);

/**
 * Tetapkan/ubah langganan organisasi (paket + status + masa berlaku).
 * Guard: **super admin platform** — keputusan komersial, bukan kewenangan pengurus
 * organisasi. Penagihan uang dikelola manual di luar platform; aksi ini mencatat
 * KEPUTUSAN langganan, bukan pembayaran. Audit permanen (`subscription.changed`).
 */
export async function setLanggananOrganisasi(input: {
  organizationId: string;
  tier: string;
  status: string;
  validUntil?: string | null;
  alasan: string;
}): Promise<HasilLangganan> {
  const identity = await requireIdentity();
  if (identity.roleKey !== "super_admin") {
    return { ok: false, message: "Hanya super admin platform yang dapat mengubah langganan organisasi." };
  }

  const organizationId = String(input?.organizationId ?? "").trim();
  const tier = String(input?.tier ?? "").trim();
  const status = String(input?.status ?? "").trim();
  const alasan = String(input?.alasan ?? "").trim();
  const validUntil = String(input?.validUntil ?? "").trim() || null;

  if (!UUID.test(organizationId)) return { ok: false, message: "Organisasi tidak valid." };
  if (!isTierKey(tier)) return { ok: false, message: "Paket tidak dikenal. Pilih Dasar, Pro, atau Lembaga." };
  if (!STATUS_LANGGANAN.has(status)) {
    return { ok: false, message: "Status tidak dikenal. Pilih aktif, masa_tenggang, atau berakhir." };
  }
  if (alasan.length < 3 || alasan.length > 500) {
    return { ok: false, message: "Alasan perubahan wajib diisi 3–500 karakter." };
  }
  if (validUntil !== null && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) {
    return { ok: false, message: "Tanggal berakhir harus format YYYY-MM-DD (atau kosong untuk tanpa batas)." };
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ tier: string; status: string }>(await sql`
      WITH existing AS (
        SELECT s.tier, s.status, s.valid_until
        FROM v9.organization_subscriptions AS s
        WHERE s.organization_id = ${organizationId}::uuid
        LIMIT 1
      ), upserted AS (
        INSERT INTO v9.organization_subscriptions (
          organization_id, tier, status, valid_from, valid_until, granted_by, grant_reason
        )
        VALUES (
          ${organizationId}::uuid, ${tier}, ${status}, current_date, ${validUntil}::date,
          ${identity.userId}::uuid, ${alasan}
        )
        ON CONFLICT (organization_id) DO UPDATE SET
          tier = EXCLUDED.tier,
          status = EXCLUDED.status,
          valid_until = EXCLUDED.valid_until,
          granted_by = EXCLUDED.granted_by,
          grant_reason = EXCLUDED.grant_reason,
          updated_at = now()
        RETURNING organization_id, tier, status
      ), audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT upserted.organization_id, ${identity.userId}::uuid,
          'subscription.changed', 'organization_subscription', upserted.organization_id::text,
          jsonb_build_object('tier', existing.tier::text, 'status', existing.status::text,
            'valid_until', existing.valid_until::text),
          jsonb_build_object('tier', upserted.tier::text, 'status', upserted.status::text,
            'valid_until', ${validUntil}::text, 'reason', ${alasan}::text)
        FROM upserted
        LEFT JOIN existing ON true
        RETURNING id
      )
      SELECT upserted.tier, upserted.status FROM upserted INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Perubahan langganan belum dapat disimpan. Coba lagi." };
    return {
      ok: true,
      message: `Langganan organisasi kini paket ${rows[0].tier} (${rows[0].status}).`,
    };
  } catch (reason) {
    console.warn("[langganan] set failed", reason instanceof Error ? reason.name : "UnknownError");
    return {
      ok: false,
      message: "Perubahan langganan belum dapat disimpan. Periksa masa berlaku (tidak boleh sebelum tanggal mulai) lalu coba lagi.",
    };
  }
}
