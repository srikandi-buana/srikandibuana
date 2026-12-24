// Hash isi dokumen yang DETERMINISTIK untuk tanda tangan digital (D6).
//
// Masalah nyata yang diperbaiki: `content_json` disimpan sebagai `jsonb`, dan
// PostgreSQL mengurutkan ulang kunci objek saat menyimpan. Hash yang dulu
// dihitung dari `JSON.stringify(content)` (urutan sisipan JS) TIDAK dapat
// direproduksi dari baris tersimpan → "verifikasi = komputasi ulang hash"
// selalu bisa gagal palsu. Serialisasi kanonik di bawah mengurutkan kunci
// objek secara rekursif, sehingga konten logis identik selalu menghasilkan
// string dan SHA-256 identik — dari sumber mana pun.
//
// Catatan kompatibilitas: generasi lama menyimpan hash historis (serialisasi
// lama); perbandingan verifikasi berjalan antara nilai tersimpan (endorsement ↔
// generation) dan tidak dihitung ulang dari content_json, jadi dokumen lama
// tidak terpengaruh. Generasi baru memakai hash kanonik.
import { createHash } from "node:crypto";

/** Serialisasi JSON kanonik: kunci objek diurutkan rekursif, tanpa spasi. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
    .join(",")}}`;
}

/** SHA-256 heksadesimal atas serialisasi kanonik isi dokumen. */
export function contentSha256Hex(content: unknown): string {
  return createHash("sha256").update(canonicalJson(content), "utf8").digest("hex");
}
