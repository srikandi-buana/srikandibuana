import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { loadMonthlyReports, monthlyReportRange, type QueryExecutor } from "@/lib/finance-monthly-reports";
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

const BAGIAN = new Set(["laba-rugi", "neraca", "arus-kas"]);

function sheetsFor(reports: NonNullable<Awaited<ReturnType<typeof loadMonthlyReports>>>): XlsxSheet[] {
  const periode = `${reports.dateStart} s.d. ${reports.dateEnd}`;
  const labaRugiRows: XlsxCell[][] = [
    ["Laporan Laba Rugi"],
    ["Periode", periode],
    [],
    ["Kode", "Nama Akun", "Jumlah (Rp)"],
    ...reports.labaRugi.revenueRows.map((row) => [row.account_code, row.account_name, row.period_credit - row.period_debit]),
    ["", "Total Pendapatan", reports.labaRugi.revenueTotal],
    [],
    ["Kode", "Nama Akun", "Jumlah (Rp)"],
    ...reports.labaRugi.expenseRows.map((row) => [row.account_code, row.account_name, row.period_debit - row.period_credit]),
    ["", "Total Beban", reports.labaRugi.expenseTotal],
    ["", "Surplus / Defisit", reports.labaRugi.surplus],
  ];
  const neracaRows: XlsxCell[][] = [
    ["Neraca"],
    ["Per tanggal", reports.dateEnd],
    [],
    ["Kode", "Nama Akun", "Saldo (Rp)"],
    ...reports.neraca.assetRows.map((row) => [row.account_code, row.account_name, row.closing_balance]),
    ["", "Total Aset", reports.neraca.assetTotal],
    [],
    ["Kode", "Nama Akun", "Saldo (Rp)"],
    ...reports.neraca.liabilityRows.map((row) => [row.account_code, row.account_name, row.closing_balance]),
    ["", "Total Kewajiban", reports.neraca.liabilityTotal],
    [],
    ["Kode", "Nama Akun", "Saldo (Rp)"],
    ...reports.neraca.equityRows.map((row) => [row.account_code, row.account_name, row.closing_balance]),
    ["", "Saldo laba belum ditutup", reports.neraca.retainedEarnings],
    ["", "Total Ekuitas + Saldo Laba", reports.neraca.equityTotal + reports.neraca.retainedEarnings],
    [],
    ["Pemeriksaan", "Aset = Kewajiban + Ekuitas + Saldo laba", reports.neraca.balanced ? "Seimbang" : "TIDAK SEIMBANG"],
  ];
  const arusKasRows: XlsxCell[][] = [
    ["Arus Kas"],
    ["Periode", periode],
    [],
    ["Kode", "Nama Akun", "Saldo Awal (Rp)", "Masuk (Rp)", "Keluar (Rp)", "Saldo Akhir (Rp)"],
    ...reports.arusKas.rows.map((row) => [
      row.account_code,
      row.account_name,
      row.opening_balance,
      row.period_debit,
      row.period_credit,
      row.closing_balance,
    ]),
    ["", "Total", reports.arusKas.openingTotal, reports.arusKas.inflowTotal, reports.arusKas.outflowTotal, reports.arusKas.closingTotal],
  ];
  return [
    { name: "Laba Rugi", rows: labaRugiRows },
    { name: "Neraca", rows: neracaRows },
    { name: "Arus Kas", rows: arusKasRows },
  ];
}

