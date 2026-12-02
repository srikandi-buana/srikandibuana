import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { Camera } from "lucide-react";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Galeri",
  description: "Potret kegiatan dan kebersamaan Srikandi Buana dari lapangan.",
};

export default async function GaleriPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.gallery) notFound();
  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Galeri"
        title="Potret dari lapangan"
        description={siteSettings.profileContent.galleryIntro || "Foto dan video kami tampilkan setelah izin penggunaannya jelas dan tercatat baik-baik."}
      />
      <Card className="mt-6 px-5 py-10">
        <EmptyState
          icon={<Camera size={24} />}
          title="Belum ada foto atau video yang tampil"
          body="Kami sedang menyiapkan dokumentasi terbaik untuk dibagikan. Foto dan video akan hadir di sini setelah izin dan keterangannya lengkap."
        />
      </Card>
      <div className="mt-4">
        <Notice tone="info" title="Perlindungan privasi">
          Kenyamanan anggota adalah prioritas. Foto anggota, peserta kegiatan, dan lokasi kerja hanya kami bagikan setelah ada persetujuan dari yang bersangkutan.
        </Notice>
      </div>
    </div>
  );
}
