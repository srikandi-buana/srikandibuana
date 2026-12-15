import Link from "next/link";
import {getLauncherLayout} from "@/lib/launcher-layout";
import {getDashboardLayouts} from "@/lib/dashboard-layouts";
import {dashboardLayoutDomains,DASHBOARD_ROLE_OPTIONS} from "@/lib/dashboard-layout-schema";
import {LauncherLayoutEditor} from "@/components/studio/launcher-layout-editor";
import {DashboardLayoutEditor} from "@/components/studio/dashboard-layout-editor";
import type { Metadata } from "next";
import { ArrowRight, ChartNoAxesCombined, LayoutDashboard } from "lucide-react";
import { Badge, Card, CardHeader, Notice } from "@/components/ui";
import { AppBanner } from "@/components/dash-kit";
import { APP_IDENTITY } from "@/config/app-identity";

import { requireRoles } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard Builder" };

const dashboards = [
  { name: "Dashboard Pengurus", audience: "Pengurus harian", href: "/app/pengurus", description: "Ringkasan organisasi, program, keuangan sesuai izin, tugas dan audit." },
  { name: "Dashboard Sekretariat", audience: "Sekretaris dan staf", href: "/app/sekretariat", description: "Surat, dokumen, notulen dan agenda organisasi." },
  { name: "Dashboard Keuangan", audience: "Bendahara dan pemeriksa", href: "/app/keuangan", description: "Jurnal, buku besar, kas/bank dan laporan dari data terposting." },
  { name: "Portal Anggota", audience: "Anggota", href: "/app/anggota", description: "Profil, agenda, tugas dan informasi anggota." },
  { name: "Dashboard Pertanian", audience: "Bidang Pertanian", href: "/app/bidang/pertanian", description: "Lahan, kegiatan, produksi dan catatan lapangan." },
  { name: "Dashboard Pelatihan", audience: "Bidang Pelatihan", href: "/app/bidang/pelatihan", description: "Sesi, pendaftaran, pelaksanaan dan evaluasi pelatihan." },
  { name: "Dashboard Usaha", audience: "Bidang Usaha", href: "/app/bidang/usaha", description: "Produk, persediaan, pesanan dan kemitraan." },
];

export default async function DashboardStudio() {
  const identity = await requireRoles(["platform_admin", "organization_admin"]);
  const [layout, dashboardsLayout] = await Promise.all([
    getLauncherLayout(identity.organizationId),
    getDashboardLayouts(identity.organizationId),
  ]);
  const storedLayouts: Record<string, { revision: number; columns: 1 | 2; order: string[]; customWidgets: { id: string; label: string; description: string; href: string }[] }> = {};
  for (const [key, settings] of dashboardsLayout.rows) {
    storedLayouts[key] = { revision: settings.revision, columns: settings.columns, order: settings.order, customWidgets: settings.customWidgets };
  }
  return (
    <div className="pb-10">
      <AppBanner
        {...APP_IDENTITY.studio}
        eyebrow="Studio Pengelola · Dashboard Builder"
        title="Dashboard organisasi"
        lead="Susun tata letak Beranda Aplikasi per dashboard domain dan per peran, lengkap dengan widget bebas (kartu tautan). Tata letak hanya mengatur tampilan; kueri data dan kewenangan tiap widget tetap diperiksa di server."
        facts={[
          `${dashboards.length} dashboard operasional terdaftar`,
          `${dashboardsLayout.rows.size} tata letak tersimpan`,
          "Widget bebas & penimpaan per peran aktif",
        ]}
        actions={[
          { href: "/app", label: "Buka Beranda Aplikasi", primary: true },
        ]}
      />

      <DashboardLayoutEditor
        domains={dashboardLayoutDomains()}
        roles={DASHBOARD_ROLE_OPTIONS}
        layouts={storedLayouts}
        legacy={{ columns: layout.settings.columns, order: [...layout.settings.order] }}
        available={dashboardsLayout.available && layout.available}
      />

      <div className="mt-5 rounded-xl border border-line bg-white p-4 sm:p-5">
        <h2 className="font-semibold">Susunan dasar Beranda organisasi</h2>
        <p className="mt-2 text-sm text-muted">
          Lapis bawaan berikut dipakai bila sebuah pasangan dashboard domain dan peran belum memiliki tata letak tersimpan di atas. Perubahan di sini berlaku sebagai warisan, bukan penimpaan.
        </p>
      </div>
      <LauncherLayoutEditor key={layout.settings.revision} settings={layout.settings} available={layout.available} />

      <Card>
        <CardHeader
          title="Dashboard yang tersedia"
          subtitle="Tautan ke halaman aktif, bukan daftar widget contoh"
          action={<div className="flex items-center gap-2"><Badge tone="success">Tata letak aktif</Badge><ChartNoAxesCombined size={16} className="text-muted2" /></div>}
        />
        <div className="divide-y divide-line">
          {dashboards.map((dashboard) => (
            <Link key={dashboard.href} href={dashboard.href} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper">
              <span className="min-w-0">
                <span className="block text-[12px] font-semibold text-ink">{dashboard.name}</span>
                <span className="mt-0.5 block text-[10.5px] text-muted">{dashboard.audience} · {dashboard.description}</span>
              </span>
              <ArrowRight size={13} className="shrink-0 text-muted2" />
            </Link>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Notice tone="info" title={<span className="inline-flex flex-wrap items-center gap-2"><Badge tone="accent">Widget bebas</Badge> Kartu tautan kustom per tata letak</span>}>
          Widget bebas adalah kartu tautan yang Anda susun sendiri (label, deskripsi, tujuan /app atau https), tersimpan per pasangan dashboard domain dan peran beserta urutan, visibilitas, dan jumlah kolom. Kandungan penuh halaman kerja tiap dashboard domain tetap mengikuti kode modulnya masing-masing; kanvas widget Beranda yang disusun di sini.
        </Notice>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
            <LayoutDashboard size={15} className="text-muted2" />
            Prinsip keamanan dashboard
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            Widget keuangan dan data pribadi tidak boleh dibagikan hanya karena sebuah kartu ditambahkan ke layout. Setiap query tetap wajib memeriksa permission dan lingkup organisasi.
          </p>
        </Card>
      </div>
    </div>
  );
}
