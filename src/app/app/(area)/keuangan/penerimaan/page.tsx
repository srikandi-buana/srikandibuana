import { excerptFromRichHtml } from "@/lib/rich-text";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Notice,
  PageHeader,
  SummaryStrip,
  StatusBadge,
} from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { linkBusinessOrderPaymentJournal } from "@/app/actions/finance";
import { sahkanPembayaranPos } from "@/app/actions/business-payment-posting";

export const metadata: Metadata = { title: "Penerimaan" };

interface ReceiptSummary {
  transaction_count: number;
  posted_count: number;
  submitted_count: number;
  approved_count: number;
  posted_total: string;
}

interface ReceiptRow {
  id: string;
  reference_no: string;
  journal_date: string;
  description: string;
  source_type: string;
  source_reference: string | null;
  status: "draft" | "submitted" | "approved" | "posted" | "rejected";
  amount: string;
  counterpart_accounts: string | null;
}

interface SaleJournalOption {
  id: string;
  reference_no: string;
}

interface UnlinkedPaymentRow {
  id: string;
  reference_no: string;
  payment_date: string;
  amount: string;
  payment_reference: string | null;
  note: string | null;
  order_reference: string;
  customer_name: string;
  register_name: string;
  account_kind: "cash" | "bank" | "e_wallet";
  received_by_name: string;
  journal_options: string;
}

interface ReturnRow {
  id: string;
  reference_no: string;
  payment_id: string;
  receipt_no: string;
  kind: "pengembalian_dana" | "pembalikan_penerimaan";
  amount: string;
  status: "tercatat" | "dibatalkan";
  reason: string;
  created_at: string;
}

interface DisputeRow {
  id: string;
  reference_no: string;
  payment_id: string;
  receipt_no: string;
  status: "terbuka" | "diselesaikan" | "ditolak";
  reason: string;
  resolution_note: string | null;
  created_at: string;
}

const statusLabel: Record<ReceiptRow["status"], string> = {
  draft: "Draf",
  submitted: "Menunggu pemeriksaan",
  approved: "Siap posting",
  posted: "Terposting",
  rejected: "Perlu perbaikan",
};

const statusTone: Record<ReceiptRow["status"], "neutral" | "warning" | "info" | "success" | "danger"> = {
  draft: "neutral",
  submitted: "warning",
  approved: "info",
  posted: "success",
  rejected: "danger",
};

const paymentResultMessages: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
  "payment-linked": { tone: "success", text: "Kuitansi berhasil ditautkan ke jurnal penjualan yang sudah terposting dan cocok." },
  "payment-link-invalid": { tone: "warning", text: "Pilih kuitansi dan jurnal yang valid." },
  "payment-link-mismatch": { tone: "warning", text: "Jurnal tidak cocok. Pastikan sumber Penjualan, referensi kuitansi, jumlah debit kas/bank, dan nilai kredit sama." },
  "payment-link-stale": { tone: "warning", text: "Kuitansi sudah ditautkan atau jurnal tidak lagi memenuhi syarat. Muat ulang halaman." },
  "payment-link-disputed": { tone: "warning", text: "Kuitansi memiliki sengketa terbuka. Selesaikan sengketa pada halaman kuitansi sebelum menautkan jurnal." },
};

const sourceLabel: Record<string, string> = {
  manual: "Jurnal umum",
  cash: "Kas",
  bank: "Bank",
  contribution: "Kontribusi",
  grant: "Hibah / program",
  purchase: "Pengadaan",
  sale: "Penjualan",
  adjustment: "Penyesuaian",
  reversal: "Jurnal pembalik",
};

