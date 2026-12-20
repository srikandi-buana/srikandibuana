"use server";

import { randomUUID } from "node:crypto";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { can } from "@/lib/identity";
import { validasiAlasanTolak, validasiKanal, validasiNominal } from "@/lib/pembayaran-digital";

type MutationResult = { ok: boolean; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function muatKlaimUntukVerifikasi(claimId: string) {
  const sql = getV9Sql();
  const [baris] = rowsFromResult<{
    id: string; organization_id: string; field_key: string; status: string;
    created_by: string | null; order_id: string; amount: number; label: string;
  }>(await sql`
    SELECT c.id::text AS id, c.organization_id::text AS organization_id, c.field_key, c.status,
      c.created_by::text AS created_by, c.order_id::text AS order_id, c.amount, ch.label
    FROM v9.payment_channel_claims AS c
    INNER JOIN v9.payment_channels AS ch ON ch.id = c.channel_id
    WHERE c.id = ${claimId}::uuid
    LIMIT 1
  `);
  return baris ?? null;
}

/** Daftarkan kanal pembayaran digital (QRIS / VA). Guard: `field:usaha:manage`. */
export async function createPaymentChannel(input: {
  kind: string; label: string; provider?: string; accountNumber?: string; holderName?: string;
  instructions?: string; qrAssetId?: string | null;
}): Promise<MutationResult> {
  const identity = await requireIdentity("field:usaha:manage");
  const validasi = validasiKanal(input);
  if (!validasi.valid) return { ok: false, message: validasi.alasan ?? "Data kanal tidak sah." };
  const qrAssetId = input?.qrAssetId ? String(input.qrAssetId).trim() : null;
  if (qrAssetId !== null && !UUID.test(qrAssetId)) return { ok: false, message: "Aset gambar QRIS tidak valid." };
  const hasil = validasi.hasil!;

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH eligible AS (
        SELECT a.id
        FROM v9.file_assets AS a
        WHERE a.id = ${qrAssetId}::uuid
          AND a.organization_id = ${identity.organizationId}
          AND a.mime_type IN ('image/png', 'image/jpeg', 'image/webp')
        LIMIT 1
      ), inserted AS (
        INSERT INTO v9.payment_channels (
          organization_id, field_key, kind, label, provider, account_number, holder_name,
          qr_asset_id, instructions, created_by, updated_by
        )
        VALUES (
          ${identity.organizationId}, 'usaha', ${hasil.kind}, ${hasil.label}, ${hasil.provider},
          ${hasil.accountNumber}, ${hasil.holderName},
          (SELECT id FROM eligible), ${hasil.instructions}, ${identity.userId}, ${identity.userId}
        )
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId},
          'payment_channel.created', 'payment_channel', inserted.id::text,
          jsonb_build_object('kind', ${hasil.kind}::text, 'label', ${hasil.label}::text,
            'provider', ${hasil.provider}::text, 'account_number', ${hasil.accountNumber}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Kanal belum dapat disimpan. Periksa gambar QRIS lalu coba lagi." };
    return { ok: true, message: "Kanal pembayaran digital terdaftar." };
  } catch (reason) {
    console.warn("[pembayaran-digital] create channel failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Label kanal sudah terpakai atau penyimpanan gagal. Ubah label lalu coba lagi." };
  }
}

/** Perbarui data kanal (termasuk gambar QRIS). Guard: `field:usaha:manage`. */
export async function updatePaymentChannel(input: {
  channelId: string; kind: string; label: string; provider?: string; accountNumber?: string;
  holderName?: string; instructions?: string; qrAssetId?: string | null;
}): Promise<MutationResult> {
  const channelId = String(input?.channelId ?? "").trim();
  if (!UUID.test(channelId)) return { ok: false, message: "Kanal tidak valid." };
  const validasi = validasiKanal(input);
  if (!validasi.valid) return { ok: false, message: validasi.alasan ?? "Data kanal tidak sah." };
  const identity = await requireIdentity("field:usaha:manage");
  const hasil = validasi.hasil!;
  const qrAssetId = input?.qrAssetId ? String(input.qrAssetId).trim() : null;
  if (qrAssetId !== null && !UUID.test(qrAssetId)) return { ok: false, message: "Aset gambar QRIS tidak valid." };

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH eligible AS (
        SELECT a.id
        FROM v9.file_assets AS a
        WHERE a.id = ${qrAssetId}::uuid
          AND a.organization_id = ${identity.organizationId}
          AND a.mime_type IN ('image/png', 'image/jpeg', 'image/webp')
        LIMIT 1
      ), updated AS (
        UPDATE v9.payment_channels
        SET kind = ${hasil.kind}, label = ${hasil.label}, provider = ${hasil.provider},
          account_number = ${hasil.accountNumber}, holder_name = ${hasil.holderName},
          qr_asset_id = CASE WHEN ${qrAssetId}::text IS NULL THEN qr_asset_id ELSE (SELECT id FROM eligible) END,
          instructions = ${hasil.instructions}, updated_by = ${identity.userId}, updated_at = now()
        WHERE id = ${channelId}::uuid AND organization_id = ${identity.organizationId}
          AND (${qrAssetId}::text IS NULL OR (SELECT id FROM eligible) IS NOT NULL)
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT updated.organization_id, ${identity.userId},
          'payment_channel.updated', 'payment_channel', updated.id::text,
          jsonb_build_object('kind', ${hasil.kind}::text, 'label', ${hasil.label}::text,
            'provider', ${hasil.provider}::text, 'account_number', ${hasil.accountNumber}::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Kanal tidak ditemukan atau perubahan belum dapat disimpan." };
    return { ok: true, message: "Kanal pembayaran diperbarui." };
  } catch {
    return { ok: false, message: "Label kanal sudah terpakai atau perubahan belum dapat disimpan." };
  }
}

/** Aktifkan/nonaktifkan kanal (klaim baru hanya untuk kanal aktif). */
export async function setPaymentChannelActive(channelId: string, active: boolean, reason: string): Promise<MutationResult> {
  const kunci = String(channelId ?? "").trim();
  const alasan = String(reason ?? "").trim();
  if (!UUID.test(kunci) || alasan.length < 3 || alasan.length > 500) {
    return { ok: false, message: "Kanal atau alasan perubahan (3–500 karakter) tidak valid." };
  }
  const identity = await requireIdentity("field:usaha:manage");
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE v9.payment_channels
        SET is_active = ${active}::boolean, updated_by = ${identity.userId}, updated_at = now()
        WHERE id = ${kunci}::uuid AND organization_id = ${identity.organizationId} AND is_active <> ${active}::boolean
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT updated.organization_id, ${identity.userId},
          'payment_channel.status_changed', 'payment_channel', updated.id::text,
          jsonb_build_object('is_active', ${!active}::boolean),
          jsonb_build_object('is_active', ${active}::boolean, 'reason', ${alasan}::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) return { ok: false, message: "Kanal tidak ditemukan atau sudah berstatus demikian." };
    return { ok: true, message: active ? "Kanal diaktifkan." : "Kanal dinonaktifkan; klaim baru tidak lagi diterima." };
  } catch {
    return { ok: false, message: "Perubahan status kanal belum dapat disimpan." };
  }
}

/**
 * Ajukan klaim "sudah bayar via QRIS/VA" beserta bukti transfer (aset gambar).
 * Klaim berstatus `menunggu_verifikasi` — bukan pembayaran sampai diverifikasi.
 * Guard: kasir (`pos:sell`) atau penulis bisnis bidang usaha.
 */
export async function ajukanKlaimPembayaran(input: {
  orderId: string; channelId: string; amount: number; payerNote?: string; proofAssetId: string;
}): Promise<MutationResult & { claimId?: string }> {
  const identity = await requireIdentity();
  if (!can(identity, "pos:sell") && !can(identity, "field:usaha:business:write")) {
    return { ok: false, message: "Hanya kasir atau pengelola usaha yang dapat mengajukan klaim pembayaran." };
  }
  const orderId = String(input?.orderId ?? "").trim();
  const channelId = String(input?.channelId ?? "").trim();
  const proofAssetId = String(input?.proofAssetId ?? "").trim();
  const payerNote = String(input?.payerNote ?? "").trim();
  if (!UUID.test(orderId) || !UUID.test(channelId) || !UUID.test(proofAssetId) || payerNote.length > 300) {
    return { ok: false, message: "Periksa pesanan, kanal, bukti transfer, dan catatan." };
  }
  const nominal = validasiNominal(input?.amount);
  if (!nominal.valid) return { ok: false, message: nominal.alasan ?? "Nominal tidak sah." };

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH order_ok AS MATERIALIZED (
        SELECT o.id, o.organization_id
        FROM v9.business_orders AS o
        WHERE o.id = ${orderId}::uuid
          AND o.organization_id = ${identity.organizationId}
          AND o.field_key = 'usaha'
          AND o.status = 'fulfilled'
        LIMIT 1
      ), channel_ok AS MATERIALIZED (
        SELECT ch.id
        FROM v9.payment_channels AS ch
        INNER JOIN order_ok ON true
        WHERE ch.id = ${channelId}::uuid
          AND ch.organization_id = ${identity.organizationId}
          AND ch.is_active = true
        LIMIT 1
      ), proof_ok AS MATERIALIZED (
        SELECT a.id
        FROM v9.file_assets AS a
        INNER JOIN order_ok ON true
        WHERE a.id = ${proofAssetId}::uuid
          AND a.organization_id = ${identity.organizationId}
          AND a.mime_type IN ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')
          AND NOT EXISTS (
            SELECT 1 FROM v9.payment_channel_claims AS c WHERE c.proof_asset_id = a.id
          )
        LIMIT 1
      ), inserted AS (
        INSERT INTO v9.payment_channel_claims (
          organization_id, field_key, order_id, channel_id, amount, payer_note, proof_asset_id, created_by
        )
        SELECT order_ok.organization_id, 'usaha', order_ok.id, channel_ok.id,
          ${nominal.hasil}::numeric, ${payerNote}, proof_ok.id, ${identity.userId}
        FROM order_ok
        INNER JOIN channel_ok ON true
        INNER JOIN proof_ok ON true
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId},
          'payment_claim.submitted', 'payment_channel_claim', inserted.id::text,
          jsonb_build_object('order_id', ${orderId}::text, 'channel_id', ${channelId}::text,
            'amount', ${nominal.hasil}::float8)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ok: false, message: "Klaim tidak dapat diajukan: pesanan belum lunas dicatat, kanal nonaktif, atau bukti tidak sah/terpakai." };
    }
    return { ok: true, message: "Klaim pembayaran diajukan — menunggu verifikasi pengurus terhadap mutasi bank/e-wallet.", claimId: rows[0].id };
  } catch (reason) {
    console.warn("[pembayaran-digital] claim failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Klaim belum dapat disimpan." };
  }
}

