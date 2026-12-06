import type { Metadata } from "next";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { ForumHeader, ForumFooter } from "@/components/forum-landing-shell";

export const dynamic = "force-dynamic";

/**
 * Landing page aplikasi Forum (Komunitas) — aplikasi tersendiri dengan wajah
 * sendiri (docs/ARSITEKTUR-KOMUNITAS.md), mengikuti referensi desain
 * "Forum Srikandi Buana" (2026-12-06).
 */
export const metadata: Metadata = {
  title: { absolute: "Forum Srikandi Buana" },
  description:
    "Ruang diskusi, berbagi pengalaman, bertanya, dan saling mendukung antar anggota komunitas pertanian wanita di seluruh Indonesia.",
};

export default async function ForumLayout({ children }: { children: React.ReactNode }) {
  const settings = await getPublicSiteSettings();
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--sb-canvas)]">
      <ForumHeader />
      <main className="flex-1">{children}</main>
      <ForumFooter settings={settings} />
    </div>
  );
}
