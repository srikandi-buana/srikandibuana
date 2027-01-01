import type { Metadata } from "next";
import Link from "next/link";
import { KEBIJAKAN_PENGESAHAN } from "@/config/kebijakan-bab28";
import { ArrowRight, FileSpreadsheet, Scale, TrendingDown, TrendingUp } from "lucide-react";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Notice,
  PageHeader,
  SummaryStrip,
} from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { formatIDR } from "@/lib/format";
import {
  FinanceReportRatification,
  type ReportRatificationRow,
  type ReportSignerSeat,
} from "@/components/finance-report-ratification";
import {
  FinanceBookClosing,
  type BookClosingCandidate,
  type BookClosingRow,
} from "@/components/finance-book-closing";

export const metadata: Metadata = { title: "Laporan Keuangan" };

const resultMessages: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
  "report-submitted": { tone: "success", text: "Laporan diajukan untuk pengesahan formal. Angka laporan telah dibekukan sebagai snapshot." },
  "report-signed": { tone: "success", text: "Tanda tangan terekam. Menunggu penandatangan lainnya." },
  "report-ratified": { tone: "success", text: "Seluruh tanda tangan terkumpul — laporan kini berstatus sah." },
  "report-cancelled": { tone: "success", text: "Pengajuan laporan dibatalkan." },
  "report-invalid": { tone: "warning", text: "Judul, rentang tanggal, atau data pengesahan belum valid." },
  "report-no-signers": { tone: "warning", text: `Penandatangan belum dipilih. Kebijakan pengesahan sudah ditetapkan (Bab 28): ${KEBIJAKAN_PENGESAHAN.label}. Pilih penggunanya di halaman Kontrol Akuntansi.` },
  "report-not-signer": { tone: "warning", text: "Anda bukan penandatangan yang dikonfigurasi untuk kursi tersebut." },
  "report-not-eligible": { tone: "warning", text: "Pengesahan sudah berubah status atau tanda tangan sudah pernah direkam." },
  "report-blocked": { tone: "danger", text: "Proses pengesahan laporan belum dapat dijalankan. Periksa koneksi atau log aplikasi." },
  "report-locked": { tone: "warning", text: "Periode ini bukunya sudah ditutup — laporan dikunci dan tidak dapat diubah lagi." },
  "closing-created": { tone: "success", text: "Buku periode yang dilaporkan telah ditutup. Laporan terkunci dan jurnal pada rentang tersebut dibekukan." },
  "closing-reopened": { tone: "success", text: "Buku periode dibuka kembali. Jurnal dan laporan pada rentang tersebut kembali dapat diolah." },
  "closing-invalid": { tone: "warning", text: "Data penutupan buku belum valid — alasan wajib diisi (3–1000 karakter)." },
  "closing-not-eligible": { tone: "warning", text: "Penutupan buku memerlukan laporan yang sudah disahkan dengan rentang tanggal yang persis sama." },
  "closing-overlap": { tone: "warning", text: "Buku sudah ditutup untuk rentang yang bertumpang tindih." },
  "closing-unposted": { tone: "warning", text: "Masih ada jurnal belum terposting pada rentang ini. Selesaikan seluruh jurnal sebelum buku ditutup." },
  "closing-blocked": { tone: "danger", text: "Proses tutup buku belum dapat dijalankan. Periksa koneksi atau log aplikasi." },
};

interface ReportSummary {
  account_count: number;
  posted_journal_count: number;
  total_debit: string;
  total_credit: string;
  revenue_total: string;
  expense_total: string;
  surplus: string;
  asset_balance: string;
  liability_balance: string;
  equity_balance: string;
}

interface AccountActivity {
  account_code: string;
  account_name: string;
  normal_balance: "debit" | "credit";
  debit_total: string;
  credit_total: string;
  activity_balance: string;
}

function validDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function jakartaToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

function dateLabel(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
}

