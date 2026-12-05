/**
 * Spesifikasi dashboard per audience (MASTER BLUEPRINT V9.1 §9.12 + Matriks
 * Bagian 6). Dashboard = halaman awal sesuai konteks dan tanggung jawab —
 * bukan kumpulan angka dekoratif. Setiap widget WAJIB mempunyai sumber data,
 * definisi, permission, rentang waktu, dan tujuan tindak lanjut (divalidasi
 * oleh scripts/verify-dashboard-contract.mjs).
 *
 * Modul ini murni data (tanpa kueri) agar kontrak widget dapat diuji statis.
 */

export type WidgetKind = "stat" | "list";

export interface WidgetSpec {
  key: string;
  title: string;
  kind: WidgetKind;
  definition: string;
  source: string;
  window: string;
  followUp: string;
  permission: string;
}

export interface QuickAction {
  label: string;
  href: string;
  permission: string;
}

export interface DashboardSpec {
  audience: string;
  audienceLabel: string;
  title: string;
  roles: string[];
  scopeNote: string;
  widgets: WidgetSpec[];
  quickActions: QuickAction[];
}

const AGENDA_WIDGET: WidgetSpec = {
  key: "agenda-terdekat",
  title: "Agenda terdekat",
  kind: "list",
  definition: "Rapat terjadwal dan kegiatan bidang yang akan datang.",
  source: "v9.secretariat_meetings + v9.field_activities",
  window: "30 hari ke depan",
  followUp: "Siapkan bahan atau konfirmasi kehadiran melalui Agenda.",
  permission: "organization:read",
};

const PROGRAM_WIDGET: WidgetSpec = {
  key: "program-berjalan",
  title: "Program berjalan",
  kind: "stat",
  definition: "Program bidang berstatus terencana atau aktif.",
  source: "v9.field_programs",
  window: "periode berjalan",
  followUp: "Tinjau progres dan indikator di Program & Rencana Kerja.",
  permission: "organization:read",
};

const PUBLIC_ACTIVITY_WIDGET: WidgetSpec = {
  key: "kegiatan-publik",
  title: "Kegiatan terbuka",
  kind: "list",
  definition: "Kegiatan bidang yang ditandai terbuka untuk umum.",
  source: "v9.field_activities (open_to_public)",
  window: "30 hari ke depan",
  followUp: "Hubungi panitia melalui Kontak untuk pendaftaran.",
  permission: "portal:read",
};

const PUBLISHED_PRODUCT_WIDGET: WidgetSpec = {
  key: "produk-terbit",
  title: "Produk terbit",
  kind: "stat",
  definition: "Produk katalog berstatus aktif dan dipublikasikan.",
  source: "v9.business_products (publication_status = published)",
  window: "saat ini",
  followUp: "Perbarui katalog di Bidang Usaha.",
  permission: "catalog:read",
};

