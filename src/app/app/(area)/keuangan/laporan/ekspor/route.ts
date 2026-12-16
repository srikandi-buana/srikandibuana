import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { buildXlsx, type XlsxCell, type XlsxSheet } from "@/lib/xlsx";
import {
  buildCsv,
  exportFilename,
  exportHeaders,
  exportInvalid,
  type ExportCell,
} from "@/lib/report-export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BAGIAN = new Set(["pendapatan", "beban", "ringkasan"]);

interface ActivityRow {
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  debit_total: string;
  credit_total: string;
}

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

function amount(row: ActivityRow): number {
  return row.normal_balance === "credit"
    ? Number(row.credit_total) - Number(row.debit_total)
    : Number(row.debit_total) - Number(row.credit_total);
}

export async function GET(request: Request): Promise<Response> {
  const identity = await requireIdentity("finance:read");
  const search = new URL(request.url).searchParams;
  const format = String(search.get("format") ?? "xlsx");
  const bagian = String(search.get("bagian") ?? "pendapatan").trim();
  const start = String(search.get("start") ?? "").trim();
  const end = String(search.get("end") ?? "").trim();

  if (format !== "xlsx" && format !== "csv") return exportInvalid("Format harus xlsx atau csv.");
  if (!validDate(start) || !validDate(end) || start > end) {
    return exportInvalid("Parameter start dan end harus tanggal YYYY-MM-DD yang valid.");
  }
  if (format === "csv" && !BAGIAN.has(bagian)) {
    return exportInvalid("Parameter bagian harus pendapatan, beban, atau ringkasan.");
  }

  try {
    const sql = getV9Sql();
    const [detailResult, journalCountResult] = await Promise.all([
      sql`
        SELECT
          account.account_code,
          account.account_name,
          account.account_type,
          account.normal_balance,
          COALESCE(sum(line.debit) FILTER (
            WHERE journal.journal_date BETWEEN ${start}::date AND ${end}::date
          ), 0)::text AS debit_total,
          COALESCE(sum(line.credit) FILTER (
            WHERE journal.journal_date BETWEEN ${start}::date AND ${end}::date
          ), 0)::text AS credit_total
        FROM v9.finance_accounts AS account
        LEFT JOIN v9.finance_journal_lines AS line
          ON line.account_id = account.id
          AND line.organization_id = account.organization_id
        LEFT JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
          AND journal.status = 'posted'
        WHERE account.organization_id = ${identity.organizationId}
          AND account.status = 'active'
          AND account.account_type IN ('pendapatan','beban')
        GROUP BY account.account_code, account.account_name, account.account_type, account.normal_balance
        ORDER BY account.account_code
      `,
      sql`
        SELECT count(*)::int AS n
        FROM v9.finance_journals AS journal
        WHERE journal.organization_id = ${identity.organizationId}
          AND journal.status = 'posted'
          AND journal.journal_date BETWEEN ${start}::date AND ${end}::date
      `,
    ]);
    const rows = rowsFromResult<ActivityRow>(detailResult);
    const journalCount = Number(rowsFromResult<{ n: number }>(journalCountResult)[0]?.n ?? 0);
    const pendapatan = rows.filter((row) => row.account_type === "pendapatan" && (Number(row.credit_total) !== 0 || Number(row.debit_total) !== 0));
    const beban = rows.filter((row) => row.account_type === "beban" && (Number(row.credit_total) !== 0 || Number(row.debit_total) !== 0));
    const revenueTotal = pendapatan.reduce((total, row) => total + amount(row), 0);
    const expenseTotal = beban.reduce((total, row) => total + amount(row), 0);
    const surplus = revenueTotal - expenseTotal;
    const periode = `${start} s.d. ${end}`;

    const pendapatanRows: XlsxCell[][] = [
      ["Pendapatan periode"],
      ["Periode", periode],
      [],
      ["Kode", "Nama Akun", "Debit (Rp)", "Kredit (Rp)", "Jumlah (Rp)"],
      ...pendapatan.map((row) => [row.account_code, row.account_name, Number(row.debit_total), Number(row.credit_total), amount(row)]),
      ["", "Total Pendapatan", "", "", revenueTotal],
    ];
    const bebanRows: XlsxCell[][] = [
      ["Beban periode"],
      ["Periode", periode],
      [],
      ["Kode", "Nama Akun", "Debit (Rp)", "Kredit (Rp)", "Jumlah (Rp)"],
      ...beban.map((row) => [row.account_code, row.account_name, Number(row.debit_total), Number(row.credit_total), amount(row)]),
      ["", "Total Beban", "", "", expenseTotal],
    ];
    const ringkasanRows: XlsxCell[][] = [
      ["Ringkasan laporan periode"],
      ["Periode", periode],
      [],
      ["Uraian", "Nilai (Rp)"],
      ["Total Pendapatan", revenueTotal],
      ["Total Beban", expenseTotal],
      ["Surplus / Defisit", surplus],
      ["Jumlah jurnal terposting", journalCount],
    ];
    const sheets: XlsxSheet[] = [
      { name: "Pendapatan", rows: pendapatanRows },
      { name: "Beban", rows: bebanRows },
      { name: "Ringkasan", rows: ringkasanRows },
    ];

    if (format === "csv") {
      let csvRows: ExportCell[][];
      if (bagian === "pendapatan") {
        csvRows = [
          ["Kode", "Nama Akun", "Debit (Rp)", "Kredit (Rp)", "Jumlah (Rp)"],
          ...pendapatan.map((row) => [row.account_code, row.account_name, Number(row.debit_total), Number(row.credit_total), amount(row)]),
          ["Total", "", "", "", revenueTotal],
        ];
      } else if (bagian === "beban") {
        csvRows = [
          ["Kode", "Nama Akun", "Debit (Rp)", "Kredit (Rp)", "Jumlah (Rp)"],
          ...beban.map((row) => [row.account_code, row.account_name, Number(row.debit_total), Number(row.credit_total), amount(row)]),
          ["Total", "", "", "", expenseTotal],
        ];
      } else {
        csvRows = [
          ["Uraian", "Nilai"],
          ["Periode", periode],
          ["Total Pendapatan", revenueTotal],
          ["Total Beban", expenseTotal],
          ["Surplus / Defisit", surplus],
          ["Jumlah jurnal terposting", journalCount],
        ];
      }
      return new Response(buildCsv(csvRows), {
        headers: exportHeaders(exportFilename(`laporan-periode-${start}-${end}-${bagian}`, "csv"), "csv", csvRows.length),
      });
    }

    const rowCount = sheets.reduce((total, sheet) => total + sheet.rows.length, 0);
    return new Response(buildXlsx(sheets), {
      headers: exportHeaders(exportFilename(`laporan-periode-${start}-${end}`, "xlsx"), "xlsx", rowCount),
    });
  } catch (reason) {
    console.warn("[finance-report-export] failed", reason instanceof Error ? reason.name : "UnknownError");
    return Response.json({ error: "Ekspor laporan periode gagal." }, { status: 500 });
  }
}