function csvFor(
  bagian: string,
  reports: NonNullable<Awaited<ReturnType<typeof loadMonthlyReports>>>,
): ExportCell[][] {
  if (bagian === "laba-rugi") {
    return [
      ["Bagian", "Kode", "Nama Akun", "Jumlah (Rp)"],
      ...reports.labaRugi.revenueRows.map((row) => ["Pendapatan", row.account_code, row.account_name, row.period_credit - row.period_debit]),
      ...reports.labaRugi.expenseRows.map((row) => ["Beban", row.account_code, row.account_name, row.period_debit - row.period_credit]),
      ["Total Pendapatan", "", "", reports.labaRugi.revenueTotal],
      ["Total Beban", "", "", reports.labaRugi.expenseTotal],
      ["Surplus / Defisit", "", "", reports.labaRugi.surplus],
    ];
  }
  if (bagian === "neraca") {
    return [
      ["Bagian", "Kode", "Nama Akun", "Saldo (Rp)"],
      ...reports.neraca.assetRows.map((row) => ["Aset", row.account_code, row.account_name, row.closing_balance]),
      ...reports.neraca.liabilityRows.map((row) => ["Kewajiban", row.account_code, row.account_name, row.closing_balance]),
      ...reports.neraca.equityRows.map((row) => ["Ekuitas", row.account_code, row.account_name, row.closing_balance]),
      ["Saldo laba belum ditutup", "", "", reports.neraca.retainedEarnings],
      ["Total Aset", "", "", reports.neraca.assetTotal],
      ["Total Kewajiban + Ekuitas + Saldo laba", "", "", reports.neraca.liabilityTotal + reports.neraca.equityTotal + reports.neraca.retainedEarnings],
      ["Pemeriksaan", "", "", reports.neraca.balanced ? "Seimbang" : "TIDAK SEIMBANG"],
    ];
  }
  return [
    ["Kode", "Nama Akun", "Saldo Awal (Rp)", "Masuk (Rp)", "Keluar (Rp)", "Saldo Akhir (Rp)"],
    ...reports.arusKas.rows.map((row) => [
      row.account_code,
      row.account_name,
      row.opening_balance,
      row.period_debit,
      row.period_credit,
      row.closing_balance,
    ]),
    ["Total", "", reports.arusKas.openingTotal, reports.arusKas.inflowTotal, reports.arusKas.outflowTotal, reports.arusKas.closingTotal],
  ];
}

export async function GET(request: Request): Promise<Response> {
  const identity = await requireIdentity("finance:read");
  const search = new URL(request.url).searchParams;
  const format = String(search.get("format") ?? "xlsx");
  const bulan = String(search.get("bulan") ?? "").trim();
  const bagian = String(search.get("bagian") ?? "laba-rugi").trim();

  if (format !== "xlsx" && format !== "csv") return exportInvalid("Format harus xlsx atau csv.");
  if (!monthlyReportRange(bulan)) return exportInvalid("Parameter bulan harus YYYY-MM yang valid.");
  if (format === "csv" && !BAGIAN.has(bagian)) {
    return exportInvalid("Parameter bagian harus laba-rugi, neraca, atau arus-kas.");
  }

  try {
    const sql = getV9Sql();
    const executor: QueryExecutor = async (strings, ...values) => ({
      rows: rowsFromResult<Record<string, unknown>>(await sql(strings, ...values)),
    });
    const reports = await loadMonthlyReports(executor, identity.organizationId, bulan);
    if (!reports) return exportInvalid("Parameter bulan tidak valid.");

    if (format === "csv") {
      const rows = csvFor(bagian, reports);
      return new Response(buildCsv(rows), {
        headers: exportHeaders(exportFilename(`laporan-bulanan-${bulan}-${bagian}`, "csv"), "csv", rows.length),
      });
    }
    const sheets = sheetsFor(reports);
    const rowCount = sheets.reduce((total, sheet) => total + sheet.rows.length, 0);
    return new Response(buildXlsx(sheets), {
      headers: exportHeaders(exportFilename(`laporan-bulanan-${bulan}`, "xlsx"), "xlsx", rowCount),
    });
  } catch (reason) {
    console.warn("[finance-monthly-export] failed", reason instanceof Error ? reason.name : "UnknownError");
    return Response.json({ error: "Ekspor laporan bulanan gagal." }, { status: 500 });
  }
}
