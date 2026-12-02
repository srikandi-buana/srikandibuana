import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Blocks, Building2, Database, GitBranch, Palette, Workflow } from "lucide-react";
import { Badge, Card, CardHeader, Notice, ComingSoonBadge } from "@/components/ui";
import { AppBanner } from "@/components/dash-kit";
import { APP_IDENTITY } from "@/config/app-identity";
import { requireRoles } from "@/lib/session";

export const metadata: Metadata = { title: "Studio Pengelola" };

const BUILDERS = [
  { name: "Surel & Notifikasi", href: "/studio/email", description: "Kebijakan pengiriman, waktu pengingat WIB, identitas templat, surel uji, dan pemantauan antrean dengan percobaan ulang teraudit.", status: "Kontrol surel", comingSoon: "", icon: <Blocks size={16} /> },
  {
    name: "Studio Situs Web",
    href: "/studio/website",
    description: "Editor identitas, sorotan, spanduk, fitur publik, navigasi, kaki halaman, kebijakan, CMS halaman & revisi konten sudah tersedia.",
    status: "CMS aktif",
    comingSoon: "",
    icon: <Blocks size={16} />,
  },
  {
    name: "Studio Aplikasi",
    href: "/studio/aplikasi",
    description: "Aktif/nonaktif aplikasi bidang dengan konfirmasi, alasan, dan audit tersimpan. Pengelolaan templat, penyalinan, dan menu aplikasi belum tersedia.",
    status: "Registri aktif",
    comingSoon: "Templat & penyalinan",
    icon: <Building2 size={16} />,
  },
  {
    name: "Penyusun Data & Formulir",
    href: "/studio/data",
    description: "Modul domain operasional tersedia. Pembuatan formulir generik dan versi skema masih disiapkan.",
    status: "Modul domain aktif",
    comingSoon: "Penyusun Formulir",
    icon: <Database size={16} />,
  },
  {
    name: "Dasbor Studio",
    href: "/studio/dashboard",
    description: "Urutan kartu dan kolom Beranda dapat disimpan untuk organisasi. Kartu bebas dan tata letak per peran/dasbor domain masih belum tersedia.",
    status: "Dasbor aktif",
    comingSoon: "Tata Letak Kartu",
    icon: <Blocks size={16} />,
  },
  {
    name: "Alur kerja Studio",
    href: "/studio/workflow",
    description: "Pemantauan antrean domain aktif. Definisi tahapan, approver, SLA, dan delegasi generik belum tersedia.",
    status: "Antrean aktif",
    comingSoon: "Editor Alur Kerja",
    icon: <Workflow size={16} />,
  },
  {
    name: "Studio Organisasi",
    href: "/studio/organisasi",
    description: "Registry unit, anggota aktif, dan penugasan dapat dibaca. Editor perubahan struktur dan masa jabatan masih disiapkan.",
    status: "Registri aktif",
    comingSoon: "Editor tata kelola",
    icon: <Building2 size={16} />,
  },
  {
    name: "Design & Theme",
    href: "/studio/tema",
    description: "Preset, palet, radius, dan kepadatan tabel/kontrol per aplikasi disimpan untuk organisasi dengan audit perubahan.",
    status: "Pengelola Tema aktif",
    icon: <Palette size={16} />,
  },
  {
    name: "Pengelola Modul",
    href: "/studio/modul",
    description: "Status aplikasi dan unit bidang dibaca dari registry. Sakelar modul turunan belum memiliki penyimpanan.",
    status: "Registri aktif",
    comingSoon: "Sakelar submodul",
    icon: <Blocks size={16} />,
  },
  {
    name: "Pengelola Rilis",
    href: "/studio/rilis",
    description: "Gerbang rilis dan sumber CI/CD aktif. Persetujuan konfigurasi dan metadata pengembalian versi belum disimpan di Studio.",
    status: "CI/CD aktif",
    comingSoon: "Persetujuan & pengembalian versi",
    icon: <GitBranch size={16} />,
  },
];

export default async function StudioHome() {
  await requireRoles(["platform_admin", "organization_admin"]);
  return (
    <div className="pb-10">
      <AppBanner
        {...APP_IDENTITY.studio}
        title="Studio Pengelola"
        lead="Pusat kendali penyusun organisasi. Status baca-saja, registri aktif, dan fitur yang belum memiliki penyimpanan dijelaskan secara terbuka."
        facts={[`${BUILDERS.length} area pengelolaan`, "Akses administrator"]}
        actions={[
          { href: "/studio/website", label: "Studio Situs Web", primary: true },
          { href: "/", label: "Lihat situs web publik" },
        ]}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {BUILDERS.map((builder) => (
          <Link key={builder.href} href={builder.href} className="group rounded-[14px] border border-line bg-white p-4 transition hover:border-primary-300 hover:shadow-[var(--sb-shadow)]">
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-paper text-ink2">{builder.icon}</span>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <Badge tone={builder.status.toLowerCase().includes("aktif") || builder.status.includes("live") ? "success" : "neutral"}>{builder.status}</Badge>
                {builder.comingSoon ? <ComingSoonBadge label={builder.comingSoon} /> : null}
              </div>
            </div>
            <h2 className="mt-3 text-[12.5px] font-semibold text-ink group-hover:text-primary-800">{builder.name}</h2>
            <p className="mt-1 min-h-[48px] text-[10.5px] leading-relaxed text-muted">{builder.description}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary-700">Buka area <ArrowRight size={12} /></span>
          </Link>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Prinsip pengelolaan" subtitle="Studio mengatur konfigurasi yang didukung, bukan menggantikan proses organisasi" />
          <div className="space-y-2 px-4 py-3 text-[11.5px] leading-relaxed text-muted">
            <p>Perubahan identitas, struktur, mandat, dan penugasan mengikuti keputusan organisasi dan alur persetujuan yang sah.</p>
            <p>Perubahan kode, skema database, dan perilaku inti melalui review developer, CI, backup, dan rilis terkontrol.</p>
            <p>Penyusun tidak boleh mengubah buku besar, stok, izin, atau data anggota hanya melalui keadaan peramban.</p>
          </div>
        </Card>
        <Notice tone="warning" title="Batas editor konfigurasi">
          Label Segera Hadir menandai komponen yang belum mempunyai penyimpanan dan alur kerja lengkap. Registri operasional, Studio Situs Web, Pengelola Tema, serta pemantauan antrean yang sudah aktif tetap dapat digunakan sesuai hak akses.
        </Notice>
      </div>
    </div>
  );
}
