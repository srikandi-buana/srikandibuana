/**
 * report-export — helper ekspor spreadsheet (CSV & XLSX) untuk tabel laporan
 * keuangan (langkah 30). CSV memakai kutipan RFC 4180 + proteksi evaluasi
 * formula spreadsheet (sel yang diawali =, +, -, @ diberi awalan apostrof,
 * pola studio-history-csv). XLSX dibangun oleh src/lib/xlsx.ts (teks selalu
 * literal sehingga formula injection tidak mungkin dievaluasi).
 */

export type ExportCell = string | number | null;

const FORMULA_PREFIX = /^[\t\r\n]|^[\s\uFEFF]*[=+\-@]/;

export function csvCell(value: ExportCell): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  const text = String(value);
  const safe = FORMULA_PREFIX.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function buildCsv(rows: ExportCell[][]): string {
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Nama berkas aman untuk Content-Disposition (huruf, angka, titik, strip). */
export function exportFilename(base: string, extension: "csv" | "xlsx"): string {
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return `${cleaned || "laporan"}.${extension}`;
}

export function exportHeaders(
  filename: string,
  format: "csv" | "xlsx",
  rowCount: number,
): Record<string, string> {
  return {
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "Content-Type":
      format === "csv"
        ? "text/csv; charset=utf-8"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "X-Export-Row-Count": String(rowCount),
  };
}

/** Merespons permintaan ekspor yang parameter-nya tidak valid. */
export function exportInvalid(message: string): Response {
  return Response.json(
    { error: message },
    {
      status: 400,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
      },
    },
  );
}
