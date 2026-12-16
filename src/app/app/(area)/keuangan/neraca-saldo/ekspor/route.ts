import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { buildXlsx, type XlsxCell } from "@/lib/xlsx";
import {
  buildCsv,
  exportFilename,
  exportHeaders,
  exportInvalid,
  type ExportCell,
} from "@/lib/report-export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface TrialBalanceRow {
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  debit_total: string;
  credit_total: string;
  debit_balance: string;
  credit_balance: string;
}

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export async function GET(request: Request): Promise<Response> {
  const identity = await requireIdentity("finance:read");
  const search = new URL(request.url).searchParams;
  const format = String(search.get("format") ?? "xlsx");
  const asOf = String(search.get("as_of") ?? "").trim();

  if (format !== "xlsx" && format !== "csv") return exportInvalid("Format harus xlsx atau csv.");
  if (asOf && !validDate(asOf)) return exportInvalid("Parameter as_of harus tanggal YYYY-MM-DD yang valid.");

  try {
    const sql = getV9Sql();
    const todayResult = await sql`
      SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date::text AS report_date
    `;
    const reportDate = asOf || rowsFromResult<{ report_date: string }>(todayResult)[0]?.report_date || new Date().toISOString().slice(0, 10);

    const result = await sql`
      WITH posted_totals AS (
        SELECT
          line.account_id,
          sum(line.debit)::numeric(18,2) AS debit_total,
          sum(line.credit)::numeric(18,2) AS credit_total
        FROM v9.finance_journal_lines AS line
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
        WHERE line.organization_id = ${identity.organizationId}
          AND journal.status = 'posted'
          AND journal.journal_date <= ${reportDate}::date
        GROUP BY line.account_id
      )
      SELECT
        account.account_code,
        account.account_name,
        account.account_type,
        account.normal_balance,
        COALESCE(posted_totals.debit_total,0)::text AS debit_total,
        COALESCE(posted_totals.credit_total,0)::text AS credit_total,
        GREATEST(COALESCE(posted_totals.debit_total,0)-COALESCE(posted_totals.credit_total,0),0)::text AS debit_balance,
        GREATEST(COALESCE(posted_totals.credit_total,0)-COALESCE(posted_totals.debit_total,0),0)::text AS credit_balance
      FROM v9.finance_accounts AS account
      LEFT JOIN posted_totals ON posted_totals.account_id = account.id
      WHERE account.organization_id = ${identity.organizationId}
        AND account.status = 'active'
        AND account.is_postable = true
      ORDER BY account.account_code
      LIMIT 500
    `;
    const rows = rowsFromResult<TrialBalanceRow>(result);
    const totalDebitBalance = rows.reduce((total, row) => total + Number(row.debit_balance), 0);
    const totalCreditBalance = rows.reduce((total, row) => total + Number(row.credit_balance), 0);
    const balanced = Math.round(totalDebitBalance * 100) === Math.round(totalCreditBalance * 100);

    const header: ExportCell[] = [
      "Kode",
      "Nama Akun",
      "Jenis",
      "Saldo Normal",
      "Total Debit (Rp)",
      "Total Kredit (Rp)",
      "Saldo Debit (Rp)",
      "Saldo Kredit (Rp)",
    ];
    const body = rows.map((row) => [
      row.account_code,
      row.account_name,
      row.account_type,
      row.normal_balance,
      Number(row.debit_total),
      Number(row.credit_total),
      Number(row.debit_balance),
      Number(row.credit_balance),
    ]);
    const totalRow: ExportCell[] = [
      "",
      "TOTAL",
      "",
      "",
      "",
      "",
      totalDebitBalance,
      totalCreditBalance,
    ];
    const balanceRow: ExportCell[] = ["", "Pemeriksaan", "", "", "", "", "", balanced ? "Seimbang" : "TIDAK SEIMBANG"];

    if (format === "csv") {
      const csvRows = [header, ...body, totalRow, balanceRow];
      return new Response(buildCsv(csvRows), {
        headers: exportHeaders(exportFilename(`neraca-saldo-${reportDate}`, "csv"), "csv", csvRows.length),
      });
    }

    const sheetRows: XlsxCell[][] = [
      ["Neraca Saldo"],
      ["Per tanggal", reportDate],
      [],
      header,
      ...body,
      totalRow,
      balanceRow,
    ];
    return new Response(buildXlsx([{ name: "Neraca Saldo", rows: sheetRows }]), {
      headers: exportHeaders(exportFilename(`neraca-saldo-${reportDate}`, "xlsx"), "xlsx", sheetRows.length),
    });
  } catch (reason) {
    console.warn("[trial-balance-export] failed", reason instanceof Error ? reason.name : "UnknownError");
    return Response.json({ error: "Ekspor neraca saldo gagal." }, { status: 500 });
  }
}
