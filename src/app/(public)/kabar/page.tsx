import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { Newspaper } from "lucide-react";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Kabar & Artikel",
  description: "Kabar, cerita, dan pengumuman resmi dari Srikandi Buana untuk Anda.",
};

export default async function KabarPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.news) notFound();
  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Informasi"
        title="Kabar & artikel"
        description="Kabar, cerita, dan pengumuman kami sajikan setelah siap dibagikan kepada Anda."
      />
      <Card className="mt-6 px-5 py-10">
        <EmptyState
          icon={<Newspaper size={24} />}
          title="Belum ada kabar terbaru"
          body="Kabar terbaru akan hadir di sini. Nantikan cerita berikutnya dari kami."
        />
      </Card>
      <div className="mt-4">
        <Notice tone="info">
          Sementara itu, dokumen resmi kami dapat Anda temukan di halaman Dokumen Publik.
        </Notice>
      </div>
    </div>
  );
}
