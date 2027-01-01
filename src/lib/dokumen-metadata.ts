/**
 * Validasi metadata dokumen — murni dan tanpa akses database.
 * Hanya judul yang dapat diubah; nama berkas, blob, dan izin tidak disentuh.
 */
export function normalizeDocumentTitle(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 200) return null;
  const normalized = trimmed
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized.length > 0 && normalized.length <= 200 ? normalized : null;
}