/**
 * Verifikasi klaim terhadap mutasi nyata (manusia, tanpa verifikasi otomatis):
 * - diterima → pembayaran dicatat ke `business_order_payments` (pemicu batas
 *   total & register tetap berlaku) dan klaim terkaitkan ke pembayaran itu;
 * - ditolak → alasan 3–500 karakter wajib.
 * Pemisahan tugas: penerima klaim TIDAK boleh memverifikasi klaimnya sendiri.
 */
export async function verifikasiKlaimPembayaran(input: {
  claimId: string; accept: boolean; reason?: string; cashAccountId?: string;
}): Promise<MutationResult> {
  const claimId = String(input?.claimId ?? "").trim();
  const terima = input?.accept === true;
  const alasanTolak = validasiAlasanTolak(input?.reason);
  if (!UUID.test(claimId)) return { ok: false, message: "Klaim tidak valid." };
  if (!terima && !alasanTolak.valid) return { ok: false, message: alasanTolak.alasan ?? "Alasan penolakan tidak sah." };
  const cashAccountId = String(input?.cashAccountId ?? "").trim();
  if (terima && !UUID.test(cashAccountId)) {
    return { ok: false, message: "Pilih register kas/bank/e-wallet tujuan penerimaan uang." };
  }

  const klaim = await muatKlaimUntukVerifikasi(claimId);
  if (!klaim) return { ok: false, message: "Klaim tidak ditemukan." };
  const identity = await requireIdentity(`field:${klaim.field_key}:business:write`);
  if (klaim.organization_id !== identity.organizationId) return { ok: false, message: "Klaim tidak ditemukan." };
  if (klaim.status !== "menunggu_verifikasi") {
    return { ok: false, message: "Klaim sudah diputuskan sebelumnya. Tidak ada perubahan yang disimpan." };
  }
  if (klaim.created_by && klaim.created_by === identity.userId) {
    return { ok: false, message: "Penerima klaim tidak boleh memverifikasi klaimnya sendiri — minta pengurus lain memeriksa." };
  }

  const sql = getV9Sql();
  if (!terima) {
    try {
      const rows = rowsFromResult<{ id: string }>(await sql`
        WITH updated AS (
          UPDATE v9.payment_channel_claims
          SET status = 'ditolak', verified_by = ${identity.userId}, verified_at = now(),
            reject_reason = ${alasanTolak.hasil}
          WHERE id = ${claimId}::uuid AND status = 'menunggu_verifikasi'
          RETURNING id, organization_id
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
          SELECT updated.organization_id, ${identity.userId},
            'payment_claim.rejected', 'payment_channel_claim', updated.id::text,
            jsonb_build_object('status', 'menunggu_verifikasi'),
            jsonb_build_object('status', 'ditolak', 'reason', ${alasanTolak.hasil}::text)
          FROM updated
          RETURNING id
        )
        SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
      `);
      if (!rows[0]) return { ok: false, message: "Klaim sudah diputuskan oleh proses lain." };
      return { ok: true, message: "Klaim ditolak dengan alasan yang tercatat." };
    } catch {
      return { ok: false, message: "Keputusan belum dapat disimpan." };
    }
  }

  try {
    const idempotency = randomUUID();
    const rows = rowsFromResult<{ id: string; payment_id: string }>(await sql`
      WITH order_lock AS MATERIALIZED (
        SELECT o.id, o.total_amount
        FROM v9.business_orders AS o
        WHERE o.id = ${klaim.order_id}::uuid
        FOR UPDATE
      ), register_ok AS MATERIALIZED (
        SELECT c.id
        FROM v9.finance_cash_accounts AS c
        WHERE c.id = ${cashAccountId}::uuid
          AND c.organization_id = ${identity.organizationId}
          AND c.status = 'active'
          AND c.currency_code = 'IDR'
        LIMIT 1
      ), paid AS MATERIALIZED (
        SELECT COALESCE(sum(p.amount), 0)::numeric(18,2) AS paid_total
        FROM v9.business_order_payments AS p
        WHERE p.order_id = ${klaim.order_id}::uuid
      ), inserted AS (
        INSERT INTO v9.business_order_payments (
          organization_id, field_key, order_id, cash_account_id,
          payment_date, amount, payment_reference, note, received_by, idempotency_key
        )
        SELECT ${identity.organizationId}, 'usaha', order_lock.id, register_ok.id,
          current_date, ${klaim.amount}::numeric, ${klaim.label}, ${"klaim " + claimId.slice(0, 8)},
          ${identity.userId}, ${idempotency}::uuid
        FROM order_lock
        INNER JOIN register_ok ON true
        INNER JOIN paid ON true
        WHERE paid.paid_total + ${klaim.amount}::numeric <= order_lock.total_amount
        RETURNING id, organization_id
      ), updated AS (
        UPDATE v9.payment_channel_claims
        SET status = 'diterima', verified_by = ${identity.userId}, verified_at = now(),
          payment_id = inserted.id
        FROM inserted
        WHERE payment_channel_claims.id = ${claimId}::uuid
          AND payment_channel_claims.status = 'menunggu_verifikasi'
        RETURNING payment_channel_claims.id, payment_channel_claims.organization_id
      ), audit_claim AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT updated.organization_id, ${identity.userId},
          'payment_claim.approved', 'payment_channel_claim', updated.id::text,
          jsonb_build_object('status', 'menunggu_verifikasi'),
          jsonb_build_object('status', 'diterima', 'payment_id', inserted.id::text)
        FROM updated
        INNER JOIN inserted ON true
        RETURNING id
      ), audit_payment AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId},
          'business_order_payment.recorded', 'business_order_payment', inserted.id::text,
          jsonb_build_object('amount', ${klaim.amount}::float8, 'source', 'payment_claim'::text,
            'claim_id', ${claimId}::text)
        FROM inserted
        RETURNING id
      )
      SELECT updated.id::text AS id, inserted.id::text AS payment_id
      FROM updated
      INNER JOIN inserted ON true
    `);
    if (!rows[0]) {
      return { ok: false, message: "Pembayaran tidak dapat dicatatkan: register tidak aktif/IDR, total melebihi tagihan pesanan, atau klaim sudah diputuskan." };
    }
    return { ok: true, message: "Klaim diterima — pembayaran tercatat dan bukti terkaitkan ke penerimaan uang." };
  } catch (reason) {
    console.warn("[pembayaran-digital] verify failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Pembayaran tidak dapat dicatatkan. Periksa register tujuan dan sisa tagihan pesanan." };
  }
}
