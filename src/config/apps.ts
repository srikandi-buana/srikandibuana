/**
 * APPLICATION REGISTRY — Blueprint §9 portfolio + §14.4 route boundaries.
 * The app launcher, the shell and the Studio all read this registry.
 */

export type AppKey =
  | "launcher"
  | "pengurus"
  | "sekretariat"
  | "keuangan"
  | "organisasi"
  | "pertanian"
  | "pelatihan"
  | "usaha"
  | "anggota"
  | "pos"
  | "berkas"
  | "studio"
  | "portal";

export interface AppDef {
  key: AppKey;
  name: string;
  short: string;
  href: string;
  audience: string;
  description: string;
  icon: string;
  group: "inti" | "bidang" | "pendukung";
  badge?: string;
  requiresRole?: string[];
  /** True when the app route is visible for transparency but not yet available. */
  comingSoon?: boolean;
}

export const APPS: AppDef[] = [
  {
    key: "launcher",
    name: "Beranda Aplikasi",
    short: "Beranda",
    href: "/app",
    audience: "Semua pengguna internal",
    description: "Titik masuk: pilih aplikasi, lihat tugas, agenda, dan keputusan yang menunggu.",
    icon: "home",
    group: "inti",
  },
  {
    key: "pengurus",
    name: "Aplikasi Pengurus Harian",
    short: "Pengurus",
    href: "/app/pengurus",
    audience: "Pengurus harian & pengawas",
    description: "Pandangan lintas bidang, persetujuan, dan keputusan organisasi.",
    icon: "compass",
    group: "inti",
  },
  {
    key: "sekretariat",
    name: "Aplikasi Sekretariat",
    short: "Sekretariat",
    href: "/app/sekretariat",
    audience: "Sekretaris & staf administrasi",
    description: "Surat, notulen, dokumen, agenda, dan arsip organisasi.",
    icon: "archive",
    group: "inti",
  },
  {
    key: "keuangan",
    name: "Aplikasi Keuangan & Akuntansi",
    short: "Keuangan",
    href: "/app/keuangan",
    audience: "Bendahara & pemeriksa",
    description: "Pencatatan keuangan lengkap: kas, bank, buku besar, dan laporan.",
    icon: "wallet",
    group: "inti",
    badge: "Bawaan",
  },
  {
    key: "organisasi",
    name: "Aplikasi Organisasi & Keanggotaan",
    short: "Organisasi",
    href: "/app/bidang/organisasi",
    audience: "Bidang Organisasi & Keanggotaan",
    description: "Partisipasi, kaderisasi, pemetaan minat, dan kebutuhan anggota.",
    icon: "users",
    group: "bidang",
    badge: "Bidang",
  },
  {
    key: "pertanian",
    name: "Aplikasi Pertanian & Produksi",
    short: "Pertanian",
    href: "/app/bidang/pertanian",
    audience: "Bidang Pertanian & Produksi",
    description: "Lahan, komoditas, budidaya, panen, dan catatan lapangan.",
    icon: "sprout",
    group: "bidang",
    badge: "Bidang",
  },
  {
    key: "pelatihan",
    name: "Aplikasi Pemberdayaan & Pelatihan",
    short: "Pelatihan",
    href: "/app/bidang/pelatihan",
    audience: "Bidang Pemberdayaan & Pelatihan",
    description: "Rencana pelatihan, peserta, kehadiran, asesmen, evaluasi.",
    icon: "graduation",
    group: "bidang",
    badge: "Bidang",
  },
  {
    key: "usaha",
    name: "Aplikasi Usaha & Kemitraan",
    short: "Usaha",
    href: "/app/bidang/usaha",
    audience: "Bidang Usaha & Kemitraan",
    description: "Produk, persediaan, pesanan, mitra, dan kerja sama usaha.",
    icon: "store",
    group: "bidang",
    badge: "Bidang",
  },
  {
    key: "anggota",
    name: "Portal Anggota",
    short: "Portal Anggota",
    href: "/app/anggota",
    audience: "Seluruh anggota",
    description: "Keanggotaan, agenda, tugas, kontribusi, dan komunitas.",
    icon: "home",
    group: "pendukung",
  },
  {
    key: "pos",
    name: "Aplikasi Penjualan (POS)",
    short: "POS",
    href: "/app/pos",
    audience: "Kasir & petugas lapangan",
    description: "Kasir touch-first yang terhubung ke Usaha dan Keuangan.",
    icon: "scan",
    group: "pendukung",
  },
  {
    key: "berkas",
    name: "Pusat Berkas",
    short: "Berkas",
    href: "/app/berkas",
    audience: "Pengguna dengan izin berkas",
    description: "Simpan, temukan, unduh, cetak, dan bagikan dokumen dengan aman.",
    icon: "archive",
    group: "pendukung",
  },
  {
    key: "studio",
    name: "Studio Pengelola",
    short: "Studio",
    href: "/studio",
    audience: "Pengelola platform",
    description: "Website, aplikasi, formulir, dashboard, alur, dan rilis.",
    icon: "sliders",
    group: "pendukung",
  },
  {
    key: "portal",
    name: "Portal Eksternal",
    short: "Portal Eksternal",
    href: "/portal",
    audience: "Pemerintah, NGO, mitra",
    description: "Ruang kerja sama dengan mitra luar berbasis grant dataset dengan masa berlaku.",
    icon: "globe",
    group: "pendukung",
  },
];

export const APP_BY_KEY = Object.fromEntries(APPS.map((a) => [a.key, a])) as Record<AppKey, AppDef>;