function rupiah(value: string | number): string {
  const amount = Number(value);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function dateLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

export default async function PenerimaanPage({
  searchParams,
}: {
  searchParams?: Promise<{ result?: string }>;
}) {
  const identity = await requireIdentity("finance:read");
  const canLinkPayment = can(identity, "finance:journal:write");
  const canApprovePayment = can(identity, "finance:journal:approve") || can(identity, "finance:journal:post");
  const params = searchParams ? await searchParams : {};
  const paymentNotice = params.result ? paymentResultMessages[params.result] : undefined;
  let summary: ReceiptSummary | null = null;
  let receipts: ReceiptRow[] = [];
  let unlinkedPayments: UnlinkedPaymentRow[] = [];
  let returnRows: ReturnRow[] = [];
  let disputeRows: DisputeRow[] = [];
  let unavailable = false;

  try {
    const sql = getV9Sql();
    const [summaryResult, rowsResult, paymentResult, returnResult, disputeResult] = await Promise.all([
      sql`
        WITH cash_receipts AS (
          SELECT
            journal.id,
            journal.status,
            COALESCE(sum(line.debit), 0)::numeric(18,2) AS amount
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS line
            ON line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE journal.organization_id = ${identity.organizationId}
            AND EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS cash_account
              WHERE cash_account.organization_id = account.organization_id
                AND cash_account.ledger_account_id = account.id
                AND cash_account.status IN ('active', 'inactive')
            )
            AND line.debit > 0
            AND EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS counterpart_line
              WHERE counterpart_line.organization_id = journal.organization_id
                AND counterpart_line.journal_id = journal.id
                AND counterpart_line.credit > 0
                AND NOT EXISTS (
                  SELECT 1
                  FROM v9.finance_cash_accounts AS counterpart_register
                  WHERE counterpart_register.organization_id = counterpart_line.organization_id
                    AND counterpart_register.ledger_account_id = counterpart_line.account_id
                )
            )
          GROUP BY journal.id, journal.status
        )
        SELECT
          count(*)::int AS transaction_count,
          count(*) FILTER (WHERE status = 'posted')::int AS posted_count,
          count(*) FILTER (WHERE status = 'submitted')::int AS submitted_count,
          count(*) FILTER (WHERE status = 'approved')::int AS approved_count,
          COALESCE(sum(amount) FILTER (WHERE status = 'posted'), 0)::text AS posted_total
        FROM cash_receipts
      `,
      sql`
        SELECT
          journal.id::text AS id,
          journal.reference_no,
          journal.journal_date::text AS journal_date,
          journal.description,
          journal.source_type,
          journal.source_reference,
          journal.status,
          receipt.amount::text AS amount,
          counterpart.accounts AS counterpart_accounts
        FROM v9.finance_journals AS journal
        INNER JOIN LATERAL (
          SELECT COALESCE(sum(line.debit), 0)::numeric(18,2) AS amount
          FROM v9.finance_journal_lines AS line
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
            AND EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS cash_account
              WHERE cash_account.organization_id = account.organization_id
                AND cash_account.ledger_account_id = account.id
                AND cash_account.status IN ('active', 'inactive')
            )
            AND line.debit > 0
            AND EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS counterpart_line
              WHERE counterpart_line.organization_id = journal.organization_id
                AND counterpart_line.journal_id = journal.id
                AND counterpart_line.credit > 0
                AND NOT EXISTS (
                  SELECT 1
                  FROM v9.finance_cash_accounts AS counterpart_register
                  WHERE counterpart_register.organization_id = counterpart_line.organization_id
                    AND counterpart_register.ledger_account_id = counterpart_line.account_id
                )
            )
        ) AS receipt ON receipt.amount > 0
        LEFT JOIN LATERAL (
          SELECT string_agg(
            DISTINCT account.account_code || ' · ' || account.account_name,
            ', '
          ) AS accounts
          FROM v9.finance_journal_lines AS line
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
            AND line.credit > 0
            AND NOT EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS counterpart_register
              WHERE counterpart_register.organization_id = account.organization_id
                AND counterpart_register.ledger_account_id = account.id
            )
        ) AS counterpart ON true
        WHERE journal.organization_id = ${identity.organizationId}
        ORDER BY journal.journal_date DESC, journal.created_at DESC
        LIMIT 100
      `,
      sql`
        SELECT
          payment.id::text AS id,
          payment.reference_no,
          payment.payment_date::text AS payment_date,
          payment.amount::text AS amount,
          payment.payment_reference,
          payment.note,
          order_row.reference_no AS order_reference,
          order_row.customer_name_snapshot AS customer_name,
          cash_account.display_name AS register_name,
          cash_account.account_kind,
          COALESCE(person.full_name, received_account.email) AS received_by_name,
          COALESCE((
            SELECT json_agg(jsonb_build_object(
              'id', journal.id::text,
              'reference_no', journal.reference_no
            ) ORDER BY journal.created_at DESC)
            FROM v9.finance_journals AS journal
            WHERE journal.organization_id = payment.organization_id
              AND journal.source_type = 'sale'
              AND journal.source_reference = payment.reference_no
              AND journal.status = 'posted'
              AND journal.total_debit = payment.amount
              AND journal.total_credit = payment.amount
              AND (
                SELECT COALESCE(sum(line.debit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND line.account_id = cash_account.ledger_account_id
              ) = payment.amount
              AND (
                SELECT COALESCE(sum(line.debit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND EXISTS (
                    SELECT 1
                    FROM v9.finance_cash_accounts AS register
                    WHERE register.organization_id = line.organization_id
                      AND register.ledger_account_id = line.account_id
                  )
              ) = payment.amount
              AND (
                SELECT COALESCE(sum(line.credit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND EXISTS (
                    SELECT 1
                    FROM v9.finance_cash_accounts AS register
                    WHERE register.organization_id = line.organization_id
                      AND register.ledger_account_id = line.account_id
                  )
              ) = 0
              AND (
                SELECT COALESCE(sum(line.credit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND NOT EXISTS (
                    SELECT 1
                    FROM v9.finance_cash_accounts AS register
                    WHERE register.organization_id = line.organization_id
                      AND register.ledger_account_id = line.account_id
                  )
              ) = payment.amount
          ), '[]'::json)::text AS journal_options
        FROM v9.business_order_payments AS payment
        INNER JOIN v9.business_orders AS order_row
          ON order_row.id = payment.order_id
          AND order_row.organization_id = payment.organization_id
          AND order_row.field_key = payment.field_key
        INNER JOIN v9.finance_cash_accounts AS cash_account
          ON cash_account.id = payment.cash_account_id
          AND cash_account.organization_id = payment.organization_id
        INNER JOIN v9.user_accounts AS received_account
          ON received_account.id = payment.received_by
        LEFT JOIN v9.people AS person
          ON person.id = received_account.person_id
        WHERE payment.organization_id = ${identity.organizationId}
          AND payment.finance_journal_id IS NULL
        ORDER BY payment.payment_date DESC, payment.created_at DESC
        LIMIT 100
      `,
      sql`
        SELECT
          refund.id::text, refund.reference_no, refund.payment_id::text,
          payment.reference_no AS receipt_no, refund.kind, refund.amount::text,
          refund.status, refund.reason, refund.created_at::text
        FROM v9.business_order_payment_refunds AS refund
        INNER JOIN v9.business_order_payments AS payment
          ON payment.id = refund.payment_id
          AND payment.organization_id = refund.organization_id
        WHERE refund.organization_id = ${identity.organizationId}
        ORDER BY refund.created_at DESC, refund.id DESC
        LIMIT 20
      `,
      sql`
        SELECT
          dispute.id::text, dispute.reference_no, dispute.payment_id::text,
          payment.reference_no AS receipt_no, dispute.status, dispute.reason,
          dispute.resolution_note, dispute.created_at::text
        FROM v9.business_order_payment_disputes AS dispute
        INNER JOIN v9.business_order_payments AS payment
          ON payment.id = dispute.payment_id
          AND payment.organization_id = dispute.organization_id
        WHERE dispute.organization_id = ${identity.organizationId}
        ORDER BY dispute.created_at DESC, dispute.id DESC
        LIMIT 20
      `,
    ]);

    summary = rowsFromResult<ReceiptSummary>(summaryResult)[0] ?? null;
    receipts = rowsFromResult<ReceiptRow>(rowsResult);
    unlinkedPayments = rowsFromResult<UnlinkedPaymentRow>(paymentResult);
    returnRows = rowsFromResult<ReturnRow>(returnResult);
    disputeRows = rowsFromResult<DisputeRow>(disputeResult);
  } catch (reason) {
    unavailable = true;
    console.warn("[finance-receipts] Source unavailable", safeErrorType(reason));
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Keuangan"
        title="Penerimaan"
        description="Daftar jurnal yang mendebit akun kas atau bank organisasi. Nilai penerimaan yang diakui sebagai realisasi hanya berasal dari jurnal terposting."
        actions={<Badge tone="neutral">Baca dari buku jurnal</Badge>}
      />

      {paymentNotice ? (
        <div className="mb-4">
          <Notice tone={paymentNotice.tone} title="Penautan kuitansi POS">{paymentNotice.text}</Notice>
        </div>
      ) : null}

      {unavailable ? (
        <div className="mb-4">
          <Notice tone="warning" title="Data penerimaan belum dapat dimuat">
            Sumber jurnal keuangan sedang tidak tersedia. Nilai transaksi disembunyikan sampai koneksi
            pulih agar gangguan layanan tidak dianggap sebagai saldo nol.
          </Notice>
        </div>
      ) : null}

      {summary ? (
        <>
          <Card className="mt-4">
            <CardHeader
              title="Kuitansi POS belum dibukukan"
              subtitle={`${unlinkedPayments.length} kuitansi menunggu pengesahan untuk posting jurnal otomatis atau penautan manual · belum masuk total penerimaan buku besar`}
              action={<Badge tone={unlinkedPayments.length ? "warning" : "success"}>{unlinkedPayments.length} belum ditautkan</Badge>}
            />
            {unlinkedPayments.length ? (
              <div className="divide-y divide-line">
                {unlinkedPayments.map((payment) => {
                  let options: SaleJournalOption[] = [];
                  try {
                    const parsed: unknown = JSON.parse(payment.journal_options);
                    if (Array.isArray(parsed)) {
                      options = parsed.filter((item): item is SaleJournalOption =>
                        !!item && typeof item === "object" &&
                        typeof (item as SaleJournalOption).id === "string" &&
                        typeof (item as SaleJournalOption).reference_no === "string"
                      );
                    }
                  } catch {
                    options = [];
                  }
                  return (
                    <article key={payment.id} className="grid gap-3 px-4 py-3 xl:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] text-muted2">{payment.reference_no}</span>
                          <Badge tone="warning">Belum dibukukan</Badge>
                        </div>
                        <div className="mt-1 text-[12px] font-semibold text-ink">{payment.order_reference} · {payment.customer_name}</div>
                        <div className="mt-0.5 text-[10.5px] text-muted2">
                          {dateLabel(payment.payment_date)} · {payment.register_name} · {payment.account_kind === "cash" ? "Tunai" : payment.account_kind === "bank" ? "Bank" : "Dompet digital"}
                        </div>
                        <div className="mt-1 text-[10px] text-muted2">Diterima oleh {payment.received_by_name}</div>
                        {payment.payment_reference ? <div className="mt-1 text-[10px] text-muted2">Referensi pembayaran: {payment.payment_reference}</div> : null}
                        {payment.note ? <div className="mt-1 text-[10.5px] text-muted">Catatan: {excerptFromRichHtml(payment.note)}</div> : null}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[13px] font-semibold tabular-nums text-ink">{rupiah(payment.amount)}</div>
                          <Link href={`/app/pos/penerimaan/${payment.id}`} className="text-[10px] font-semibold text-primary-700 hover:underline">Lihat kuitansi</Link>
                        </div>
                      </div>
                      <div className="rounded-lg border border-line bg-paper p-3">
                        {canApprovePayment ? (
                          <form action={sahkanPembayaranPos} className="mb-2.5 border-b border-line pb-2.5">
                            <input type="hidden" name="payment_id" value={payment.id} />
                            <button type="submit" className="sb-btn sb-btn-primary !h-8 w-full text-[10px]">
                              Sahkan &amp; posting jurnal otomatis
                            </button>
                            <p className="mt-1.5 text-[9.5px] leading-relaxed text-muted2">
                              Pengesah harus berbeda dari penerima uang. Jurnal penjualan POS terposting
                              otomatis sebesar nilai kuitansi.
                            </p>
                          </form>
                        ) : null}
                        {canLinkPayment ? options.length ? (
                          <form action={linkBusinessOrderPaymentJournal} className="space-y-2">
                            <input type="hidden" name="payment_id" value={payment.id} />
                            <label htmlFor={`payment-journal-${payment.id}`} className="block text-[10px] font-semibold text-muted">
                              Jurnal Penjualan terposting yang cocok
                            </label>
                            <select id={`payment-journal-${payment.id}`} name="journal_id" required defaultValue="" className="sb-input !h-9 text-[10.5px]">
                              <option value="" disabled>Pilih nomor jurnal</option>
                              {options.map((option) => <option key={option.id} value={option.id}>{option.reference_no}</option>)}
                            </select>
                            <button type="submit" className="sb-btn sb-btn-primary !h-8 w-full text-[10px]">Tautkan jurnal terposting</button>
                            <p className="text-[9.5px] leading-relaxed text-muted2">Database akan memeriksa sumber Penjualan, referensi kuitansi, nilai, dan register kas/bank sebelum menautkan.</p>
                          </form>
                        ) : (
                          <div className="text-[10.5px] leading-relaxed text-muted">
                            Belum ditemukan jurnal Penjualan yang sudah terposting dengan referensi kuitansi ini. Buat jurnal melalui Jurnal & Posting menggunakan sumber <strong>Penjualan</strong> dan referensi kuitansi persis seperti nomor di atas.
                            <Link href="/app/keuangan/jurnal" className="mt-2 inline-flex font-semibold text-primary-700">Buka Jurnal & Posting</Link>
                          </div>
                        ) : (
                          <p className="text-[10.5px] leading-relaxed text-muted">Akses penautan jurnal memerlukan hak tulis Jurnal & Posting pada modul Keuangan.</p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="p-4">
                <EmptyState title="Tidak ada kuitansi POS yang belum dibukukan" body="Kuitansi yang belum ditautkan ke jurnal akan muncul di sini. Nilainya tidak dicampur ke total penerimaan terposting." />
              </div>
            )}
          </Card>

          <div id="daftar-penerimaan">
          <Card className="mt-4">
            <CardHeader title="Daftar penerimaan" subtitle={`${receipts.length} jurnal terbaru dengan mutasi debit kas/bank`} />
            {receipts.length ? (
              <div className="sb-scroll">
                <table className="sb-table min-w-[900px]">
                  <thead>
                    <tr><th>Nomor / tanggal</th><th>Keterangan</th><th>Sumber</th><th>Akun lawan</th><th className="num">Nilai</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {receipts.map((receipt) => (
                      <tr key={receipt.id}>
                        <td className="whitespace-nowrap">
                          <div className="font-mono text-[10.5px] text-muted">{receipt.reference_no}</div>
                          <div className="mt-0.5 text-[10px] text-muted2">{dateLabel(receipt.journal_date)}</div>
                        </td>
                        <td className="max-w-[260px]">
                          <div className="font-medium text-ink">{excerptFromRichHtml(receipt.description)}</div>
                          {receipt.source_reference ? <div className="mt-0.5 text-[10px] text-muted2">Referensi {receipt.source_reference}</div> : null}
                        </td>
                        <td className="text-muted">{sourceLabel[receipt.source_type] ?? receipt.source_type}</td>
                        <td className="max-w-[220px] text-muted">{receipt.counterpart_accounts ?? "—"}</td>
                        <td className="num whitespace-nowrap font-medium">{rupiah(receipt.amount)}</td>
                        <td><StatusBadge status={statusLabel[receipt.status]} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-5 py-10">
                <EmptyState title="Belum ada penerimaan tercatat" body="Jurnal dengan mutasi debit kas/bank akan muncul di sini setelah disimpan. Nilai penerimaan baru masuk ke total setelah jurnal diposting." />
              </div>
            )}
          </Card>

          </div>

          <Card className="mt-4">
            <CardHeader
              title="Pengembalian & sengketa POS"
              subtitle={`${returnRows.length} catatan pengembalian terbaru · ${disputeRows.length} sengketa terbaru — register uang, bukan jurnal`}
              action={<Badge tone={disputeRows.some((row) => row.status === "terbuka") ? "warning" : "success"}>{disputeRows.filter((row) => row.status === "terbuka").length} sengketa terbuka</Badge>}
            />
            {returnRows.length || disputeRows.length ? (
              <div className="space-y-4 p-4">
                {returnRows.length ? (
                  <div className="sb-scroll">
                    <table className="sb-table min-w-[720px]">
                      <thead>
                        <tr><th>Nomor</th><th>Kuitansi</th><th>Jenis</th><th className="num">Nilai</th><th>Status</th><th>Alasan</th></tr>
                      </thead>
                      <tbody>
                        {returnRows.map((row) => (
                          <tr key={row.id}>
                            <td className="whitespace-nowrap">
                              <div className="font-mono text-[10.5px] text-muted">{row.reference_no}</div>
                              <div className="mt-0.5 text-[10px] text-muted2">{dateLabel(row.created_at)}</div>
                            </td>
                            <td>
                              <Link href={`/app/pos/penerimaan/${row.payment_id}`} className="font-mono text-[10.5px] font-semibold text-primary-700">
                                {row.receipt_no}
                              </Link>
                            </td>
                            <td className="text-muted">{row.kind === "pengembalian_dana" ? "Pengembalian dana" : "Pembalikan penerimaan"}</td>
                            <td className="num whitespace-nowrap font-medium">{rupiah(row.amount)}</td>
                            <td><StatusBadge status={row.status === "tercatat" ? "Tercatat" : "Dibatalkan"} /></td>
                            <td className="max-w-[220px] text-muted">{row.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {disputeRows.length ? (
                  <div className="sb-scroll">
                    <table className="sb-table min-w-[720px]">
                      <thead>
                        <tr><th>Nomor</th><th>Kuitansi</th><th>Status</th><th>Alasan sengketa</th><th>Penyelesaian</th></tr>
                      </thead>
                      <tbody>
                        {disputeRows.map((row) => (
                          <tr key={row.id}>
                            <td className="whitespace-nowrap">
                              <div className="font-mono text-[10.5px] text-muted">{row.reference_no}</div>
                              <div className="mt-0.5 text-[10px] text-muted2">{dateLabel(row.created_at)}</div>
                            </td>
                            <td>
                              <Link href={`/app/pos/penerimaan/${row.payment_id}`} className="font-mono text-[10.5px] font-semibold text-primary-700">
                                {row.receipt_no}
                              </Link>
                            </td>
                            <td>
                              <StatusBadge status={row.status === "terbuka" ? "Terbuka" : row.status === "diselesaikan" ? "Diselesaikan" : "Ditolak"} />
                            </td>
                            <td className="max-w-[220px] text-muted">{row.reason}</td>
                            <td className="max-w-[220px] text-muted">{row.resolution_note ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="p-4">
                <EmptyState title="Belum ada pengembalian atau sengketa" body="Pengembalian dana, pembalikan penerimaan, dan sengketa dicatat dari halaman kuitansi POS masing-masing pembayaran." />
              </div>
            )}
          </Card>

          <div className="mt-4">
            <Notice tone="info" title="Pemisahan kuitansi dan buku besar">
              Kuitansi POS membuktikan uang diterima dan disimpan di register penerimaan. Kuitansi belum
              menjadi jurnal atau saldo buku besar sampai Bendahara menautkannya ke jurnal Penjualan yang
              telah terposting. Nilai pada ringkasan penerimaan hanya berasal dari jurnal terposting.
            </Notice>
          </div>

          <SummaryStrip
            title="Ringkasan penerimaan"
            subtitle="Angka ringkas dengan arah tindak lanjut — proses dari daftar penerimaan di atas."
            items={[
              { label: "Penerimaan terposting", value: rupiah(summary.posted_total), note: "Kas/bank dari jurnal terposting", href: "#daftar-penerimaan", action: "Buka daftar penerimaan" },
              { label: "Jumlah transaksi", value: summary.transaction_count, note: "Semua status · maksimal 100 ditampilkan", href: "#daftar-penerimaan", action: "Telusuri transaksi" },
              { label: "Sudah terposting", value: summary.posted_count, note: "Masuk ke buku besar", href: "#daftar-penerimaan", action: "Periksa jurnal terposting" },
              { label: "Menunggu proses", value: summary.submitted_count + summary.approved_count, note: `${summary.submitted_count} diperiksa · ${summary.approved_count} siap posting`, href: "#daftar-penerimaan", action: "Proses sekarang" },
            ]}
          />
        </>
      ) : null}
    </div>
  );
}