export default async function LaporanPage({
  searchParams,
}: {
  searchParams?: Promise<{ start?: string; end?: string; result?: string }>;
}) {
  const identity = await requireIdentity("finance:read");
  const params = await searchParams;
  const result = params?.result ? resultMessages[params.result] : undefined;
  const today = jakartaToday();
  const defaultStart = today.slice(0, 7) + "-01";
  const startParam = params?.start;
  const endParam = params?.end;
  const start = validDate(startParam) ? startParam : defaultStart;
  const end = validDate(endParam) ? endParam : today;
  const dateRangeValid = start <= end;

  let summary: ReportSummary | null = null;
  let revenues: AccountActivity[] = [];
  let expenses: AccountActivity[] = [];
  let unavailable = false;

  if (dateRangeValid) {
    try {
      const sql = getV9Sql();
      const [summaryResult, detailResult] = await Promise.all([
        sql`
          WITH account_activity AS (
            SELECT
              account.id,
              account.account_type,
              account.normal_balance,
              COALESCE(sum(line.debit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
              ), 0)::numeric(18,2) AS period_debit,
              COALESCE(sum(line.credit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
              ), 0)::numeric(18,2) AS period_credit,
              COALESCE(sum(line.debit) FILTER (WHERE journal.id IS NOT NULL), 0)::numeric(18,2) AS closing_debit,
              COALESCE(sum(line.credit) FILTER (WHERE journal.id IS NOT NULL), 0)::numeric(18,2) AS closing_credit
            FROM v9.finance_accounts AS account
            LEFT JOIN v9.finance_journal_lines AS line
              ON line.account_id = account.id
              AND line.organization_id = account.organization_id
            LEFT JOIN v9.finance_journals AS journal
              ON journal.id = line.journal_id
              AND journal.organization_id = line.organization_id
              AND journal.status = 'posted'
              AND journal.journal_date <= ${end}::date
            WHERE account.organization_id = ${identity.organizationId}
              AND account.status = 'active'
            GROUP BY account.id, account.account_type, account.normal_balance
          ),
          normalized AS (
            SELECT *,
              CASE WHEN normal_balance = 'credit'
                THEN period_credit - period_debit
                ELSE period_debit - period_credit
              END AS period_balance,
              CASE WHEN normal_balance = 'credit'
                THEN closing_credit - closing_debit
                ELSE closing_debit - closing_credit
              END AS closing_balance
            FROM account_activity
          )
          SELECT
            count(*)::int AS account_count,
            (
              SELECT count(*)::int
              FROM v9.finance_journals
              WHERE organization_id = ${identity.organizationId}
                AND status = 'posted'
                AND journal_date BETWEEN ${start}::date AND ${end}::date
            ) AS posted_journal_count,
            COALESCE(sum(period_debit), 0)::text AS total_debit,
            COALESCE(sum(period_credit), 0)::text AS total_credit,
            COALESCE(sum(period_balance) FILTER (WHERE account_type = 'pendapatan'), 0)::text AS revenue_total,
            COALESCE(sum(period_balance) FILTER (WHERE account_type = 'beban'), 0)::text AS expense_total,
            (
              COALESCE(sum(period_balance) FILTER (WHERE account_type = 'pendapatan'), 0)
              - COALESCE(sum(period_balance) FILTER (WHERE account_type = 'beban'), 0)
            )::text AS surplus,
            COALESCE(sum(closing_balance) FILTER (WHERE account_type = 'aset'), 0)::text AS asset_balance,
            COALESCE(sum(closing_balance) FILTER (WHERE account_type = 'kewajiban'), 0)::text AS liability_balance,
            COALESCE(sum(closing_balance) FILTER (WHERE account_type = 'ekuitas'), 0)::text AS equity_balance
          FROM normalized
        `,
        sql`
          SELECT
            account.account_code,
            account.account_name,
            account.normal_balance,
            COALESCE(sum(line.debit) FILTER (
              WHERE journal.id IS NOT NULL
                AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
            ), 0)::text AS debit_total,
            COALESCE(sum(line.credit) FILTER (
              WHERE journal.id IS NOT NULL
                AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
            ), 0)::text AS credit_total,
            CASE WHEN account.normal_balance = 'credit'
              THEN COALESCE(sum(line.credit - line.debit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
              ), 0)
              ELSE COALESCE(sum(line.debit - line.credit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
              ), 0)
            END::text AS activity_balance
          FROM v9.finance_accounts AS account
          LEFT JOIN v9.finance_journal_lines AS line
            ON line.account_id = account.id
            AND line.organization_id = account.organization_id
          LEFT JOIN v9.finance_journals AS journal
            ON journal.id = line.journal_id
            AND journal.organization_id = line.organization_id
            AND journal.status = 'posted'
            AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
          WHERE account.organization_id = ${identity.organizationId}
            AND account.status = 'active'
            AND account.account_type IN ('pendapatan', 'beban')
          GROUP BY account.id, account.account_code, account.account_name, account.normal_balance
          ORDER BY account.account_code
        `,
      ]);

      summary = rowsFromResult<ReportSummary>(summaryResult)[0] ?? null;
      const rows = rowsFromResult<AccountActivity>(detailResult);
      revenues = rows.filter((row) => {
        const code = row.account_code;
        return code.startsWith("4-");
      });
      expenses = rows.filter((row) => row.account_code.startsWith("5-"));
    } catch (reason) {
      unavailable = true;
      console.warn("[finance-reports] Source unavailable", safeErrorType(reason));
    }
  }

  const hasAccounts = Boolean(summary && summary.account_count > 0);
  const revenueTotal = summary ? Number(summary.revenue_total) : 0;
  const expenseTotal = summary ? Number(summary.expense_total) : 0;
  const surplus = revenueTotal - expenseTotal;

  let signerSeats: ReportSignerSeat[] = [];
  let ratifications: ReportRatificationRow[] = [];
  let bookClosings: BookClosingRow[] = [];
  let closingCandidates: BookClosingCandidate[] = [];
  try {
    const sql = getV9Sql();
    const [signerResult, ratificationResult, signatureResult, closingResult] = await Promise.all([
      sql`
        SELECT
          signer.position,
          signer.role_label,
          signer.signer_user_id::text AS signer_user_id,
          COALESCE(person.full_name, account.email) AS signer_name
        FROM v9.finance_report_signers AS signer
        INNER JOIN v9.user_accounts AS account ON account.id = signer.signer_user_id
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        WHERE signer.organization_id = ${identity.organizationId}
        ORDER BY signer.position
      `,
      sql`
        SELECT
          ratification.id::text AS id,
          ratification.reference_no,
          ratification.title,
          ratification.date_start::text AS date_start,
          ratification.date_end::text AS date_end,
          ratification.status,
          ratification.snapshot,
          COALESCE(created_person.full_name, created_account.email) AS created_by_name,
          to_char(ratification.created_at, 'YYYY-MM-DD HH24:MI') AS created_at,
          to_char(ratification.ratified_at, 'YYYY-MM-DD HH24:MI') AS ratified_at,
          ratification.cancel_note
        FROM v9.finance_report_ratifications AS ratification
        LEFT JOIN v9.user_accounts AS created_account ON created_account.id = ratification.created_by
        LEFT JOIN v9.people AS created_person ON created_person.id = created_account.person_id
        WHERE ratification.organization_id = ${identity.organizationId}
        ORDER BY ratification.created_at DESC
        LIMIT 50
      `,
      sql`
        SELECT
          signature.ratification_id::text AS ratification_id,
          signature.position,
          signature.role_label,
          COALESCE(person.full_name, account.email) AS signer_name,
          to_char(signature.signed_at, 'YYYY-MM-DD HH24:MI') AS signed_at
        FROM v9.finance_report_signatures AS signature
        INNER JOIN v9.user_accounts AS account ON account.id = signature.signer_user_id
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        WHERE signature.organization_id = ${identity.organizationId}
        ORDER BY signature.position
      `,
      sql`
        SELECT
          closing.id::text AS id,
          closing.reference_no,
          ratification.reference_no AS ratification_reference,
          ratification.title,
          closing.date_start::text AS date_start,
          closing.date_end::text AS date_end,
          closing.status,
          closing.close_note,
          COALESCE(closed_person.full_name, closed_account.email) AS closed_by_name,
          to_char(closing.closed_at, 'YYYY-MM-DD HH24:MI') AS closed_at,
          closing.reopen_note,
          COALESCE(reopen_person.full_name, reopen_account.email) AS reopened_by_name,
          to_char(closing.reopened_at, 'YYYY-MM-DD HH24:MI') AS reopened_at,
          closing.ratification_id::text AS ratification_id
        FROM v9.finance_book_closings AS closing
        INNER JOIN v9.finance_report_ratifications AS ratification
          ON ratification.id = closing.ratification_id
          AND ratification.organization_id = closing.organization_id
        LEFT JOIN v9.user_accounts AS closed_account ON closed_account.id = closing.closed_by
        LEFT JOIN v9.people AS closed_person ON closed_person.id = closed_account.person_id
        LEFT JOIN v9.user_accounts AS reopen_account ON reopen_account.id = closing.reopened_by
        LEFT JOIN v9.people AS reopen_person ON reopen_person.id = reopen_account.person_id
        WHERE closing.organization_id = ${identity.organizationId}
        ORDER BY closing.created_at DESC
        LIMIT 20
      `,
    ]);
    signerSeats = rowsFromResult<ReportSignerSeat>(signerResult);
    const closingRows = rowsFromResult<BookClosingRow & { ratification_id: string }>(closingResult);
    bookClosings = closingRows.map((row) => ({
      id: row.id,
      reference_no: row.reference_no,
      ratification_reference: row.ratification_reference,
      title: row.title,
      date_start: row.date_start,
      date_end: row.date_end,
      status: row.status,
      close_note: row.close_note,
      closed_by_name: row.closed_by_name,
      closed_at: row.closed_at,
      reopen_note: row.reopen_note,
      reopened_by_name: row.reopened_by_name,
      reopened_at: row.reopened_at,
    }));
    const lockedRefs: Record<string, string> = {};
    for (const row of closingRows) {
      if (row.status === "closed") lockedRefs[row.ratification_id] = row.reference_no;
    }
    const signatureRows = rowsFromResult<{
      ratification_id: string;
      position: number;
      role_label: string;
      signer_name: string;
      signed_at: string;
    }>(signatureResult);
    ratifications = rowsFromResult<ReportRatificationRow & { snapshot: {
      summary: ReportRatificationRow["snapshot_summary"];
      revenues: { account_code: string; account_name: string; balance: string }[];
      expenses: { account_code: string; account_name: string; balance: string }[];
    } }>(ratificationResult).map((row) => ({
      id: row.id,
      reference_no: row.reference_no,
      title: row.title,
      date_start: row.date_start,
      date_end: row.date_end,
      status: row.status,
      created_by_name: row.created_by_name,
      created_at: row.created_at,
      ratified_at: row.ratified_at,
      cancel_note: row.cancel_note,
      locked_reference: lockedRefs[row.id] ?? null,
      snapshot_summary: row.snapshot.summary,
      snapshot_revenues: row.snapshot.revenues ?? [],
      snapshot_expenses: row.snapshot.expenses ?? [],
      signatures: signatureRows
        .filter((signature) => signature.ratification_id === row.id)
        .map(({ position, role_label, signer_name, signed_at }) => ({ position, role_label, signer_name, signed_at })),
    }));
    closingCandidates = ratifications
      .filter(
        (row) =>
          row.status === "ratified" &&
          !bookClosings.some(
            (closing) =>
              closing.status === "closed" &&
              !(closing.date_end < row.date_start || closing.date_start > row.date_end),
          ),
      )
      .map(({ id, reference_no, title, date_start, date_end }) => ({
        ratification_id: id,
        reference_no,
        title,
        date_start,
        date_end,
      }));
  } catch (reason) {
    console.warn("[finance-reports] Ratification data unavailable", safeErrorType(reason));
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Keuangan"
        title="Laporan keuangan"
        description="Ringkasan pendapatan, beban, dan posisi saldo dari jurnal yang sudah terposting. Angka dihitung ulang berdasarkan periode yang dipilih."
        actions={<Badge tone="warning">Draf · perlu pengesahan</Badge>}
      />

      {result ? <div className="mb-4"><Notice tone={result.tone} title="Pengesahan laporan">{result.text}</Notice></div> : null}

      <div className="mb-4">
        <Notice tone="info" title="Dasar laporan">
          Hanya jurnal dengan status <strong>posted</strong> yang dihitung. Draf, jurnal yang menunggu
          pemeriksaan, ditolak, atau dibatalkan tidak masuk ke laporan. Laporan ini adalah bahan kerja
          internal, bukan laporan keuangan resmi yang telah disahkan.
        </Notice>
      </div>

      <Card className="mb-4 p-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div className="min-w-[160px] flex-1">
            <label htmlFor="report-start" className="mb-1 block text-[10.5px] font-semibold text-muted">Tanggal awal</label>
            <input id="report-start" name="start" type="date" defaultValue={start} className="sb-input" />
          </div>
          <div className="min-w-[160px] flex-1">
            <label htmlFor="report-end" className="mb-1 block text-[10.5px] font-semibold text-muted">Tanggal akhir</label>
            <input id="report-end" name="end" type="date" defaultValue={end} className="sb-input" />
          </div>
          <button type="submit" className="sb-btn sb-btn-primary !h-10">Terapkan periode</button>
          <Link href="/app/keuangan/laporan" className="sb-btn sb-btn-outline !h-10">Periode berjalan</Link>
        </form>
        <div className="mt-2 text-[10.5px] text-muted2">
          Periode {dateLabel(start)} sampai {dateLabel(end)} · Waktu Asia/Jakarta
        </div>
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Ekspor spreadsheet</span>
          <a href={`/app/keuangan/laporan/ekspor?format=xlsx&start=${start}&end=${end}`} className="sb-btn sb-btn-outline !h-8 min-w-0 max-w-full !whitespace-normal text-[10.5px]">
            XLSX (Pendapatan, Beban, Ringkasan)
          </a>
          <a href={`/app/keuangan/laporan/ekspor?format=csv&bagian=pendapatan&start=${start}&end=${end}`} className="sb-btn sb-btn-ghost !h-8 min-w-0 max-w-full !whitespace-normal text-[10.5px]">
            CSV Pendapatan
          </a>
          <a href={`/app/keuangan/laporan/ekspor?format=csv&bagian=beban&start=${start}&end=${end}`} className="sb-btn sb-btn-ghost !h-8 min-w-0 max-w-full !whitespace-normal text-[10.5px]">
            CSV Beban
          </a>
          <a href={`/app/keuangan/laporan/ekspor?format=csv&bagian=ringkasan&start=${start}&end=${end}`} className="sb-btn sb-btn-ghost !h-8 min-w-0 max-w-full !whitespace-normal text-[10.5px]">
            CSV Ringkasan
          </a>
        </div>
      </Card>

      {!dateRangeValid ? (
        <div className="mb-4">
          <Notice tone="warning" title="Rentang tanggal tidak valid">
            Tanggal awal tidak boleh melewati tanggal akhir. Silakan pilih ulang periode laporan.
          </Notice>
        </div>
      ) : null}

      {unavailable ? (
        <div className="mb-4">
          <Notice tone="warning" title="Sumber laporan belum dapat dimuat">
            Database keuangan sedang tidak tersedia. Nilai laporan disembunyikan sampai koneksi pulih.
          </Notice>
        </div>
      ) : null}

      {dateRangeValid && !unavailable && summary && summary.account_count === 0 ? (
        <div className="mb-4">
          <Notice tone="warning" title="Bagan akun belum tersedia">
            Belum ada akun aktif pada bagan akun organisasi. Laporan tidak akan menampilkan nilai contoh atau
            membuat saldo dari transaksi yang belum mempunyai akun resmi.
          </Notice>
        </div>
      ) : null}

      {dateRangeValid && !unavailable && summary && hasAccounts ? (
        <>
          <div id="rincian-periode" className="mt-5 grid items-start gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader title="Pendapatan" subtitle={revenues.length + " akun aktif · mutasi dalam periode"} />
              {revenues.length ? (
                <div className="sb-scroll">
                  <table className="sb-table min-w-[520px]">
                    <thead><tr><th>Kode</th><th>Nama akun</th><th className="num">Debit</th><th className="num">Kredit</th><th className="num">Bersih</th></tr></thead>
                    <tbody>
                      {revenues.map((row) => (
                        <tr key={row.account_code}>
                          <td className="font-mono text-[10px] text-muted">{row.account_code}</td>
                          <td className="text-ink2">{row.account_name}</td>
                          <td className="num tabular-nums text-muted">{formatIDR(Number(row.debit_total))}</td>
                          <td className="num tabular-nums text-muted">{formatIDR(Number(row.credit_total))}</td>
                          <td className="num font-semibold tabular-nums text-ink">{formatIDR(Number(row.activity_balance))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4"><EmptyState title="Belum ada akun pendapatan" body="Akun pendapatan aktif akan tampil setelah dicatat pada bagan akun organisasi." /></div>
              )}
              <div className="border-t border-line px-4 py-3 text-right text-[11.5px] font-semibold text-ink">
                Total {formatIDR(revenueTotal)}
              </div>
            </Card>

            <Card>
              <CardHeader title="Beban" subtitle={expenses.length + " akun aktif · mutasi dalam periode"} />
              {expenses.length ? (
                <div className="sb-scroll">
                  <table className="sb-table min-w-[520px]">
                    <thead><tr><th>Kode</th><th>Nama akun</th><th className="num">Debit</th><th className="num">Kredit</th><th className="num">Bersih</th></tr></thead>
                    <tbody>
                      {expenses.map((row) => (
                        <tr key={row.account_code}>
                          <td className="font-mono text-[10px] text-muted">{row.account_code}</td>
                          <td className="text-ink2">{row.account_name}</td>
                          <td className="num tabular-nums text-muted">{formatIDR(Number(row.debit_total))}</td>
                          <td className="num tabular-nums text-muted">{formatIDR(Number(row.credit_total))}</td>
                          <td className="num font-semibold tabular-nums text-ink">{formatIDR(Number(row.activity_balance))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4"><EmptyState title="Belum ada akun beban" body="Akun beban aktif akan tampil setelah dicatat pada bagan akun organisasi." /></div>
              )}
              <div className="border-t border-line px-4 py-3 text-right text-[11.5px] font-semibold text-ink">
                Total {formatIDR(expenseTotal)}
              </div>
            </Card>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <Card className="p-4">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">Saldo akun aset</div>
              <div className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{formatIDR(Number(summary.asset_balance))}</div>
              <p className="mt-1 text-[10.5px] text-muted2">Saldo normal sampai {dateLabel(end)}</p>
            </Card>
            <Card className="p-4">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">Saldo akun kewajiban & ekuitas</div>
              <div className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{formatIDR(Number(summary.liability_balance) + Number(summary.equity_balance))}</div>
              <p className="mt-1 text-[10.5px] text-muted2">Tidak termasuk surplus/defisit yang belum ditutup ke saldo laba</p>
            </Card>
          </div>

          <div className="mt-4">
            <Notice tone="warning" title="Batas laporan ini">
              Saldo aset, kewajiban, dan ekuitas di atas adalah posisi akun buku besar. Kebijakan tutup buku,
              saldo laba, serta klasifikasi dana terbatas mengikuti keputusan organisasi (Bab 28).
              Pengesahan formal laporan tersedia pada bagian di bawah; gunakan Neraca Saldo sebagai
              kontrol debit-kredit.
            </Notice>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/app/keuangan/laporan-bulanan" className="sb-btn sb-btn-primary !h-9">
              Laporan bulanan (Neraca, Laba Rugi, Arus Kas) <ArrowRight size={13} />
            </Link>
            <Link href="/app/keuangan/neraca-saldo" className="sb-btn sb-btn-outline !h-9">
              Neraca saldo <ArrowRight size={13} />
            </Link>
            <Link href="/app/keuangan/buku-besar" className="sb-btn sb-btn-outline !h-9">
              Buku besar <ArrowRight size={13} />
            </Link>
            <Link href="/app/keuangan/jurnal" className="sb-btn sb-btn-outline !h-9">
              Jurnal & posting <ArrowRight size={13} />
            </Link>
          </div>

          <SummaryStrip
            title="Ringkasan laporan periode"
            subtitle="Angka ringkas dengan arah tindak lanjut — rincian per akun ada pada tabel di atas."
            items={[
              { label: "Pendapatan periode", value: formatIDR(revenueTotal), note: "Akun pendapatan · jurnal posted", href: "#rincian-periode", action: "Buka rincian pendapatan" },
              { label: "Beban periode", value: formatIDR(expenseTotal), note: "Akun beban · jurnal posted", href: "#rincian-periode", action: "Buka rincian beban" },
              { label: "Surplus / defisit", value: formatIDR(surplus), note: "Pendapatan dikurangi beban", href: "/app/keuangan/neraca-saldo", action: "Kontrol neraca saldo" },
              { label: "Jurnal terposting", value: summary.posted_journal_count, note: "Dalam rentang periode", href: "/app/keuangan/jurnal", action: "Buka jurnal & posting" },
            ]}
          />
        </>
      ) : null}

      <div className="mt-6">
        <h2 className="text-[13px] font-semibold text-ink">Pengesahan formal</h2>
        <p className="mt-0.5 text-[11px] text-muted">
          Ajukan laporan untuk ditandatangani penandatangan resmi organisasi — tersedia setelah
          pengurus menetapkan konfigurasi penandatangan (keputusan kebijakan Bab 28).
        </p>
        <FinanceReportRatification
          canPrepare={can(identity, "finance:period:close")}
          currentUserId={identity.userId}
          signers={signerSeats}
          ratifications={ratifications}
        />
        <FinanceBookClosing
          canClose={can(identity, "finance:period:close")}
          candidates={closingCandidates}
          closings={bookClosings}
        />
      </div>
    </div>
  );
}
