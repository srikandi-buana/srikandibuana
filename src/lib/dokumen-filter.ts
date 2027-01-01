/**
 * dokumen-filter — mandat Document Center T4 (§D §G; rancangan §7 T4).
 *
 * Logika pencarian + filter Pusat Berkas sebagai fungsi MURNI (teruji unit):
 * SELALU dijalankan SETELAH query berlingkup — sehingga tidak pernah
 * melebarkan akses ataupun membocorkan berkas di luar lingkup (mandat §G:
 * "jangan bocorkan nama/metadata/URL/keberadaan dokumen privat").
 */

export interface DocumentFileLike {
  file_name: string;
  title?: string | null;
  description?: string | null;
  publisher_label?: string | null;
  mime_type: string;
  document_class?: string | null;
  review_status?: string | null;
  created_at: string;
}

export const FORMAT_FILTER_OPTIONS = [
  { key: "", label: "Semua format" },
  { key: "pdf", label: "PDF" },
  { key: "word", label: "Word" },
  { key: "excel", label: "Excel" },
  { key: "ppt", label: "PowerPoint" },
  { key: "odf", label: "ODF" },
  { key: "csv", label: "CSV" },
  { key: "zip", label: "ZIP" },
  { key: "lainnya", label: "Lainnya" },
] as const;

export function formatKeyForMime(mime: string): string {
  if (mime === "application/pdf") return "pdf";
  if (mime === "application/msword" || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "word";
  if (mime === "application/vnd.ms-excel" || mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") return "excel";
  if (mime === "application/vnd.ms-powerpoint" || mime === "application/vnd.openxmlformats-officedocument.presentationml.presentation") return "ppt";
  if (mime.startsWith("application/vnd.oasis.opendocument.")) return "odf";
  if (mime === "text/csv" || mime === "application/csv") return "csv";
  if (mime === "application/zip") return "zip";
  return "lainnya";
}

export function mimeFormatLabel(mime: string): string {
  const labels: Record<string, string> = {
    "application/pdf": "PDF",
    "application/msword": "DOC",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
    "application/vnd.ms-excel": "XLS",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
    "application/vnd.ms-powerpoint": "PPT",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PPTX",
    "application/vnd.oasis.opendocument.text": "ODT",
    "application/vnd.oasis.opendocument.spreadsheet": "ODS",
    "application/vnd.oasis.opendocument.presentation": "ODP",
    "text/csv": "CSV",
    "application/csv": "CSV",
    "application/zip": "ZIP",
  };
  if (labels[mime]) return labels[mime];
  if (mime.startsWith("image/")) return "Gambar";
  if (mime.startsWith("video/")) return "Video";
  return "Berkas";
}

/** Normalisasi kata kunci pencarian — ringan, aman, tanpa wildcard SQL (pencocokan di JS). */
export function normalizeSearchQuery(input: unknown): string {
  return String(input ?? "").trim().toLowerCase().slice(0, 100);
}

export function matchesSearchQuery(file: DocumentFileLike, query: string): boolean {
  if (!query) return true;
  const haystack = [file.title, file.file_name, file.description, file.publisher_label]
    .map((value) => String(value ?? "").toLowerCase());
  return haystack.some((value) => value.includes(query));
}

export function availableYears(files: DocumentFileLike[]): string[] {
  const years = new Set<string>();
  for (const file of files) {
    const year = String(new Date(file.created_at).getFullYear());
    if (/^\d{4}$/.test(year)) years.add(year);
  }
  return [...years].sort((a, b) => Number(b) - Number(a));
}

export interface DocumentFilterState {
  kelas: string;
  format: string;
  tahun: string;
  q: string;
}

export type DocumentView = "list" | "grid";

/**
 * Mode tampilan dikendalikan oleh URL, bukan tombol dekoratif atau state
 * simulasi. Daftar tetap bawaan; nilai tak dikenal tidak pernah membuka grid.
 */
export function normalizeDocumentView(input: unknown): DocumentView {
  return input === "grid" ? "grid" : "list";
}

export function matchesKelas(file: DocumentFileLike, key: string): boolean {
  if (key === "") return true;
  if (key === "belum") return !file.document_class;
  if (key === "review") return file.review_status === "menunggu";
  return file.document_class === key;
}

/** Saring SETELAH himpunan berlingkup — tidak pernah menambah berkas di luar masukan. */
export function filterDocuments<T extends DocumentFileLike>(files: T[], state: DocumentFilterState): T[] {
  return files.filter((file) =>
    matchesKelas(file, state.kelas) &&
    (state.format === "" || formatKeyForMime(file.mime_type) === state.format) &&
    (state.tahun === "" || String(new Date(file.created_at).getFullYear()) === state.tahun) &&
    matchesSearchQuery(file, state.q),
  );
}

/** Validasi state dari searchParams — nilai tak dikenal kembali ke netral (bukan error). */
export function normalizeFilterState(params: { kelas?: string; format?: string; tahun?: string; q?: string },
  ops: { documentColumnsReady: boolean; reviewColumnsReady: boolean }): DocumentFilterState {
  const kelasSah = ["", "publik", "anggota", "internal", "belum", ...(ops.reviewColumnsReady ? ["review"] : [])];
  const kelas = ops.documentColumnsReady && kelasSah.includes(params.kelas ?? "") ? (params.kelas ?? "") : "";
  const format = FORMAT_FILTER_OPTIONS.some((item) => item.key === (params.format ?? "")) ? (params.format ?? "") : "";
  const tahun = /^\d{4}$/.test(params.tahun ?? "") ? (params.tahun ?? "") : "";
  return { kelas, format, tahun, q: normalizeSearchQuery(params.q) };
}
