/**
 * DATA CONTOH (dummy) untuk pratinjau landing page Forum Srikandi Buana —
 * diambil dari referensi desain yang diberikan pemilik proyek (2026-12-06).
 *
 * PENTING — BUKAN DATA NYATA ORGANISASI:
 * angka statistik, jumlah diskusi/anggota, nama penulis, dan judul diskusi di
 * bawah hanyalah ilustrasi tampilan (mockup). Kelak semuanya diganti data
 * komunitas sejati ketika basis data komunitas berjalan (lihat
 * docs/ARSITEKTUR-KOMUNITAS.md).
 */

export interface ForumKategoriContoh {
  nama: string;
  slug: string;
  gambar: string;
  ikon: string;
  jumlahDiskusi: string;
  jumlahAnggota: string;
}

export interface ForumDiskusiContoh {
  judul: string;
  penulis: string;
  inisialPenulis: string;
  kategori: string;
  waktu: string;
  balasan: number;
  dilihat: number;
  aktivitasTerakhir: string;
  penulisTerakhir: string;
  inisialTerakhir: string;
}

export const FORUM_KATEGORI_CONTOH: ForumKategoriContoh[] = [
  { nama: "Budidaya Tanaman", slug: "budidaya-tanaman", gambar: "/forum/kategori-budidaya.jpg", ikon: "sprout", jumlahDiskusi: "1.248 diskusi", jumlahAnggota: "8.421 anggota" },
  { nama: "Pupuk & Nutrisi", slug: "pupuk-nutrisi", gambar: "/forum/kategori-pupuk.jpg", ikon: "layers", jumlahDiskusi: "892 diskusi", jumlahAnggota: "5.117 anggota" },
  { nama: "Hama & Penyakit", slug: "hama-penyakit", gambar: "/forum/kategori-hama.jpg", ikon: "shield", jumlahDiskusi: "736 diskusi", jumlahAnggota: "4.208 anggota" },
  { nama: "Pascapanen & Pemasaran", slug: "pascapanen-pemasaran", gambar: "/forum/kategori-pascapanen.jpg", ikon: "store", jumlahDiskusi: "608 diskusi", jumlahAnggota: "3.670 anggota" },
  { nama: "Pelatihan & Kegiatan", slug: "pelatihan-kegiatan", gambar: "/forum/kategori-pelatihan.jpg", ikon: "graduation", jumlahDiskusi: "524 diskusi", jumlahAnggota: "3.291 anggota" },
];

export const FORUM_DISKUSI_CONTOH: ForumDiskusiContoh[] = [
  {
    judul: "Cara membuat pupuk organik cair dari limbah dapur?",
    penulis: "Siti Rahma", inisialPenulis: "SR", kategori: "Budidaya Tanaman", waktu: "2 jam lalu",
    balasan: 18, dilihat: 256, aktivitasTerakhir: "10 menit lalu", penulisTerakhir: "Dewi Lestari", inisialTerakhir: "DL",
  },
  {
    judul: "Pengalaman mengatasi hama ulat pada cabai",
    penulis: "Ani Nurfadilah", inisialPenulis: "AN", kategori: "Hama & Penyakit", waktu: "4 jam lalu",
    balasan: 24, dilihat: 412, aktivitasTerakhir: "28 menit lalu", penulisTerakhir: "Rina Oktaviani", inisialTerakhir: "RO",
  },
  {
    judul: "Strategi pemasaran hasil panen di desa",
    penulis: "Yuliana", inisialPenulis: "YU", kategori: "Pascapanen & Pemasaran", waktu: "6 jam lalu",
    balasan: 11, dilihat: 198, aktivitasTerakhir: "1 jam lalu", penulisTerakhir: "Maya Fitri", inisialTerakhir: "MF",
  },
  {
    judul: "Info jadwal pelatihan pertanian organik bulan ini?",
    penulis: "Lestari Wulandari", inisialPenulis: "LW", kategori: "Pelatihan & Kegiatan", waktu: "8 jam lalu",
    balasan: 9, dilihat: 173, aktivitasTerakhir: "1 jam lalu", penulisTerakhir: "Admin Srikandi", inisialTerakhir: "AS",
  },
];

export type ForumTabKey = "terbaru" | "terpopuler" | "belum";

/** Urutan daftar diskusi per tab (server-side, mengikuti komponen Tabs situs). */
export function urutkanDiskusi(items: ForumDiskusiContoh[], tab: ForumTabKey): ForumDiskusiContoh[] {
  const salinan = [...items];
  if (tab === "terpopuler") return salinan.sort((a, b) => b.dilihat - a.dilihat);
  if (tab === "belum") return salinan.sort((a, b) => a.balasan - b.balasan);
  return salinan;
}

export const FORUM_STATISTIK_CONTOH = [
  { nilai: "4.008", label: "Total Diskusi", ikon: "message" },
  { nilai: "18.707", label: "Total Balasan", ikon: "reply" },
  { nilai: "12.431", label: "Anggota Aktif", ikon: "users" },
  { nilai: "5", label: "Topik Kategori", ikon: "chart" },
];
