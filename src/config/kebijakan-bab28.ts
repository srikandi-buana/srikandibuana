/**
 * kebijakan-bab28.ts — Keputusan kebijakan Bab 28 (§28) yang DITETAPKAN.
 *
 * Ditetapkan 30 November 2026 lewat keputusan organisasi (contoh siap pakai pada
 * lembar kesepakatan diadopsi apa adanya). Nilai final tercatat di
 * `docs/KEPUTUSAN-KEBIJAKAN-BAB-28.md` — modul terkait (iuran, pajak, laporan,
 * HPP/Gelombang M) membaca nilai dari berkas ini. JANGAN mengubahnya tanpa
 * keputusan organisasi baru yang dicatat di dokumen tersebut.
 */

export const KEBIJAKAN_BAB28_DITETAPKAN_PADA = "2026-11-30";

/** 1. Kebijakan pajak — bukan PKP, tidak memungut PPN. */
export const KEBIJAKAN_PAJAK = {
  status: "non-pkp",
  memungutPpn: false,
  /** PPh Final UMKM (PP 55/2022) — bila badan usaha terdaftar; dibayar dari kas organisasi. */
  tarifPphFinalPersen: 0.5,
  label: "Bukan PKP — tidak memungut PPN",
  ringkasan:
    "Bukan PKP: harga produk tanpa PPN. Bila badan usaha terdaftar, PPh Final UMKM 0,5% dari omzet bruto dibayar dari kas organisasi dan dicatat sebagai beban — tidak dipotong dari penjualan harian.",
} as const;

/** 2. Besaran iuran anggota. */
export const KEBIJAKAN_IURAN = {
  nominal: 25000,
  per: "bulan",
  jatuhTempoTanggal: 10,
  dendaOtomatis: false,
  label: "Rp 25.000 / anggota / bulan",
  ringkasan:
    "Iuran wajib Rp 25.000 / anggota / bulan, dibayar paling lambat tanggal 10. Iuran kegiatan/program terpisah sesuai kesepakatan rapat. Tunggakan dicatat sebagai piutang anggota — tanpa denda otomatis.",
} as const;

/** 3. Pengesahan laporan keuangan formal. */
export const KEBIJAKAN_PENGESAHAN = {
  penandatanganLpjBulanan: ["Ketua", "Bendahara"],
  penandatanganLaporanTahunan: ["Ketua", "Bendahara", "Pembina"],
  label:
    "LPJ bulanan: Ketua + Bendahara; laporan tahunan (RAT): Ketua + Bendahara + Pembina",
  ringkasan:
    "LPJ bulanan disahkan dua tanda tangan (Ketua + Bendahara); laporan tahunan/RAT tiga tanda tangan (Ketua + Bendahara + Pembina). Laporan untuk donor diterbitkan terpisah mengikuti format donor. Buku periode tidak dapat ditutup sebelum LPJ dengan rentang tanggal yang sama disahkan.",
} as const;

/** 4. Kebijakan HPP (harga pokok penjualan). */
export const KEBIJAKAN_HPP = {
  metode: "rata-rata-bergerak",
  label: "Rata-rata bergerak (moving average)",
  ringkasan:
    "Harga pokok per unit dihitung ulang setiap pembelian masuk: (nilai persediaan sebelum + nilai pembelian) ÷ (jumlah unit sebelum + jumlah unit masuk). Penjualan memakai harga rata-rata terakhir; perubahan harga pembelian tidak mengubah harga pokok penjualan yang sudah terjadi.",
} as const;
