import "server-only";

import { cache } from "react";
import { rowsFromResult, type getV9Sql } from "@/lib/db";

/**
 * dokumen-center — mandata Document Center T1 (`DOKUMEN_CENTER_RANCANGAN.md` §4).
 *
 * Klasifikasi = LABEL (mandat §B); kebijakan akses TETAP scope_kind + guard
 * server-side. Kolom `document_class` pada `v9.file_assets` bersifat NULLable
 * (migrasi 0133) — NULL = "belum terklasifikasi", TIDAK ditebak massal.
 *
 * Kompatibilitas penerapan: produksi mungkin menjalankan kode SEBELUM migrasi
 * 0133 diterapkan (auto-deploy Vercel). Karena itu setiap pembacaan/penulisan
 * kolom baru WAJIB lewat probe `fileAssetsHasDocumentCenterColumns` + fallback
 * jujur — tanpa itu, unggahan/daftar berkas akan 500 sebelum migrasi masuk.
 */

/** Kelas yang DAPAT DIPILIH di T1. 'mitra' menyusul (#D3/#E5) — jangan tampilkan yang tak dapat digunakan. */
export const DOCUMENT_CENTER_SELECTABLE_CLASSES = ["publik", "anggota", "internal"] as const;
export type DocumentCenterSelectableClass = (typeof DOCUMENT_CENTER_SELECTABLE_CLASSES)[number];

export const DOCUMENT_CLASS_LABELS: Record<string, string> = {
  publik: "Publik — menunggu alur persetujuan",
  anggota: "Anggota",
  mitra: "Mitra",
  internal: "Arsip Internal",
};

export const DOCUMENT_CENTER_UNCLASSIFIED_LABEL = "Belum terklasifikasi";

/**
 * T2 mandat Document Center: MIME yang berupa kontainer ZIP — WAJIB lolos
 * validasi struktur `validateZipArchive` (path traversal/ZIP bomb/executable/
 * arsip bersarang) selain magic bytes. OOXML juga ZIP — ikut divalidasi.
 */
export const ZIP_CONTAINER_MIMES = new Set([
  "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",
]);

export function isOdfMime(mime: string): boolean {
  return mime.startsWith("application/vnd.oasis.opendocument.");
}

export function normalizeDocumentClass(input: unknown): DocumentCenterSelectableClass | null {
  const value = String(input ?? "").trim();
  return (DOCUMENT_CENTER_SELECTABLE_CLASSES as readonly string[]).includes(value)
    ? (value as DocumentCenterSelectableClass)
    : null;
}

export function documentClassLabel(value: string | null | undefined): string {
  if (!value) return DOCUMENT_CENTER_UNCLASSIFIED_LABEL;
  return DOCUMENT_CLASS_LABELS[value] ?? DOCUMENT_CENTER_UNCLASSIFIED_LABEL;
}

/**
 * Probe keberadaan kolom migrasi 0133 (di-cache per permintaan). `false` =
 * kode berjalan dalam mode kompatibilitas (query/insert lama, tanpa kolom baru)
 * sampai migrasi diterapkan dengan izin eksplisit.
 */
export const fileAssetsHasDocumentCenterColumns = cache(
  async (sql: ReturnType<typeof getV9Sql>): Promise<boolean> => {
    try {
      const result = await sql`
        SELECT count(*)::int AS jumlah
        FROM information_schema.columns
        WHERE table_schema = 'v9'
          AND table_name = 'file_assets'
          AND column_name IN ('document_class', 'title', 'description')
      `;
      const row = rowsFromResult<{ jumlah: number }>(result)[0];
      return (row?.jumlah ?? 0) === 3;
    } catch {
      return false;
    }
  },
);
