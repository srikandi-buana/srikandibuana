import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { ArrowRight, ClipboardList } from "lucide-react";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Program",
  description: "Program Srikandi Buana yang kami jalankan untuk kemajuan bersama.",
};

/** Nama bidang kerja untuk saringan tautan menu (program?bidang=…). */
const BIDANG_PROGRAM: Record<string, string> = {
  organisasi: "Organisasi & Keanggotaan",
  pertanian: "Pertanian & Produksi",
  pelatihan: "Pemberdayaan & Pelatihan",
  usaha: "Usaha & Kemitraan",
};

export default async function ProgramPage({
  searchParams,
}: {
  searchParams: Promise<{ bidang?: string }>;
}) {
  const { bidang } = await searchParams;
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.programs) notFound();
  const bidangName = bidang ? BIDANG_PROGRAM[bidang] : undefined;
  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Program organisasi"
        title={bidangName ? `Program ${bidangName}` : "Program dan capaian kami"}
        description="Program yang tampil di sini adalah yang siap kami bagikan kepada Anda. Anggaran, target, dan catatan internal tetap kami jaga kerahasiaannya."
      />

      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/program" className={`sb-chip${!bidangName ? " !border-primary-600 !bg-primary-50 !text-primary-800" : ""}`}>Semua</Link>
        {Object.entries(BIDANG_PROGRAM).map(([slug, name]) => (
          <Link key={slug} href={`/program?bidang=${slug}`} className={`sb-chip${bidang === slug ? " !border-primary-600 !bg-primary-50 !text-primary-800" : ""}`}>{name}</Link>
        ))}
      </div>

      <Card className="mt-6 px-5 py-10">
        <EmptyState
          icon={<ClipboardList size={24} />}
          title="Belum ada program yang tampil saat ini"
          body="Program sedang kami siapkan untuk dibagikan. Nantikan kabar selanjutnya dari kami."
        />
      </Card>

      <div className="mt-4">
        <Notice tone="info" title="Transparansi program">
          Laporan program akan kami terbitkan setelah datanya lengkap dan siap dibagikan kepada Anda.
        </Notice>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/dokumen" className="sb-btn sb-btn-outline">Dokumen publik <ArrowRight size={13} /></Link>
        <Link href="/kontak?tujuan=informasi" className="sb-btn sb-btn-primary">Ajukan permintaan informasi <ArrowRight size={13} /></Link>
      </div>
    </div>
  );
}
