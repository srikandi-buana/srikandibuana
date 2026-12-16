import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Scale } from "lucide-react";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Notice,
  PageHeader,
  SummaryStrip,
} from "@/components/ui";
import { InvoiceRegisterPanel } from "@/components/keuangan/invoice-register-panel";
import {
  type InvoiceTampil,
  type UmurTagihan,
  ringkasanPerPihak,
  umurTagihan,
} from "@/lib/invoice-aging";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { formatIDR } from "@/lib/format";

export const metadata: Metadata = { title: "Piutang & Utang" };

interface BalanceRow {
  account_code: string;
  account_name: string;
  account_type: string;
  group_label: string;
  normal_balance: "debit" | "credit";
  debit_total: string;
  credit_total: string;
  balance: string;
  journal_count: number;
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

export default async function PiutangUtangPage() {
  const identity = await requireIdentity("finance:read");
  let accounts: BalanceRow[] = [];
  let unavailable = false;

  try {
    const sql = getV9Sql();
    const result = await sql`
      SELECT
        account.account_code,
        account.account_name,
        account.account_type,
        account.group_label,
        account.normal_balance,
        COALESCE(ledger.debit_total, 0)::text AS debit_total,
        COALESCE(ledger.credit_total, 0)::text AS credit_total,
        CASE
          WHEN account.normal_balance = 'credit'
            THEN COALESCE(ledger.credit_total - ledger.debit_total, 0)
          ELSE COALESCE(ledger.debit_total - ledger.credit_total, 0)
        END::text AS balance,
        COALESCE(ledger.journal_count, 0)::int AS journal_count
      FROM v9.finance_accounts AS account
      LEFT JOIN (
        SELECT
          line.account_id,
          line.organization_id,
          sum(line.debit)::numeric(18,2) AS debit_total,
          sum(line.credit)::numeric(18,2) AS credit_total,
          count(DISTINCT journal.id)::int AS journal_count
        FROM v9.finance_journal_lines AS line
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
          AND journal.status = 'posted'
        WHERE line.organization_id = ${identity.organizationId}
        GROUP BY line.account_id, line.organization_id
      ) AS ledger
        ON ledger.account_id = account.id
        AND ledger.organization_id = account.organization_id
      WHERE account.organization_id = ${identity.organizationId}
        AND account.status = 'active'
        AND account.is_postable = true
        AND (
          account.account_type = 'kewajiban'
          OR (
            account.account_type = 'aset'
            AND (
              account.group_label ILIKE '%piutang%'
              OR account.account_name ILIKE '%piutang%'
              OR account.group_label ILIKE '%tagihan%'
              OR account.account_name ILIKE '%tagihan%'
            )
          )
        )
        AND NOT (
          account.account_type = 'kewajiban'
          AND (
            account.group_label ILIKE '%pajak%'
            OR account.account_name ILIKE '%pajak%'
          )
        )
      ORDER BY
        CASE WHEN account.account_type = 'aset' THEN 0 ELSE 1 END,
        account.group_label,
        account.account_code
    `;
    accounts = rowsFromResult<BalanceRow>(result);
  } catch (reason) {
    unavailable = true;
    console.warn("[finance-receivables-payables] Source unavailable", safeErrorType(reason));
  }

  const receivableAccounts = accounts.filter((account) =>
    account.account_type === "aset" &&
    /piutang|tagihan/i.test(`${account.group_label} ${account.account_name}`),
  );
  const payableAccounts = accounts.filter((account) =>
    account.account_type === "kewajiban" &&
    !/pajak/i.test(`${account.group_label} ${account.account_name}`),
  );
  const receivableTotal = receivableAccounts.reduce((sum, account) => sum + Math.max(0, Number(account.balance)), 0);
  const payableTotal = payableAccounts.reduce((sum, account) => sum + Math.max(0, Number(account.balance)), 0);
  const receivableJournals = receivableAccounts.reduce((sum, account) => sum + account.journal_count, 0);
  const payableJournals = payableAccounts.reduce((sum, account) => sum + account.journal_count, 0);

  interface InvoiceRow {
    id: string;
    direction: "piutang" | "utang";
    invoice_no: string;
    counterparty_name: string;
    invoice_date: string;
    description: string;
    total_amount: string;
    status: "terbuka" | "lunas" | "batal";
  }
  interface InvoiceLineRow {
    invoice_id: string;
    line_number: number;
    description: string;
    qty: string;
    unit_price: string;
    amount: string;
  }
  interface InvoiceTermRow {
    id: string;
    invoice_id: string;
    term_number: number;
    due_date: string;
    amount: string;
    paid_at: string | null;
    paid_note: string | null;
  }

  let invoices: InvoiceTampil[] = [];
  let invoiceUnavailable = false;
  try {
    const sql = getV9Sql();
    const fakturRows = rowsFromResult<InvoiceRow>(await sql`
      SELECT id::text, direction, invoice_no, counterparty_name, invoice_date::text,
             description, total_amount::text, status
      FROM v9.finance_invoices
      WHERE organization_id = ${identity.organizationId}
      ORDER BY invoice_date DESC, created_at DESC, id DESC
      LIMIT 200
    `);
    const barisRows = rowsFromResult<InvoiceLineRow>(await sql`
      SELECT invoice_id::text, line_number, description, qty::text, unit_price::text, amount::text
      FROM v9.finance_invoice_lines
      WHERE organization_id = ${identity.organizationId}
      ORDER BY invoice_id, line_number
      LIMIT 5000
    `);
    const terminRows = rowsFromResult<InvoiceTermRow>(await sql`
      SELECT id::text, invoice_id::text, term_number, due_date::text, amount::text,
             paid_at::text, paid_note
      FROM v9.finance_invoice_terms
      WHERE organization_id = ${identity.organizationId}
      ORDER BY invoice_id, term_number
      LIMIT 3000
    `);
    invoices = fakturRows.map((row) => {
      const lines = barisRows
        .filter((baris) => baris.invoice_id === row.id)
        .map((baris) => ({
          lineNo: baris.line_number,
          description: baris.description,
          qty: Number(baris.qty),
          unitPrice: Number(baris.unit_price),
          amount: Number(baris.amount),
        }));
      const terms = terminRows
        .filter((termin) => termin.invoice_id === row.id)
        .map((termin) => ({
          id: termin.id,
          termNo: termin.term_number,
          dueDate: termin.due_date,
          amount: Number(termin.amount),
          paidAt: termin.paid_at,
          paidNote: termin.paid_note,
        }));
      const sisa = terms
        .filter((termin) => !termin.paidAt)
        .reduce((akum, termin) => akum + termin.amount, 0);
      return {
        id: row.id,
        invoiceNo: row.invoice_no,
        direction: row.direction,
        counterparty: row.counterparty_name,
        invoiceDate: row.invoice_date,
        description: row.description,
        total: Number(row.total_amount),
        sisa: Math.round(sisa * 100) / 100,
        status: row.status,
        lines,
        terms,
      };
    });
  } catch (reason) {
    invoiceUnavailable = true;
    console.warn("[finance-invoices] Sub-ledger unavailable", safeErrorType(reason));
  }

  const hariIni = new Date().toISOString().slice(0, 10);
  const terminUntukUmur = (arah: "piutang" | "utang") =>
    invoices
      .filter((invoice) => invoice.direction === arah && invoice.status !== "batal")
      .flatMap((invoice) => invoice.terms)
      .map((termin) => ({ dueDate: termin.dueDate, amount: termin.amount, paidAt: termin.paidAt }));
  const umurPiutang = umurTagihan(terminUntukUmur("piutang"), hariIni);
  const umurUtang = umurTagihan(terminUntukUmur("utang"), hariIni);
  const ringkasanUmur: { piutang: UmurTagihan; utang: UmurTagihan } = { piutang: umurPiutang, utang: umurUtang };
  const perPihak = ringkasanPerPihak(invoices, hariIni);
  const canManageInvoices = can(identity, "finance:accounts:write");

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Keuangan · Posisi pihak ketiga"
        title="Piutang & utang"
        description="Posisi akun piutang dan kewajiban dari jurnal terposting, ditambah sub-ledger faktur pihak ketiga: rincian per tagihan, termin jatuh tempo, dan umur tagihan."
        actions={<div className="flex flex-wrap items-center gap-2"><Link href="/app/keuangan/neraca-saldo" className="sb-btn sb-btn-outline">Neraca saldo</Link></div>}
      />

      {unavailable ? (
        <div className="mb-4">
          <Notice tone="warning" title="Posisi piutang & utang belum dapat dimuat">
            Koneksi ke buku besar sedang tidak tersedia. Angka disembunyikan sampai koneksi pulih agar
            gangguan layanan tidak terbaca sebagai saldo nol.
          </Notice>
        </div>
      ) : null}

      {!unavailable && accounts.length === 0 ? (
        <div className="mb-4">
          <Notice tone="warning" title="Akun piutang dan kewajiban belum tersedia">
            Bagan akun organisasi belum memiliki akun aktif 1-1200, 2-1000, atau 2-1100. Tidak ada nilai
            piutang/utang yang dapat ditampilkan sampai pemetaan akun resmi tersedia.
          </Notice>
        </div>
      ) : null}

      <div id="rincian-piutang" className="mt-5 grid items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Akun piutang"
            subtitle="Saldo normal debit · jurnal berstatus posted"
            action={<Badge tone="info">Piutang</Badge>}
          />
          {receivableAccounts.length ? (
            <div className="sb-scroll">
              <table className="sb-table min-w-[560px]">
                <thead><tr><th>Kode akun</th><th>Nama akun</th><th className="num">Debit</th><th className="num">Kredit</th><th className="num">Saldo normal</th></tr></thead>
                <tbody>
                  {receivableAccounts.map((account) => (
                    <tr key={account.account_code}>
                      <td className="font-mono text-[10.5px] text-muted">{account.account_code}</td>
                      <td className="text-ink2">{account.account_name}</td>
                      <td className="num tabular-nums text-muted">{formatIDR(Number(account.debit_total))}</td>
                      <td className="num tabular-nums text-muted">{formatIDR(Number(account.credit_total))}</td>
                      <td className="num font-semibold tabular-nums text-ink">{formatIDR(Number(account.balance))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4">
              <EmptyState title="Akun piutang belum tersedia" body="Aktifkan akun aset dengan kelompok atau nama bertanda Piutang/Tagihan pada Bagan Akun." />
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Akun kewajiban"
            subtitle="Saldo normal kredit · jurnal berstatus posted"
            action={<Badge tone="warning">Kewajiban</Badge>}
          />
          {payableAccounts.length ? (
            <div className="sb-scroll">
              <table className="sb-table min-w-[560px]">
                <thead><tr><th>Kode akun</th><th>Nama akun</th><th className="num">Debit</th><th className="num">Kredit</th><th className="num">Saldo normal</th></tr></thead>
                <tbody>
                  {payableAccounts.map((account) => (
                    <tr key={account.account_code}>
                      <td className="font-mono text-[10.5px] text-muted">{account.account_code}</td>
                      <td className="text-ink2">{account.account_name}</td>
                      <td className="num tabular-nums text-muted">{formatIDR(Number(account.debit_total))}</td>
                      <td className="num tabular-nums text-muted">{formatIDR(Number(account.credit_total))}</td>
                      <td className="num font-semibold tabular-nums text-ink">{formatIDR(Number(account.balance))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4">
              <EmptyState title="Akun kewajiban belum tersedia" body="Akun kewajiban yang disahkan dan aktif akan muncul di sini setelah tersedia pada bagan akun." />
            </div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Notice tone="info" title="Sub-ledger faktur aktif — batas pencatatan">
          Rincian Faktur mencatat tagihan pihak ketiga per pihak: rincian baris per faktur, tanggal jatuh
          tempo termin, dan penerimaan cicilan beserta umur tagihan. Catatan faktur tidak mengubah saldo
          buku besar — pencocokan ke kas dan buku besar tetap lewat jurnal terposting serta rekonsiliasi bank.
        </Notice>
        <Notice tone="warning" title="Batas akun pajak">
          Akun pajak tidak dimasukkan ke ringkasan ini. Kewajiban pajak hanya boleh ditampilkan setelah status
          perpajakan dan pemetaan akun ditetapkan secara resmi oleh organisasi.
        </Notice>
      </div>

      <section id="faktur" className="mt-5">
        {invoiceUnavailable ? (
          <Notice tone="warning" title="Sub-ledger faktur belum dapat dimuat">
            Koneksi ke basis data sedang tidak tersedia. Daftar faktur, jadwal termin, dan umur tagihan
            disembunyikan sampai koneksi pulih agar gangguan layanan tidak terbaca sebagai tagihan nol.
          </Notice>
        ) : (
          <InvoiceRegisterPanel
            invoices={invoices}
            ringkasan={ringkasanUmur}
            perPihak={perPihak}
            canManage={canManageInvoices}
          />
        )}
      </section>

      <SummaryStrip
        title="Ringkasan piutang & kewajiban"
        subtitle="Angka ringkas dengan arah tindak lanjut — rincian akun ada pada daftar di atas."
        items={[
          { label: "Saldo piutang", value: unavailable || !receivableAccounts.length ? "—" : formatIDR(receivableTotal), note: receivableAccounts.length ? receivableJournals + " jurnal terposting" : "Kategori akun Piutang belum tersedia", href: "#rincian-piutang", action: "Buka rincian piutang" },
          { label: "Saldo kewajiban", value: unavailable || !payableAccounts.length ? "—" : formatIDR(payableTotal), note: payableAccounts.length ? payableJournals + " jurnal terposting" : "Akun kewajiban belum tersedia", href: "#rincian-piutang", action: "Buka rincian kewajiban" },
          { label: "Posisi bersih akun", value: unavailable || !accounts.length ? "—" : formatIDR(receivableTotal - payableTotal), note: "Piutang dikurangi kewajiban", href: "#rincian-piutang", action: "Periksa posisi akun" },
          { label: "Sisa piutang faktur", value: invoiceUnavailable || !invoices.length ? "—" : formatIDR(umurPiutang.sisa), note: invoices.length ? "Termin belum dibayar · arah piutang" : "Belum ada faktur tercatat", href: "#faktur", action: "Buka sub-ledger faktur" },
          { label: "Sisa utang faktur", value: invoiceUnavailable || !invoices.length ? "—" : formatIDR(umurUtang.sisa), note: invoices.length ? "Termin belum dibayar · arah utang" : "Belum ada faktur tercatat", href: "#faktur", action: "Buka sub-ledger faktur" },
        ]}
      />
    </div>
  );
}
