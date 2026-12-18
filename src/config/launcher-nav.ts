/**
 * Navigasi shell dashboard (launcher) — SATU sumber untuk /app/* dan /forum,
 * mengikuti arsitektur informasi global V9.2:
 *   A. Jelajahi · B. Sosial & Komunitas · C. Ruang Pribadi ·
 *   D. Preferensi · E. Aplikasi (sesuai permission).
 * Area Komunitas (hub, Forum, Agenda) mengikuti struktur tab Komunitas pada
 * aplikasi Android — agenda terbuka untuk semua akun, tanpa syarat keanggotaan.
 * Item ber-`permission` hanya tampil bila sesi memiliki izin efektif tersebut
 * (pemeriksaan akses tetap ditegakkan server-side di setiap halaman).
 */
export interface LauncherNavItem {
  label: string;
  href: string;
  badge?: number;
  /** Kunci izin efektif (session.can) — bila diisi, item hanya untuk sesi berizin. */
  permission?: string;
}

export interface LauncherNavGroup {
  label?: string;
  items: LauncherNavItem[];
}

export const LAUNCHER_NAV: LauncherNavGroup[] = [
  {
    label: "Jelajahi",
    items: [
      { label: "Beranda", href: "/app/beranda" },
      { label: "Peta bidang", href: "/app/bidang" },
      { label: "Pencarian", href: "/app/cari" },
      { label: "Produk", href: "/app/produk" },
      { label: "Tanya Srikandi", href: "/app/tanya" },
    ],
  },
  {
    label: "Sosial & Komunitas",
    items: [
      { label: "Komunitas", href: "/app/komunitas" },
      { label: "Forum", href: "/forum" },
      { label: "Agenda", href: "/app/agenda" },
      { label: "Daftar Anggota", href: "/app/daftar-anggota" },
      { label: "Pesan", href: "/app/pesan" },
    ],
  },
  {
    label: "Ruang Pribadi",
    items: [
      { label: "Profil", href: "/app/profil" },
      { label: "Aktivitas", href: "/app/aktivitas" },
      { label: "Riwayat", href: "/app/riwayat" },
      { label: "Penugasan", href: "/app/anggota/tugas", permission: "member:self" },
      { label: "Kontribusi", href: "/app/anggota/kontribusi", permission: "member:self" },
    ],
  },
  {
    label: "Preferensi",
    items: [
      { label: "Pengaturan", href: "/app/pengaturan" },
      { label: "Notifikasi", href: "/app/notifikasi" },
    ],
  },
  {
    label: "Aplikasi",
    items: [
      { label: "Dasbor aplikasi", href: "/app" },
      { label: "Pengurus", href: "/app/pengurus", permission: "organization:read" },
      { label: "Sekretariat", href: "/app/sekretariat", permission: "secretariat:read" },
      { label: "Keuangan", href: "/app/keuangan", permission: "finance:read" },
      { label: "Dokumen", href: "/app/dokumen", permission: "files:read" },
      { label: "Portal Anggota", href: "/app/anggota", permission: "member:self" },
      { label: "POS", href: "/app/pos", permission: "pos:sell" },
      { label: "Studio", href: "/studio" },
    ],
  },
];

/**
 * Saring item navigasi berdasarkan izin efektif sesi — tanpa mengubah sumber
 * LAUNCHER_NAV (grup yang kosong ikut disembunyikan).
 */
export function filterLauncherNav(
  nav: LauncherNavGroup[],
  boleh: (permission: string) => boolean,
): LauncherNavGroup[] {
  return nav
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || boleh(item.permission)),
    }))
    .filter((group) => group.items.length > 0);
}
