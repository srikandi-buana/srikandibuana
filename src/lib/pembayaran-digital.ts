/**
 * Logika murni pembayaran digital QRIS/VA (langkah 51) — validasi kanal,
 * klaim, dan keputusan verifikasi. Tanpa I/O.
 *
 * Prinsip jujur:
 * - Klaim = "pembeli mengaku sudah membayar + bukti"; BUKAN pembayaran.
 *   Pembayaran baru lahir saat pengurus memverifikasi bukti terhadap mutasi
 *   bank/e-wallet nyata lalu mencatatkannya (diterima) — tanpa verifikasi
 *   otomatis.
 * - Penerima (penerima uang) tidak boleh memverifikasi klaimnya sendiri
 *   (pemisahan tugas seperti transisi posted: approver ≠ creator).
 */

export type BentukKanal = "qris" | "va";

export type InputKanal = {
  kind: string;
  label: string;
  provider: string;
  accountNumber: string;
  holderName: string;
  instructions: string;
};

export function validasiKanal(input: unknown): { valid: boolean; alasan?: string; hasil?: InputKanal } {
  const isi = (input ?? {}) as Record<string, unknown>;
  const kind = String(isi.kind ?? "").trim();
  const label = String(isi.label ?? "").trim();
  const provider = String(isi.provider ?? "").trim();
  const accountNumber = String(isi.accountNumber ?? "").trim();
  const holderName = String(isi.holderName ?? "").trim();
  const instructions = String(isi.instructions ?? "").trim();
  if (kind !== "qris" && kind !== "va") return { valid: false, alasan: "Jenis kanal harus QRIS atau VA." };
  if (label.length < 2 || label.length > 80) return { valid: false, alasan: "Label kanal 2–80 karakter." };
  if (provider.length > 80 || accountNumber.length > 60 || holderName.length > 120 || instructions.length > 1000) {
    return { valid: false, alasan: "Periksa panjang nama bank/e-wallet, nomor rekening, nama pemegang, dan petunjuk." };
  }
  if (kind === "va" && accountNumber.length < 4) {
    return { valid: false, alasan: "Kanal VA membutuhkan nomor rekening/virtual account." };
  }
  return { valid: true, hasil: { kind, label, provider, accountNumber, holderName, instructions } };
}

export function validasiNominal(input: unknown): { valid: boolean; alasan?: string; hasil?: number } {
  const nilai = Number(input);
  if (!Number.isFinite(nilai) || nilai <= 0) return { valid: false, alasan: "Nominal klaim harus lebih besar dari nol." };
  if (Math.round(nilai * 100) !== nilai * 100) return { valid: false, alasan: "Nominal maksimal dua angka desimal." };
  if (nilai > 9999999999999999) return { valid: false, alasan: "Nominal terlalu besar." };
  return { valid: true, hasil: nilai };
}

/** Alasan penolakan wajib 3–500 karakter — penolakan tanpa alasan tidak jujur bagi pelanggan. */
export function validasiAlasanTolak(input: unknown): { valid: boolean; alasan?: string; hasil?: string } {
  const teks = String(input ?? "").trim();
  if (teks.length < 3 || teks.length > 500) {
    return { valid: false, alasan: "Alasan penolakan wajib diisi (3–500 karakter)." };
  }
  return { valid: true, hasil: teks };
}
