/**
 * Navigasi shell dashboard (launcher) — satu sumber untuk /app/* dan /forum
 * (ruang percakapan kini berada di lingkungan dashboard, layaknya Komunitas).
 */
export const LAUNCHER_NAV: { label?: string; items: { label: string; href: string; badge?: number }[] }[] = [
  {
    label: "Jelajahi",
    items: [
      { label: "Beranda", href: "/app/beranda" },
      { label: "Daftar Anggota", href: "/app/daftar-anggota" },
      { label: "Komunitas", href: "/app/komunitas" },
      { label: "Forum", href: "/forum" },
      { label: "Produk", href: "/app/produk" },
      { label: "Pencarian", href: "/app/cari" },
    ],
  },
  {
    label: "Sosial",
    items: [{ label: "Notifikasi", href: "/app/notifikasi" }],
  },
  {
    label: "Ruang Pribadi",
    items: [
      { label: "Profil", href: "/app/profil" },
      { label: "Aktivitas", href: "/app/aktivitas" },
      { label: "Riwayat", href: "/app/riwayat" },
      { label: "Agenda & Kehadiran", href: "/app/anggota/agenda" },
      { label: "Penugasan", href: "/app/anggota/tugas" },
      { label: "Kontribusi", href: "/app/anggota/kontribusi" },
    ],
  },
  {
    label: "Preferensi",
    items: [{ label: "Pengaturan", href: "/app/pengaturan" }],
  },
  {
    label: "Aplikasi",
    items: [
      { label: "Dasbor aplikasi", href: "/app" },
      { label: "Peta bidang", href: "/app/bidang" },
      { label: "Pengurus", href: "/app/pengurus" },
      { label: "Sekretariat", href: "/app/sekretariat" },
      { label: "Keuangan", href: "/app/keuangan" },
      { label: "Dokumen", href: "/app/dokumen" },
      { label: "Portal Anggota", href: "/app/anggota" },
      { label: "POS", href: "/app/pos" },
      { label: "Studio", href: "/studio" },
    ],
  },
];
