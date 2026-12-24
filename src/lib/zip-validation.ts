import "server-only";

/**
 * zip-validation — mandat Document Center T2 (§C: "validasi ZIP: path traversal,
 * ZIP bomb, executable, arsip bersarang").
 *
 * Parser STRUKTUR ZIP mandiri tanpa dependensi luar, berjalan di atas byte di
 * memori (unggahan maks 3 MiB). Ini validasi STRUKTUR — BUKAN antivirus;
 * malware scan tidak tersedia dan tidak diklaim (#D2=C). Jangan terima berkas
 * yang tidak dapat diperiksa strukturnya.
 */

export interface ZipEntryInfo {
  name: string;
  compressedSize: number;
  uncompressedSize: number;
  method: number;
  encrypted: boolean;
}

export type ZipValidationResult =
  | { ok: true; entries: ZipEntryInfo[] }
  | { ok: false; reason: string };

/** Batas anti zip-bomb ( ukuran unggahan maks 3 MiB — angka longgar tp tetap aman ). */
export const ZIP_LIMITS = {
  maxEntries: 200,
  maxTotalUncompressedBytes: 64 * 1024 * 1024,
  maxCompressionRatio: 200,
  ratioFloorBytes: 1024 * 1024,
} as const;

/** Ekstensi executable yang DITOLAK di dalam arsip (mandat §C "executable"). */
export const DENIED_ARCHIVE_EXTENSIONS = new Set([
  "exe", "bat", "cmd", "com", "scr", "msi", "dll", "ps1", "vbs", "vbe", "jse", "wsf", "jar", "hta", "lnk",
]);

/** Arsip bersarang DITOLAK (mandat §C "arsip bersarang" — tak dapat diperiksa isinya di sini). */
export const NESTED_ARCHIVE_EXTENSIONS = new Set([
  "zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "iso", "cab",
]);

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const MAX_EOCD_SCAN = 22 + 65535;

function leafExtension(name: string): string {
  const leaf = name.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";
  const dot = leaf.lastIndexOf(".");
  return dot > 0 ? leaf.slice(dot + 1).toLowerCase() : "";
}

export function validateZipArchive(
  bytes: Uint8Array,
  options: { requireOdfMimetype?: boolean } = {},
): ZipValidationResult {
  if (bytes.length < 22) return { ok: false, reason: "berkas terlalu kecil untuk sebuah arsip ZIP" };
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05) && (bytes[3] === 0x04 || bytes[3] === 0x06))) {
    return { ok: false, reason: "tanda tangan ZIP tidak dikenali" };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Cari End Of Central Directory dari belakang (komen maks 64 KiB).
  let eocd = -1;
  const scanStart = Math.max(0, bytes.length - MAX_EOCD_SCAN);
  for (let i = bytes.length - 22; i >= scanStart; i--) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) { eocd = i; break; }
  }
  if (eocd < 0) return { ok: false, reason: "struktur ZIP rusak (EOCD tidak ditemukan)" };

  const totalEntries = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    return { ok: false, reason: "ZIP64 belum didukung — kompresi ulang tanpa ZIP64 lalu unggah kembali" };
  }
  if (totalEntries === 0) return { ok: false, reason: "arsip ZIP kosong" };
  if (totalEntries > ZIP_LIMITS.maxEntries) {
    return { ok: false, reason: `terlalu banyak entri (${totalEntries} > ${ZIP_LIMITS.maxEntries}) — indikasi arsip mencurigakan` };
  }
  if (centralOffset + centralSize > bytes.length) return { ok: false, reason: "struktur ZIP rusak (direktori pusat di luar berkas)" };

  const decoder = new TextDecoder("utf-8", { fatal: false });
  const entries: ZipEntryInfo[] = [];
  let offset = centralOffset;
  let totalUncompressed = 0;

  for (let index = 0; index < totalEntries; index++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== CENTRAL_SIGNATURE) {
      return { ok: false, reason: "struktur ZIP rusak (entri direktori pusat tidak valid)" };
    }
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const nameStart = offset + 46;
    if (nameStart + nameLength > bytes.length) return { ok: false, reason: "struktur ZIP rusak (nama entri terpotong)" };
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));

    if (name.includes("\u0000")) return { ok: false, reason: "nama entri memuat byte NUL" };
    if (/^([\\/]|[A-Za-z]:)/.test(name)) return { ok: false, reason: `path absolut di dalam arsip ditolak: ${name}` };
    if (name.split(/[\\/]/).some((segment) => segment === "..")) {
      return { ok: false, reason: `path traversal di dalam arsip ditolak: ${name}` };
    }
    const encrypted = (flags & 0x1) !== 0;
    if (encrypted) return { ok: false, reason: `entri terenkripsi tidak dapat divalidasi: ${name}` };
    if (method !== 0 && method !== 8) return { ok: false, reason: `metode kompresi tidak didukung (hanya simpan/deflate): ${name}` };

    const extension = leafExtension(name);
    const isDirectory = /[\\/]$/.test(name);
    if (!isDirectory && DENIED_ARCHIVE_EXTENSIONS.has(extension)) {
      return { ok: false, reason: `arsip memuat berkas executable (${name}) — ditolak` };
    }
    if (!isDirectory && NESTED_ARCHIVE_EXTENSIONS.has(extension)) {
      return { ok: false, reason: `arsip bersarang tidak diterima (${name}) — ekstrak dan unggah isinya` };
    }
    if (compressedSize > 0 && uncompressedSize > ZIP_LIMITS.ratioFloorBytes &&
        uncompressedSize / Math.max(compressedSize, 1) > ZIP_LIMITS.maxCompressionRatio) {
      return { ok: false, reason: `rasio kompresi tidak wajar pada ${name} — indikasi ZIP bomb` };
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > ZIP_LIMITS.maxTotalUncompressedBytes) {
      return { ok: false, reason: "total ukuran hasil ekstrak tidak wajar — indikasi ZIP bomb" };
    }

    entries.push({ name, compressedSize, uncompressedSize, method, encrypted });
    offset = nameStart + nameLength + extraLength + commentLength;
  }

  if (options.requireOdfMimetype) {
    const hasMimetype = entries.some((entry) => entry.name === "mimetype");
    if (!hasMimetype) return { ok: false, reason: "berkas ODF tidak memiliki entri mimetype yang diwajibkan format" };
  }
  return { ok: true, entries };
}
