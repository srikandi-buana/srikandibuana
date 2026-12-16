/**
 * payment-posting.ts — logika murni pengesahan pembayaran POS dan posting
 * jurnal penjualan otomatis (migrasi 0099). Kuitansi tetap dokumen terpisah
 * dari jurnal penjualan; setelah pembayaran disahkan oleh pemeriksa kedua,
 * jurnal penjualan POS diposting otomatis (debit register kas/bank, kredit
 * pendapatan penjualan 4-1000) sebesar nilai kuitansi PERSIS — kontrak penautan
 * v9.protect_business_order_payment (0031).
 *
 * Lapis penjagaan (sama polanya dengan register pengembalian 0098):
 * validasi murni di sini → aksi server → trigger/fungsi DB. Pesan pengecualian
 * DB dipetakan ke kode hasil lewat pesanGalatPosting.
 */

export type KodeHasilPosting =
  | "ok"
  | "invalid"
  | "stale"
  | "linked"
  | "journal-exists"
  | "reviewer"
  | "disputed"
  | "reversed"
  | "blocked";

export interface CatatanPengembalianPosting {
  kind: string;
  amount: number;
  status: string;
}

export interface HasilValidasiPosting {
  kode: KodeHasilPosting;
  galat: string;
}

export interface KonteksPersetujuanPembayaran {
  amount: number;
  approvedAt: string | Date | null;
  financeJournalId: string | null;
  catatan: CatatanPengembalianPosting[];
  sengketaTerbuka: boolean;
  penerimaId: string;
  pengesahId: string;
}

/**
 * Validasi pra-persetujuan pembayaran POS. Nilai kuitansi selalu diposting
 * penuh; pengembalian dana (0098) disesuaikan lewat jurnal tersendiri, dan
 * kuitansi yang telah dibalikkan penuh tidak lagi memiliki nilai untuk
 * dibukukan.
 */
export function validasiPersetujuanPembayaran(
  konteks: KonteksPersetujuanPembayaran,
): HasilValidasiPosting {
  const catat = (kode: KodeHasilPosting, pesan: string): HasilValidasiPosting => ({ kode, galat: pesan });

  if (
    !Number.isFinite(konteks.amount) ||
    konteks.amount <= 0 ||
    Math.round(konteks.amount * 100) !== konteks.amount * 100 ||
    !konteks.penerimaId ||
    !konteks.pengesahId
  ) {
    return catat("invalid", "Data pembayaran belum lengkap untuk disahkan.");
  }
  if (konteks.approvedAt) {
    return catat("stale", "Pembayaran sudah disahkan sebelumnya.");
  }
  if (konteks.financeJournalId) {
    return catat("linked", "Kuitansi sudah ditautkan ke jurnal; jurnal penjualan POS tidak dibuat otomatis.");
  }
  const sudahDibalikkan = konteks.catatan.some(
    (catatan) => catatan.kind === "pembalikan_penerimaan" && catatan.status === "tercatat",
  );
  if (sudahDibalikkan) {
    return catat("reversed", "Kuitansi telah dibalikkan penuh; tidak ada yang perlu diposting.");
  }
  if (konteks.sengketaTerbuka) {
    return catat("disputed", "Kuitansi masih bersengketa terbuka; pengesahan ditunda.");
  }
  if (konteks.pengesahId === konteks.penerimaId) {
    return catat("reviewer", "Pengesahan memerlukan pemeriksa kedua — penerima uang tidak boleh mengesahkan.");
  }
  return catat("ok", "");
}

/**
 * Pemetaan pesan pengecualian basis data (fungsi 0099 + trigger 0017/0018/
 * 0031/0034) ke kode hasil redirect. Pesan harus cocok sebagian (includes)
 * karena PGlite/Postgres dapat menambahkan detail posisi.
 */
export function pesanGalatPosting(pesan: string): Exclude<KodeHasilPosting, "ok"> {
  const teks = String(pesan ?? "");
  if (teks.includes("Payment receipt not found")) return "invalid";
  if (teks.includes("Payment is already approved")) return "stale";
  if (teks.includes("already has a linked journal") || teks.includes("may be linked once")) return "linked";
  if (teks.includes("A sale journal for this receipt already exists")) return "journal-exists";
  if (teks.includes("second reviewer")) return "reviewer";
  if (teks.includes("open dispute")) return "disputed";
  if (teks.includes("fully reversed receipt")) return "reversed";
  return "blocked";
}