export const DASHBOARDS: DashboardSpec[] = [
  {
    audience: "pengurus",
    audienceLabel: "Ketua / Pengurus Harian",
    title: "Dashboard Pengurus Harian",
    roles: ["chair", "organization_admin"],
    scopeNote: "Organisasi-wide sesuai jabatan dan kebijakan.",
    widgets: [
      {
        key: "pengajuan-menunggu",
        title: "Pengajuan menunggu keputusan",
        kind: "stat",
        definition:
          "Jumlah pengajuan keuangan, keanggotaan, dan rencana kerja yang belum diputuskan.",
        source: "v9.finance_journals + v9.membership_interests + v9.field_workplans",
        window: "semua yang masih menunggu",
        followUp: "Buka Persetujuan untuk memutuskan (penyetuju ≠ pengaju).",
        permission: "approval:read",
      },
      PROGRAM_WIDGET,
      {
        key: "status-bidang",
        title: "Status bidang",
        kind: "list",
        definition: "Rencana kerja aktif dan tugas terbuka pada tiap bidang.",
        source: "v9.field_workplans + v9.field_tasks per v9.field_applications",
        window: "tahun berjalan",
        followUp: "Buka bidang untuk meminta laporan atau mengalihkan tugas.",
        permission: "organization:read",
      },
      {
        key: "laporan-tertunda",
        title: "Laporan yang perlu diperbaiki",
        kind: "stat",
        definition:
          "Rencana kerja yang masih draf dan notulen rapat yang belum selesai.",
        source: "v9.field_workplans + v9.secretariat_minutes",
        window: "semua yang belum tuntas",
        followUp: "Minta penyelesaian laporan kepada pelaksana bidang.",
        permission: "organization:read",
      },
      {
        key: "ringkasan-keuangan",
        title: "Arus kas bulan berjalan",
        kind: "stat",
        definition: "Nilai transaksi jurnal terposting pada bulan berjalan.",
        source: "v9.finance_journals (status = posted)",
        window: "bulan berjalan",
        followUp: "Buka Keuangan untuk rincian dan rekonsiliasi.",
        permission: "finance:read",
      },
      {
        ...AGENDA_WIDGET,
        permission: "organization:read",
      },
    ],
    quickActions: [
      { label: "Tinjau pengajuan", href: "/app/pengurus/persetujuan", permission: "approval:read" },
      { label: "Program & rencana", href: "/app/pengurus/program", permission: "organization:read" },
      { label: "Catat penugasan", href: "/app/pengurus/penugasan", permission: "organization:tasks:write" },
      { label: "Buka rapat", href: "/app/pengurus/rapat", permission: "organization:read" },
      { label: "Komunitas", href: "/app/anggota/komunitas", permission: "member:self" },
    ],
  },
  {
    audience: "sekretariat",
    audienceLabel: "Sekretariat",
    title: "Dashboard Sekretariat",
    roles: ["secretary"],
    scopeNote: "Dokumen dan data administratif yang menjadi kewenangannya.",
    widgets: [
      {
        key: "dokumen-bulan-ini",
        title: "Dokumen bulan berjalan",
        kind: "stat",
        definition: "Surat/dokumen terdaftar bulan ini beserta status draf/final.",
        source: "v9.secretariat_documents",
        window: "bulan berjalan",
        followUp: "Buat surat baru atau finalisasi draf di Sekretariat.",
        permission: "secretariat:read",
      },
      {
        key: "rapat-mendatang",
        title: "Rapat mendatang",
        kind: "list",
        definition: "Rapat berstatus terjadwal mulai hari ini.",
        source: "v9.secretariat_meetings (status = scheduled)",
        window: "30 hari ke depan",
        followUp: "Siapkan agenda rapat dan undangan.",
        permission: "secretariat:read",
      },
      {
        key: "notulen-tertunda",
        title: "Notulen belum selesai",
        kind: "stat",
        definition: "Rapat selesai yang notulennya belum berstatus final.",
        source: "v9.secretariat_meetings + v9.secretariat_minutes",
        window: "semua rapat selesai",
        followUp: "Input dan finalisasi notulen rapat.",
        permission: "secretariat:read",
      },
      {
        key: "verifikasi-anggota",
        title: "Data anggota perlu diverifikasi",
        kind: "stat",
        definition: "Pendaftaran minat bergabung berstatus diajukan/ditinjau.",
        source: "v9.membership_interests",
        window: "semua yang belum diputuskan",
        followUp: "Verifikasi dan proses pendaftaran di Keanggotaan.",
        permission: "membership:activate",
      },
      {
        key: "dokumen-final",
        title: "Dokumen final tahun berjalan",
        kind: "stat",
        definition: "Dokumen berstatus final (ditandatangani) pada tahun berjalan.",
        source: "v9.secretariat_documents (status = final)",
        window: "tahun berjalan",
        followUp: "Tindak lanjuti dokumen final dan salinannya di Berkas.",
        permission: "secretariat:read",
      },
    ],
    quickActions: [
      { label: "Buka Sekretariat", href: "/app/sekretariat", permission: "secretariat:read" },
      { label: "Kelola agenda", href: "/app/sekretariat/agenda", permission: "secretariat:read" },
      { label: "Verifikasi anggota", href: "/app/pengurus/anggota", permission: "membership:activate" },
      { label: "Buka Berkas", href: "/app/berkas", permission: "files:read" },
      { label: "Komunitas", href: "/app/anggota/komunitas", permission: "member:self" },
    ],
  },
  {
    audience: "keuangan",
    audienceLabel: "Keuangan",
    title: "Dashboard Keuangan",
    roles: ["treasurer"],
    scopeNote: "Lingkup keuangan; persetujuan mengikuti pembagian tugas.",
    widgets: [
      {
        key: "jurnal-draf",
        title: "Transaksi draf",
        kind: "stat",
        definition: "Jurnal berstatus draf yang belum diajukan.",
        source: "v9.finance_journals (status = draft)",
        window: "semua draf terbuka",
        followUp: "Lengkapi lalu ajukan jurnal untuk persetujuan.",
        permission: "finance:journal:write",
      },
      {
        key: "jurnal-menunggu",
        title: "Menunggu persetujuan",
        kind: "stat",
        definition: "Jurnal berstatus diajukan yang menunggu keputusan Ketua.",
        source: "v9.finance_journals (status = submitted)",
        window: "semua yang belum diputuskan",
        followUp: "Lampirkan bukti pendukung bila diminta penyetuju.",
        permission: "finance:read",
      },
      {
        key: "arus-bulan-ini",
        title: "Transaksi terposting bulan berjalan",
        kind: "stat",
        definition: "Nilai debit jurnal terposting pada bulan berjalan.",
        source: "v9.finance_journals (status = posted)",
        window: "bulan berjalan",
        followUp: "Rekonsiliasi dengan kas/bank di Neraca Saldo.",
        permission: "finance:read",
      },
      {
        key: "anggaran-berjalan",
        title: "Anggaran tahun berjalan",
        kind: "stat",
        definition: "Dokumen anggaran berstatus disetujui pada tahun fiskal berjalan.",
        source: "v9.finance_budgets (status = approved)",
        window: "tahun fiskal berjalan",
        followUp: "Bandingkan realisasi di Laporan Keuangan.",
        permission: "finance:read",
      },
      {
        key: "pengajuan-biaya",
        title: "Pengajuan biaya menunggu",
        kind: "stat",
        definition: "Pengajuan biaya/permintaan keuangan yang belum diproses.",
        source: "v9.finance_journals (status = submitted) — modul pengajuan",
        window: "semua yang belum diproses",
        followUp: "Proses pengajuan sesuai pemisahan tugas (maker ≠ approver).",
        permission: "finance:read",
      },
    ],
    quickActions: [
      { label: "Catat transaksi", href: "/app/keuangan/jurnal", permission: "finance:journal:write" },
      { label: "Kas & bank", href: "/app/keuangan/kas-bank", permission: "finance:read" },
      { label: "Anggaran", href: "/app/keuangan/anggaran", permission: "finance:read" },
      { label: "Laporan", href: "/app/keuangan/laporan", permission: "finance:read" },
    ],
  },
  {
    audience: "koordinator",
    audienceLabel: "Koordinator Bidang",
    title: "Dashboard Bidang",
    roles: ["field_coordinator"],
    scopeNote: "Bidang yang dipimpin.",
    widgets: [
      {
        key: "tugas-terbuka",
        title: "Tugas terbuka",
        kind: "stat",
        definition: "Tugas bidang yang belum selesai/dibatalkan.",
        source: "v9.field_tasks",
        window: "semua yang belum tuntas",
        followUp: "Tugaskan pekerjaan atau perbarui tenggat.",
        permission: "field:read",
      },
      {
        key: "tugas-terlambat",
        title: "Tugas terlambat",
        kind: "stat",
        definition: "Tugas terbuka dengan tenggat lewat hari ini.",
        source: "v9.field_tasks (due_date < hari ini)",
        window: "hingga hari ini",
        followUp: "Hubungi pelaksana dan evaluasi beban kerja.",
        permission: "field:read",
      },
      {
        key: "kegiatan-bulan-ini",
        title: "Kegiatan bulan ini",
        kind: "stat",
        definition: "Kegiatan bidang terjadwal/berjalan pada bulan berjalan.",
        source: "v9.field_activities",
        window: "bulan berjalan",
        followUp: "Siapkan pelaksanaan dan laporkan hasilnya.",
        permission: "field:read",
      },
      {
        key: "rencana-kerja",
        title: "Rencana kerja & laporan",
        kind: "list",
        definition: "Rencana kerja bidang beserta status siklusnya.",
        source: "v9.field_workplans",
        window: "periode berjalan",
        followUp: "Ajukan rencana baru atau revisi yang diminta.",
        permission: "field:read",
      },
      {
        key: "tim-aktif",
        title: "Tim aktif",
        kind: "stat",
        definition: "Penugasan tim bidang berstatus aktif.",
        source: "v9.field_team_assignments (status = active)",
        window: "saat ini",
        followUp: "Perbarui pembagian tugas melalui usulan tim (disetujui Ketua).",
        permission: "field:read",
      },
    ],
    quickActions: [
      { label: "Buat rencana kerja", href: "/app/pengurus/program", permission: "approval:submit" },
      { label: "Kelola tugas", href: "/app/pengurus/tugas", permission: "field:read" },
      { label: "Ajukan kegiatan", href: "/app/pengurus/program", permission: "approval:submit" },
      { label: "Kirim laporan", href: "/app/pengurus/laporan", permission: "approval:submit" },
    ],
  },
  {
    audience: "anggota-tim",
    audienceLabel: "Anggota Tim Bidang",
    title: "Dashboard Tim Bidang",
    roles: ["field_staff"],
    scopeNote: "Tim/proyek tempat ia menjadi anggota.",
    widgets: [
      {
        key: "tugas-saya",
        title: "Tugas saya",
        kind: "list",
        definition: "Tugas yang ditugaskan kepada akun saya dan belum tuntas.",
        source: "v9.field_tasks (assigned_to_user_id = akun saya)",
        window: "semua yang belum tuntas",
        followUp: "Perbarui status tugas dan unggah bukti.",
        permission: "field:read",
      },
      {
        key: "tugas-terlambat-saya",
        title: "Tugas saya terlambat",
        kind: "stat",
        definition: "Tugas saya dengan tenggat lewat hari ini.",
        source: "v9.field_tasks (assigned_to_user_id = akun saya)",
        window: "hingga hari ini",
        followUp: "Selesaikan atau minta penyesuaian tenggat ke koordinator.",
        permission: "field:read",
      },
      {
        key: "kegiatan-bulan-ini",
        title: "Kegiatan bulan ini",
        kind: "stat",
        definition: "Kegiatan bidang terjadwal/berjalan pada bulan berjalan.",
        source: "v9.field_activities",
        window: "bulan berjalan",
        followUp: "Catat aktivitas dan bukti pendukung.",
        permission: "field:read",
      },
      {
        ...AGENDA_WIDGET,
        permission: "field:read",
      },
    ],
    quickActions: [
      { label: "Perbarui tugas", href: "/app/pengurus/tugas", permission: "field:read" },
      { label: "Catat aktivitas", href: "/app/pengurus/program", permission: "field:read" },
      { label: "Unggah bukti", href: "/app/berkas", permission: "files:upload" },
      { label: "Agenda saya", href: "/app/agenda-saya", permission: "field:read" },
    ],
  },
  {
    audience: "anggota",
    audienceLabel: "Anggota KWT",
    title: "Portal Anggota",
    roles: ["member"],
    scopeNote: "Record milik sendiri dan informasi yang dibuka untuk anggota.",
    widgets: [
      {
        key: "status-keanggotaan",
        title: "Status keanggotaan",
        kind: "stat",
        definition: "Status keanggotaan aktif saya pada organisasi.",
        source: "v9.memberships (akun saya)",
        window: "saat ini",
        followUp: "Ajukan pembaruan data bila ada perubahan.",
        permission: "member:self",
      },
      {
        key: "agenda-terbuka",
        title: "Agenda terbuka",
        kind: "list",
        definition: "Rapat/kegiatan yang terbuka untuk anggota.",
        source: "v9.secretariat_meetings + v9.field_activities (terbuka)",
        window: "30 hari ke depan",
        followUp: "Daftar atau hadiri sesuai pengumuman.",
        permission: "member:self",
      },
      {
        key: "pelatihan-terbuka",
        title: "Pelatihan dapat diikuti",
        kind: "list",
        definition: "Sesi pelatihan dengan pendaftaran terbuka/terencana.",
        source: "v9.training_sessions",
        window: "30 hari ke depan",
        followUp: "Daftar melalui panitia pelatihan.",
        permission: "member:self",
      },
      {
        ...PUBLIC_ACTIVITY_WIDGET,
        permission: "member:self",
      },
    ],
    quickActions: [
      { label: "Perbarui profil", href: "/app/anggota/profil", permission: "member:self" },
      { label: "Agenda saya", href: "/app/anggota/agenda", permission: "member:self" },
      { label: "Kontribusi saya", href: "/app/anggota/kontribusi", permission: "member:self" },
      { label: "Komunitas", href: "/app/anggota/komunitas", permission: "member:self" },
    ],
  },
  {
    audience: "pemerintah",
    audienceLabel: "Pemerintah / PPL",
    title: "Dashboard Pemerintah / PPL",
    roles: ["government_viewer"],
    scopeNote: "Hanya data yang dibagikan khusus untuk portal ini.",
    widgets: [
      {
        key: "profil-kelompok",
        title: "Profil kelompok",
        kind: "stat",
        definition: "Identitas legal kelompok dan jumlah unit/bidang.",
        source: "v9.organizations + v9.organization_units",
        window: "saat ini",
        followUp: "Hubungi sekretariat untuk klarifikasi data.",
        permission: "portal:read",
      },
      {
        ...PROGRAM_WIDGET,
        key: "program-terbuka",
        definition: "Program bidang berstatus terencana/aktif yang dilaporkan.",
        followUp: "Baca laporan program yang dibagikan.",
        permission: "portal:read",
      },
      {
        ...PUBLIC_ACTIVITY_WIDGET,
        permission: "portal:read",
      },
    ],
    quickActions: [
      { label: "Baca dokumen dibagikan", href: "/app/berkas", permission: "documents:read" },
      { label: "Profil organisasi", href: "/app", permission: "portal:read" },
    ],
  },
  {
    audience: "ngo",
    audienceLabel: "NGO / Funder",
    title: "Dashboard NGO / Funder",
    roles: ["ngo_viewer"],
    scopeNote: "Hanya project/program agreement scope.",
    widgets: [
      {
        ...PROGRAM_WIDGET,
        key: "program-terbuka",
        definition: "Program bidang berstatus terencana/aktif dalam lingkup kerja sama.",
        followUp: "Review deliverable dan minta revisi bila perlu.",
        permission: "portal:read",
      },
      {
        key: "laporan-program",
        title: "Laporan program final",
        kind: "stat",
        definition: "Dokumen/laporan berstatus final pada tahun berjalan.",
        source: "v9.secretariat_documents (status = final)",
        window: "tahun berjalan",
        followUp: "Unduh laporan yang dibagikan kepada Anda.",
        permission: "documents:read",
      },
      {
        ...PUBLIC_ACTIVITY_WIDGET,
        permission: "portal:read",
      },
    ],
    quickActions: [
      { label: "Baca laporan", href: "/app/berkas", permission: "documents:read" },
      { label: "Profil organisasi", href: "/app", permission: "portal:read" },
    ],
  },
  {
    audience: "mitra",
    audienceLabel: "Mitra Usaha",
    title: "Dashboard Mitra Usaha",
    roles: ["partner_viewer"],
    scopeNote: "Hanya transaksi dan katalog yang melibatkan mitra tersebut.",
    widgets: [
      PUBLISHED_PRODUCT_WIDGET,
      {
        key: "pesanan-berjalan",
        title: "Pesanan berjalan",
        kind: "stat",
        definition: "Pesanan berstatus dikonfirmasi/diproses/siap.",
        source: "v9.business_orders",
        window: "semua yang belum selesai",
        followUp: "Konfirmasi pengiriman bersama pengelola usaha.",
        permission: "portal:read",
      },
      {
        key: "pesanan-bulan-ini",
        title: "Pesanan bulan berjalan",
        kind: "stat",
        definition: "Pesanan yang dibuat pada bulan berjalan.",
        source: "v9.business_orders",
        window: "bulan berjalan",
        followUp: "Tinjau rincian transaksi kemitraan.",
        permission: "portal:read",
      },
    ],
    quickActions: [
      { label: "Lihat katalog", href: "/app", permission: "catalog:read" },
      { label: "Buka Berkas", href: "/app/berkas", permission: "documents:read" },
    ],
  },
  {
    audience: "pos",
    audienceLabel: "POS / Kasir",
    title: "Dashboard POS",
    roles: ["cashier"],
    scopeNote: "Lokasi/perangkat/shift dan hak kasir.",
    widgets: [
      {
        key: "produk-aktif",
        title: "Produk aktif",
        kind: "stat",
        definition: "Produk berstatus aktif yang dapat dijual di POS.",
        source: "v9.business_products (status = active)",
        window: "saat ini",
        followUp: "Perbarui produk di Bidang Usaha.",
        permission: "catalog:read",
      },
      {
        key: "pesanan-hari-ini",
        title: "Transaksi hari ini",
        kind: "stat",
        definition: "Pesanan yang dibuat pada hari berjalan.",
        source: "v9.business_orders",
        window: "hari berjalan",
        followUp: "Cetak/kirim struk dan tutup shift.",
        permission: "pos:sell",
      },
      {
        key: "pesanan-terbuka",
        title: "Pesanan belum selesai",
        kind: "stat",
        definition: "Pesanan berstatus draf/dikonfirmasi/diproses/siap.",
        source: "v9.business_orders",
        window: "semua yang belum selesai",
        followUp: "Selesaikan atau batalkan sesuai prosedur.",
        permission: "pos:sell",
      },
    ],
    quickActions: [
      { label: "Transaksi baru", href: "/app/pos", permission: "pos:sell" },
      { label: "Katalog produk", href: "/app", permission: "catalog:read" },
    ],
  },
  {
    audience: "pengelola-sistem",
    audienceLabel: "Pengelola Sistem",
    title: "Dashboard Pengelola Sistem",
    roles: ["platform_admin"],
    scopeNote: "Hanya tampilan publik — tanpa data operasional organisasi.",
    widgets: [
      PUBLISHED_PRODUCT_WIDGET,
      {
        ...PROGRAM_WIDGET,
        key: "program-terbuka",
        permission: "portal:read",
      },
      {
        ...PUBLIC_ACTIVITY_WIDGET,
        permission: "portal:read",
      },
    ],
    quickActions: [
      { label: "Studio Pengelola", href: "/studio", permission: "cms:publish" },
      { label: "Buka Berkas", href: "/app/berkas", permission: "files:manage" },
    ],
  },
];

export function dashboardFor(roleKey: string): DashboardSpec {
  return (
    DASHBOARDS.find((spec) => spec.roles.includes(roleKey)) ??
    DASHBOARDS.find((spec) => spec.audience === "anggota")!
  );
}

export function widgetSpecIndex(): Map<string, WidgetSpec> {
  const index = new Map<string, WidgetSpec>();
  for (const dashboard of DASHBOARDS) {
    for (const widget of dashboard.widgets) {
      if (!index.has(widget.key)) index.set(widget.key, widget);
    }
  }
  return index;
}
