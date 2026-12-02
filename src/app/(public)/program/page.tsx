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

export default async function ProgramPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.programs) notFound();
  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Program organisasi"
        title="Program dan capaian kami"
        description="Program yang tampil di sini adalah yang siap kami bagikan kepada Anda. Anggaran, target, dan catatan internal tetap kami jaga kerahasiaannya."
      />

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