/** Sidebar standard for bidang apps — Blueprint §8.4 "Standar navigasi aplikasi bidang" */
export const FIELD_NAV_GROUPS = [
  { key: "ringkasan", label: "Ringkasan" },
  { key: "perencanaan", label: "Perencanaan" },
  { key: "program", label: "Program & Kegiatan" },
  { key: "tugas", label: "Tugas & Tim" },
  { key: "data", label: "Data Operasional" },
  { key: "formulir", label: "Formulir" },
  { key: "dokumen", label: "Dokumen" },
  { key: "anggaran", label: "Anggaran" },
  { key: "laporan", label: "Laporan" },
  { key: "pengaturan", label: "Pengaturan" },
] as const;

export const CORE_NAV: Record<"pengurus" | "sekretariat" | "keuangan" | "anggota", { label: string; href: string; icon?: string }[]> = {
  // Menu mengikuti Blueprint §9.2 (12 menu) — urutan sama dengan dokumen.
  pengurus: [
    { label: "Dashboard Pengurus", href: "/app/pengurus" },
    { label: "Struktur & Kepengurusan", href: "/app/pengurus/struktur" },
    { label: "Penugasan Peran (SK)", href: "/app/pengurus/penugasan" },
    { label: "Anggota & Keanggotaan", href: "/app/pengurus/anggota" },
    { label: "Bidang & Tim", href: "/app/pengurus/bidang" },
    { label: "Program & Rencana Kerja", href: "/app/pengurus/program" },
    { label: "Persetujuan", href: "/app/pengurus/persetujuan" },
    { label: "Agenda & Rapat", href: "/app/pengurus/rapat" },
    { label: "Dokumen Keputusan", href: "/app/pengurus/dokumen" },
    { label: "Tugas Pengurus", href: "/app/pengurus/tugas" },
    { label: "Laporan Organisasi", href: "/app/pengurus/laporan" },
    { label: "Kinerja & Indikator", href: "/app/pengurus/indikator" },
    { label: "Analitik Cerdas", href: "/app/pengurus/analitik" },
    { label: "Penyusun Laporan (AI)", href: "/app/pengurus/laporan-ai" },
    { label: "Pengaturan Organisasi", href: "/app/pengurus/pengaturan" },
  ],
  // Menu mengikuti Blueprint §9.3 (14 menu).
  sekretariat: [
    { label: "Dashboard Sekretariat", href: "/app/sekretariat" },
    { label: "Buku Induk Anggota", href: "/app/sekretariat/keanggotaan" },
    { label: "Pendaftaran & Verifikasi", href: "/app/sekretariat/verifikasi" },
    { label: "Papan Rekrutmen", href: "/app/sekretariat/rekrutmen" },
    { label: "Struktur & SK", href: "/app/sekretariat/sk" },
    { label: "Surat Masuk & Keluar", href: "/app/sekretariat/surat" },
    { label: "Agenda Surat & Ekspedisi", href: "/app/sekretariat/ekspedisi" },
    { label: "Rapat & Undangan", href: "/app/sekretariat/rapat" },
    { label: "Daftar Hadir", href: "/app/sekretariat/presensi" },
    { label: "Notulen", href: "/app/sekretariat/notulen" },
    { label: "Agenda Kegiatan", href: "/app/sekretariat/agenda" },
    { label: "Arsip Dokumen", href: "/app/sekretariat/dokumen" },
    { label: "Arsip Terpusat", href: "/app/sekretariat/arsip" },
    { label: "Impor Dokumen", href: "/app/sekretariat/impor" },
    { label: "OCR Dokumen (KTP/Akta)", href: "/app/sekretariat/ocr" },
    { label: "Template Surat & Dokumen", href: "/app/sekretariat/template" },
    { label: "Laporan Sekretariat", href: "/app/sekretariat/laporan" },
  ],
  keuangan: [
    { label: "Ringkasan Keuangan", href: "/app/keuangan" },
    { label: "Kas & Bank", href: "/app/keuangan/kas-bank" },
    { label: "Penerimaan", href: "/app/keuangan/penerimaan" },
    { label: "Pembayaran", href: "/app/keuangan/pembayaran" },
    { label: "Buku Besar", href: "/app/keuangan/buku-besar" },
    { label: "Neraca Saldo", href: "/app/keuangan/neraca-saldo" },
    { label: "Anggaran", href: "/app/keuangan/anggaran" },
    { label: "Laporan", href: "/app/keuangan/laporan" },
    { label: "Bagan Akun (COA)", href: "/app/keuangan/bagan-akun" },
    { label: "Iuran & Kontribusi", href: "/app/keuangan/iuran" },
    { label: "Piutang & Utang", href: "/app/keuangan/piutang-utang" },
    { label: "Biaya Kantor", href: "/app/keuangan/biaya-kantor" },
  ],
  anggota: [
    { label: "Beranda Anggota", href: "/app/anggota" },
    { label: "Profil Saya", href: "/app/profil" },
    { label: "Aktivitas", href: "/app/aktivitas" },
    { label: "Riwayat", href: "/app/riwayat" },
    { label: "Agenda", href: "/app/agenda" },
    { label: "Prakiraan Cuaca", href: "/app/cuaca" },
    { label: "Tanya Srikandi", href: "/app/tanya" },
    { label: "Penugasan", href: "/app/anggota/tugas" },
    { label: "Kontribusi", href: "/app/anggota/kontribusi" },
  ],
};
