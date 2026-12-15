/**
 * Ekspor dinamis jawaban formulir — penyusunan CSV dari jawaban yang dirujuk
 * ke versi skemanya masing-masing. Kolom = gabungan kunci skema lintas versi
 * (urut versi, label dari versi terbaru yang mendefinisikannya) sehingga
 * jawaban versi lama tetap terbaca tanpa pernah dikarang.
 */

export interface FormExportColumn {
  key: string;
  label: string;
  type: string;
}

export interface FormExportSchemaField {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string[];
}

export interface FormExportVersion {
  version_no: number;
  schema_fields: FormExportSchemaField[];
}

export interface FormExportSubmission {
  version_no: number;
  respondent_name: string | null;
  created_at: string;
  answers: Record<string, unknown>;
}

export function formExportColumns(versions: FormExportVersion[]): FormExportColumn[] {
  const kolom = new Map<string, FormExportColumn>();
  const urut = [...versions].sort((a, b) => a.version_no - b.version_no);
  for (const versi of urut) {
    for (const item of versi.schema_fields ?? []) {
      if (!item.key) continue;
      kolom.set(item.key, { key: item.key, label: item.label || item.key, type: item.type });
    }
  }
  return [...kolom.values()];
}

function sel(value: string): string {
  return '"' + value.replace(/"/g, '""') + '"';
}

function formatNilai(item: FormExportColumn | undefined, nilai: unknown): string {
  if (nilai === undefined || nilai === null) return "";
  if (item?.type === "centang") return nilai ? "Ya" : "Tidak";
  return String(nilai);
}

export function buildFormExportCsv(
  columns: FormExportColumn[],
  submissions: FormExportSubmission[],
): string {
  const header = ["waktu", "responden", "versi_skema", ...columns.map((kolom) => kolom.label)];
  const lines = [header.map(sel).join(",")];
  for (const jawaban of submissions) {
    const baris = [
      jawaban.created_at ?? "",
      jawaban.respondent_name ?? "",
      `Versi ${jawaban.version_no}`,
    ];
    for (const kolom of columns) {
      baris.push(formatNilai(kolom, jawaban.answers ? jawaban.answers[kolom.key] : undefined));
    }
    lines.push(baris.map(sel).join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
