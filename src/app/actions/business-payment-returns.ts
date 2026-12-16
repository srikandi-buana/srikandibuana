'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { validasiPengembalian, type CatatanPengembalian } from "@/lib/payment-returns";

/**
 * Pengembalian dana, pembalikan penerimaan, dan sengketa transaksi POS.
 * Catatan register uang yang kembali dan sengketa atas kuitansi pembayaran —
 * tidak mengubah saldo buku besar; penyesuaian laporan keuangan tetap lewat
 * jurnal (termasuk jurnal pembalik) oleh Bendahara.
 */

interface MutationRow {
  id: string;
  [key: string]: unknown;
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function fail(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  console.warn(`[${area}] Unavailable`, errorType);
}

function requireReturnWrite(identity: Awaited<ReturnType<typeof requireIdentity>>): void {
  if (!can(identity, "field:usaha:business:write") && !can(identity, "finance:accounts:write")) {
    redirect("/app");
  }
}

function paymentPath(paymentId: string, result: string): string {
  return `/app/pos/penerimaan/${paymentId}?result=${result}`;
}

function refreshReturns(paymentId: string): void {
  revalidatePath(`/app/pos/penerimaan/${paymentId}`);
  revalidatePath("/app/keuangan/penerimaan");
  revalidatePath("/app/pos");
}

/** Catat pengembalian dana (sebagian/penuh) atau pembalikan penerimaan penuh. */
export async function catatPengembalianPembayaran(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  requireReturnWrite(identity);

  const paymentId = String(formData.get("payment_id") ?? "").trim();
  const kind = String(formData.get("kind") ?? "").trim();
  const amountText = String(formData.get("amount") ?? "").trim();
  const amount = Number(amountText);
  const reason = normalize(String(formData.get("reason") ?? ""));

  if (!validUuid(paymentId)) redirect("/app/keuangan/penerimaan?result=return-invalid");

  let konteks: { nilaKuitasi: number; sudahDitautkan: boolean; catatan: CatatanPengembalian[]; referenceNo: string } | undefined;
  try {
    const sql = getV9Sql();
    const paymentRows = rowsFromResult<{ amount: string; finance_journal_id: string | null; reference_no: string }>(await sql`
      SELECT payment.amount::text, payment.finance_journal_id, payment.reference_no
      FROM v9.business_order_payments AS payment
      WHERE payment.id = ${paymentId}
        AND payment.organization_id = ${identity.organizationId}
        AND payment.field_key = 'usaha'
    `);
    const catatanRows = rowsFromResult<{ kind: CatatanPengembalian["kind"]; amount: string; status: CatatanPengembalian["status"] }>(await sql`
      SELECT refund.kind, refund.amount::text, refund.status
      FROM v9.business_order_payment_refunds AS refund
      WHERE refund.payment_id = ${paymentId}
        AND refund.organization_id = ${identity.organizationId}
    `);
    const payment = paymentRows[0];
    if (!payment) redirect(paymentPath(paymentId, "return-invalid"));
    konteks = {
      nilaKuitasi: Number(payment.amount),
      sudahDitautkan: Boolean(payment.finance_journal_id),
      referenceNo: payment.reference_no,
      catatan: catatanRows.map((row) => ({ kind: row.kind, amount: Number(row.amount), status: row.status })),
    };
  } catch (reason) {
    fail("business-payment-return-context", reason);
    redirect(paymentPath(paymentId, "return-blocked"));
  }
  if (!konteks) redirect(paymentPath(paymentId, "return-blocked"));

  const validasi = validasiPengembalian({
    kind,
    amount,
    reason,
    nilaKuitasi: konteks.nilaKuitasi,
    sudahDitautkan: konteks.sudahDitautkan,
    catatan: konteks.catatan,
  });
  const hasilValidasi: Record<string, string> = {
    invalid: "return-invalid",
    exceeds: "return-exceeds",
    "reversal-partial": "reversal-partial",
    "reversal-linked": "reversal-blocked",
    "reversal-blocked": "reversal-blocked",
    "return-blocked": "return-blocked",
  };
  if (validasi.kode !== "ok") redirect(paymentPath(paymentId, hasilValidasi[validasi.kode]));

  let created: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.business_order_payment_refunds (
          organization_id, field_key, payment_id, kind, amount, reason, recorded_by
        )
        VALUES (
          ${identity.organizationId}, 'usaha', ${paymentId}, ${kind}, ${amount}, ${reason}, ${identity.userId}
        )
        RETURNING id, organization_id, reference_no, kind, amount, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          organization_id,
          ${identity.userId},
          'business_order_payment_refund.recorded',
          'business_order_payment_refund',
          id::text,
          jsonb_build_object(
            'reference_no', reference_no,
            'payment_id', ${paymentId}::text,
            'kind', kind,
            'amount', amount,
            'status', status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;
    created = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("business-payment-return-record", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("cannot exceed the receipt amount")) redirect(paymentPath(paymentId, "return-exceeds"));
    if (message.includes("full receipt amount")) redirect(paymentPath(paymentId, "reversal-partial"));
    if (message.includes("cannot be reversed")) redirect(paymentPath(paymentId, "reversal-blocked"));
    if (message.includes("reversed receipt cannot receive refunds")) redirect(paymentPath(paymentId, "return-blocked"));
    redirect(paymentPath(paymentId, "return-blocked"));
  }

  if (!created) redirect(paymentPath(paymentId, "return-blocked"));
  refreshReturns(paymentId);
  redirect(paymentPath(paymentId, kind === "pembalikan_penerimaan" ? "reversal-recorded" : "return-recorded"));
}

/** Batalkan catatan pengembalian yang masih tercatat (tidak menghapus catatan). */
export async function batalkanPengembalianPembayaran(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  requireReturnWrite(identity);

  const paymentId = String(formData.get("payment_id") ?? "").trim();
  const refundId = String(formData.get("refund_id") ?? "").trim();
  if (!validUuid(paymentId) || !validUuid(refundId)) {
    redirect("/app/keuangan/penerimaan?result=return-invalid");
  }

  let dibatalkan = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.business_order_payment_refunds AS refund
        SET status = 'dibatalkan'
        WHERE refund.id = ${refundId}
          AND refund.organization_id = ${identity.organizationId}
          AND refund.status = 'tercatat'
        RETURNING refund.id, refund.reference_no, refund.amount
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          ${identity.organizationId},
          ${identity.userId},
          'business_order_payment_refund.voided',
          'business_order_payment_refund',
          id::text,
          jsonb_build_object('reference_no', reference_no, 'amount', amount, 'status', 'dibatalkan')
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id
      FROM updated
      INNER JOIN audit ON true
    `;
    dibatalkan = rowsFromResult<MutationRow>(result).length === 1;
  } catch (reason) {
    fail("business-payment-return-void", reason);
    redirect(paymentPath(paymentId, "return-blocked"));
  }

  if (!dibatalkan) redirect(paymentPath(paymentId, "return-void-stale"));
  refreshReturns(paymentId);
  redirect(paymentPath(paymentId, "return-voided"));
}

/** Buka sengketa transaksi POS atas satu kuitansi pembayaran. */
export async function bukaSengketaPembayaran(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  requireReturnWrite(identity);

  const paymentId = String(formData.get("payment_id") ?? "").trim();
  const reason = normalize(String(formData.get("reason") ?? ""));
  if (!validUuid(paymentId) || reason.length < 3 || reason.length > 500) {
    redirect(paymentPath(paymentId, "dispute-invalid"));
  }

  let dibuka: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.business_order_payment_disputes (
          organization_id, field_key, payment_id, reason, opened_by
        )
        VALUES (
          ${identity.organizationId}, 'usaha', ${paymentId}, ${reason}, ${identity.userId}
        )
        RETURNING id, organization_id, reference_no, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          organization_id,
          ${identity.userId},
          'business_order_payment_dispute.opened',
          'business_order_payment_dispute',
          id::text,
          jsonb_build_object('reference_no', reference_no, 'payment_id', ${paymentId}::text, 'status', status)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;
    dibuka = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("business-payment-dispute-open", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("already has an open dispute")) redirect(paymentPath(paymentId, "dispute-duplicate"));
    redirect(paymentPath(paymentId, "dispute-blocked"));
  }

  if (!dibuka) redirect(paymentPath(paymentId, "dispute-blocked"));
  refreshReturns(paymentId);
  redirect(paymentPath(paymentId, "dispute-opened"));
}

/** Selesaikan sengketa: diterima (diselesaikan) atau ditolak, dengan catatan. */
export async function selesaikanSengketaPembayaran(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  requireReturnWrite(identity);

  const paymentId = String(formData.get("payment_id") ?? "").trim();
  const disputeId = String(formData.get("dispute_id") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();
  const resolutionNote = normalize(String(formData.get("resolution_note") ?? ""));
  if (
    !validUuid(paymentId) ||
    !validUuid(disputeId) ||
    (status !== "diselesaikan" && status !== "ditolak") ||
    resolutionNote.length < 3 ||
    resolutionNote.length > 500
  ) {
    redirect(paymentPath(paymentId, "dispute-invalid"));
  }

  let diselesaikan = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.business_order_payment_disputes AS dispute
        SET
          status = ${status},
          resolution_note = ${resolutionNote},
          resolved_by = ${identity.userId},
          resolved_at = now()
        WHERE dispute.id = ${disputeId}
          AND dispute.organization_id = ${identity.organizationId}
          AND dispute.status = 'terbuka'
        RETURNING dispute.id, dispute.reference_no, dispute.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT
          ${identity.organizationId},
          ${identity.userId},
          'business_order_payment_dispute.resolved',
          'business_order_payment_dispute',
          id::text,
          jsonb_build_object('status', 'terbuka'),
          jsonb_build_object('reference_no', reference_no, 'status', status, 'resolution_note', ${resolutionNote}::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id
      FROM updated
      INNER JOIN audit ON true
    `;
    diselesaikan = rowsFromResult<MutationRow>(result).length === 1;
  } catch (reason) {
    fail("business-payment-dispute-resolve", reason);
    redirect(paymentPath(paymentId, "dispute-blocked"));
  }

  if (!diselesaikan) redirect(paymentPath(paymentId, "dispute-stale"));
  refreshReturns(paymentId);
  redirect(paymentPath(paymentId, "dispute-resolved"));
}
