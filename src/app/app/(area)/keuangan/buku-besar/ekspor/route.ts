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

interface LedgerRow {
  journal_date: string;
  reference_no: string;
  description: string;
  source_reference: string | null;
  line_number: number;
  memo: string | null;
  debit: string;
  credit: string;
}

interface AccountRow {
  id: string;
  account_code: string;
  account_name: string;
  normal_balance: string;
}

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export async function GET(request: Request): Promise<Response> {
  const identity = await requireIdentity("finance:read");
  const search = new URL(request.url).searchParams;
  const format = String(search.get("format") ?? "xlsx");
  const accountId = String(search.get("account_id") ?? "").trim();
  const start = String(search.get("start") ?? "").trim();
  const end = String(search.get("end") ?? "").trim();

  if (format !== "xlsx" && format !== "csv") return exportInvalid("Format harus xlsx atau csv.");
  if (!accountId) return exportInvalid("Parameter account_id wajib diisi.");
  if ((start && !validDate(start)) || (end && !validDate(end))) {
    return exportInvalid("Parameter start dan end harus tanggal YYYY-MM-DD yang valid.");
  }
  if (start && end && start > end) return exportInvalid("Tanggal start tidak boleh melewati end.");

  try {
    const sql = getV9Sql();
    const accountResult = await sql`
      SELECT id::text AS id, account_code, account_name, normal_balance
      FROM v9.finance_accounts
      WHERE id = ${accountId}::uuid
        AND organization_id = ${identity.organizationId}
    `;
    const account = rowsFromResult<AccountRow>(accountResult)[0];
    if (!account) return exportInvalid("Akun tidak ditemukan pada organisasi ini.");

    const [openingResult, linesResult] = await Promise.all([
      sql`
        SELECT COALESCE(sum(
          CASE WHEN ${account.normal_balance}::text = 'debit'
            THEN line.debit - line.credit
            ELSE line.credit - line.debit
          END
        ),0)::numeric(18,2) AS balance
        FROM v9.finance_journal_lines AS line
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
        WHERE line.organization_id = ${identity.organizationId}
          AND line.account_id = ${accountId}::uuid
          AND journal.status = 'posted'
          AND NULLIF(${start}, '') IS NOT NULL
          AND journal.journal_date < NULLIF(${start}, '')::date
      `,
      sql`
        SELECT
          journal.journal_date::text AS journal_date,
          journal.reference_no,
          journal.description,
          journal.source_reference,
          line.line_number,
          line.memo,
          line.debit::text AS debit,
          line.credit::text AS credit
        FROM v9.finance_journal_lines AS line
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
        WHERE line.organization_id = ${identity.organizationId}
          AND line.account_id = ${accountId}::uuid
          AND journal.status = 'posted'
          AND (NULLIF(${start}, '') IS NULL OR journal.journal_date >= NULLIF(${start}, '')::date)
          AND (NULLIF(${end}, '') IS NULL OR journal.journal_date <= NULLIF(${end}, '')::date)
        ORDER BY journal.journal_date, journal.reference_no, line.line_number
        LIMIT 2000
      `,
    ]);
    const opening = Number(rowsFromResult<{ balance: string }>(openingResult)[0]?.balance ?? 0);
    const lines = rowsFromResult<LedgerRow>(linesResult);
    const sign = account.normal_balance === "debit" ? 1 : -1;

    let running = opening;
    const body: ExportCell[][] = lines.map((row) => {
      running += sign * (Number(row.debit) - Number(row.credit));
      return [
        row.journal_date,
        row.reference_no,
        row.description,
        row.source_reference ?? "",
        row.line_number,
        row.memo ?? "",
        Number(row.debit),
        Number(row.credit),
        Math.round(running * 100) / 100,
      ];
    });
    const totalDebit = lines.reduce((total, row) => total + Number(row.debit), 0);
    const totalCredit = lines.reduce((total, row) => total + Number(row.credit), 0);
    const closing = Math.round(running * 100) / 100;

    const header: ExportCell[] = [
      "Tanggal",
      "Referensi",
      "Uraian",
      "Sumber",
      "Baris",
      "Memo",
      "Debit (Rp)",
      "Kredit (Rp)",
      "Saldo Berjalan (Rp)",
    ];
    const title = `${account.account_code} — ${account.account_name}`;
    const periode = start || end ? `${start || "(awal)"} s.d. ${end || "(akhir)"}` : "Seluruh tanggal";

    if (format === "csv") {
      const csvRows: ExportCell[][] = [
        ["Buku Besar", title],
        ["Periode", periode],
        ["Saldo awal", opening],
        header,
        ...body,
        ["", "TOTAL", "", "", "", "", totalDebit, totalCredit, closing],
      ];
      return new Response(buildCsv(csvRows), {
        headers: exportHeaders(
          exportFilename(`buku-besar-${account.account_code}-${start || "awal"}-${end || "akhir"}`, "csv"),
          "csv",
          csvRows.length,
        ),
      });
    }

    const sheetRows: XlsxCell[][] = [
      ["Buku Besar"],
      ["Akun", title],
      ["Periode", periode],
      ["Saldo awal (Rp)", opening],
      [],
      header,
      ...body,
      ["", "TOTAL", "", "", "", "", totalDebit, totalCredit, closing],
    ];
    return new Response(buildXlsx([{ name: "Buku Besar", rows: sheetRows }]), {
      headers: exportHeaders(
        exportFilename(`buku-besar-${account.account_code}-${start || "awal"}-${end || "akhir"}`, "xlsx"),
        "xlsx",
        sheetRows.length,
      ),
    });
  } catch (reason) {
    console.warn("[general-ledger-export] failed", reason instanceof Error ? reason.name : "UnknownError");
    return Response.json({ error: "Ekspor buku besar gagal." }, { status: 500 });
  }
}
