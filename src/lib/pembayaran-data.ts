/**
 * Pembaca data pembayaran digital (langkah 51) — dipakai seksi web.
 * Hanya SELECT: kanal, antrean klaim, dan pilihan form (pesanan, register).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";

export type KanalBayar = {
  id: string;
  kind: string;
  label: string;
  provider: string;
  accountNumber: string;
  holderName: string;
  qrAssetId: string | null;
  instructions: string;
  isActive: boolean;
};

export type KlaimBayar = {
  id: string;
  orderId: string;
  orderRef: string;
  channelLabel: string;
  amount: number;
  payerNote: string;
  proofAssetId: string;
  status: string;
  rejectReason: string | null;
  createdAt: string;
  creatorName: string | null;
};

export async function muatKanalBayar(organizationId: string): Promise<KanalBayar[]> {
  const sql = getV9Sql();
  return rowsFromResult<KanalBayar>(await sql`
    SELECT id::text AS id, kind, label, provider,
      account_number AS "accountNumber", holder_name AS "holderName",
      qr_asset_id::text AS "qrAssetId", instructions, is_active AS "isActive"
    FROM v9.payment_channels
    WHERE organization_id = ${organizationId}
    ORDER BY is_active DESC, label
  `);
}

export async function muatAntreanKlaim(organizationId: string): Promise<KlaimBayar[]> {
  const sql = getV9Sql();
  return rowsFromResult<KlaimBayar>(await sql`
    SELECT c.id::text AS id, c.order_id::text AS "orderId", o.reference_no AS "orderRef",
      ch.label AS "channelLabel", c.amount, c.payer_note AS "payerNote",
      c.proof_asset_id::text AS "proofAssetId", c.status, c.reject_reason AS "rejectReason",
      c.created_at AS "createdAt", p.full_name AS "creatorName"
    FROM v9.payment_channel_claims AS c
    INNER JOIN v9.payment_channels AS ch ON ch.id = c.channel_id
    INNER JOIN v9.business_orders AS o ON o.id = c.order_id
    LEFT JOIN v9.user_accounts AS u ON u.id = c.created_by
    LEFT JOIN v9.people AS p ON p.id = u.person_id
    WHERE c.organization_id = ${organizationId}
    ORDER BY (c.status = 'menunggu_verifikasi') DESC, c.created_at DESC
    LIMIT 100
  `);
}

/** Pesanan berstatus fulfilled yang belum lunas (kandidat klaim bayar digital). */
export async function muatPesananTerbuka(organizationId: string): Promise<Array<{ id: string; referenceNo: string; total: number; paid: number }>> {
  const sql = getV9Sql();
  return rowsFromResult<{ id: string; referenceNo: string; total: number; paid: number }>(await sql`
    SELECT o.id::text AS id, o.reference_no AS "referenceNo", o.total_amount AS total,
      COALESCE((SELECT sum(p.amount) FROM v9.business_order_payments AS p WHERE p.order_id = o.id), 0) AS paid
    FROM v9.business_orders AS o
    WHERE o.organization_id = ${organizationId}
      AND o.field_key = 'usaha'
      AND o.status = 'fulfilled'
    ORDER BY o.created_at DESC
    LIMIT 50
  `);
}

/** Register kas/bank/e-wallet aktif ber-IDR (tujuan penerimaan uang saat klaim diterima). */
export async function muatRegisterAktif(organizationId: string): Promise<Array<{ id: string; name: string }>> {
  const sql = getV9Sql();
  return rowsFromResult<{ id: string; name: string }>(await sql`
    SELECT id::text AS id, display_name AS name
    FROM v9.finance_cash_accounts
    WHERE organization_id = ${organizationId}
      AND status = 'active'
      AND currency_code = 'IDR'
    ORDER BY name
  `);
}
