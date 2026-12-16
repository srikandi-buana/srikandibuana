'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { validasiPersetujuanPembayaran, pesanGalatPosting, type CatatanPengembalianPosting } from "@/lib/payment-posting";

/**
 * Pengesahan pembayaran POS dan posting jurnal penjualan otomatis (migrasi
 * 0099). Setelah pembayaran disahkan oleh pemeriksa kedua (bukan penerima
 * uang), fungsi DB v9.post_business_order_payment_sale_journal membuat dan
 * memposting jurnal penjualan POS ke buku besar dalam satu transaksi — debit
 * register kas/bank, kredit Pendapatan Penjualan Produk (4-1000), sebesar nilai kuitansi
 * persis (kontrak penautan 0031). Kuitansi tetap dokumen terpisah dari jurnal
 * penjualan; koreksi memakai pengembalian dana (0098) dan jurnal pembalik.
 */

interface MutationRow {
  id: string;
  [key: string]: unknown;
}

function fail(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  console.warn(`[${area}] Unavailable`, errorType);
}

function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function requireApprovalWrite(identity: Awaited<ReturnType<typeof requireIdentity>>): void {
  if (!can(identity, "finance:journal:approve") && !can(identity, "finance:journal:post")) {
    redirect("/app");
  }
}

function paymentPath(paymentId: string, result: string): string {
  return `/app/pos/penerimaan/${paymentId}?result=${result}`;
}

export async function sahkanPembayaranPos(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  requireApprovalWrite(identity);

  const paymentId = String(formData.get("payment_id") ?? "").trim();
  if (!validUuid(paymentId)) redirect("/app/pos/penerimaan?result=payment-approve-invalid");

  let konteks: {
    amount: number;
    approvedAt: string | null;
    financeJournalId: string | null;
    catatan: CatatanPengembalianPosting[];
    sengketaTerbuka: boolean;
    penerimaId: string;
  } | undefined;
  let ditemukan = false;
  try {
    const sql = getV9Sql();
    const paymentRows = rowsFromResult<{
      amount: string;
      approved_at: string | null;
      finance_journal_id: string | null;
      received_by: string;
    }>(await sql`
      SELECT payment.amount::text AS amount, payment.approved_at::text AS approved_at,
        payment.finance_journal_id::text AS finance_journal_id,
        payment.received_by::text AS received_by
      FROM v9.business_order_payments AS payment
      WHERE payment.id = ${paymentId}::uuid
        AND payment.organization_id = ${identity.organizationId}::uuid
        AND payment.field_key = 'usaha'
    `);
    const paymentRow = paymentRows[0];
    if (paymentRow) {
      ditemukan = true;
      const catatan = rowsFromResult<CatatanPengembalianPosting>(await sql`
        SELECT refund.kind, refund.amount::text AS amount, refund.status
        FROM v9.business_order_payment_refunds AS refund
        WHERE refund.payment_id = ${paymentId}::uuid
          AND refund.organization_id = ${identity.organizationId}::uuid
          AND refund.status = 'tercatat'
      `).map((row) => ({ kind: row.kind, amount: Number(row.amount), status: row.status }));
      const sengketaRows = rowsFromResult<{ n: number }>(await sql`
        SELECT count(*)::int AS n
        FROM v9.business_order_payment_disputes AS dispute
        WHERE dispute.payment_id = ${paymentId}::uuid
          AND dispute.organization_id = ${identity.organizationId}::uuid
          AND dispute.status = 'terbuka'
      `);
      konteks = {
        amount: Number(paymentRow.amount),
        approvedAt: paymentRow.approved_at,
        financeJournalId: paymentRow.finance_journal_id,
        catatan,
        sengketaTerbuka: (sengketaRows[0]?.n ?? 0) > 0,
        penerimaId: paymentRow.received_by,
      };
    }
  } catch (reason) {
    fail("business-payment-approve-context", reason);
    redirect(paymentPath(paymentId, "payment-approve-blocked"));
  }
  if (!ditemukan || !konteks) redirect(paymentPath(paymentId, "payment-approve-invalid"));

  const hasil = validasiPersetujuanPembayaran({
    ...konteks,
    pengesahId: identity.userId,
  });
  if (hasil.kode !== "ok") redirect(paymentPath(paymentId, `payment-approve-${hasil.kode}`));

  try {
    const sql = getV9Sql();
    rowsFromResult<MutationRow>(await sql`
      SELECT v9.post_business_order_payment_sale_journal(
        ${paymentId}::uuid,
        ${identity.organizationId}::uuid,
        ${identity.userId}::uuid
      ) AS result
    `);
  } catch (reason) {
    fail("business-payment-approve", reason);
    const pesan = reason instanceof Error ? reason.message : "";
    redirect(paymentPath(paymentId, `payment-approve-${pesanGalatPosting(pesan)}`));
  }

  revalidatePath("/app/pos/penerimaan");
  revalidatePath("/app/keuangan/penerimaan");
  revalidatePath("/app/keuangan/jurnal");
  redirect(paymentPath(paymentId, "payment-approved"));
}
