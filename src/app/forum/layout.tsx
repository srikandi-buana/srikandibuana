import type { Metadata } from "next";
import { PublicHeader, PublicFooter } from "@/components/public-shell";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { getPublicPolicySettings } from "@/lib/public-policies";
import { getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Landing page Forum (Komunitas) — di-render dari API & komponen yang SAMA
 * dengan https://srikandibuana.vercel.app (PublicHeader/PublicFooter,
 * getPublicSiteSettings, getPublicPolicySettings, kelas public-canvas/public-body),
 * sesuai permintaan penyesuaian UI (2026-12-06).
 */
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSiteSettings();
  return {
    title: { absolute: "Forum Srikandi Buana" },
    description:
      "Ruang diskusi, berbagi pengalaman, bertanya, dan saling mendukung antar anggota komunitas pertanian wanita di seluruh Indonesia.",
    alternates: { canonical: "/forum" },
    openGraph: {
      title: "Forum Srikandi Buana",
      description:
        "Ruang diskusi, berbagi pengalaman, bertanya, dan saling mendukung antar anggota komunitas pertanian wanita di seluruh Indonesia.",
      locale: "id_ID",
      type: "website",
      siteName: settings.identity.siteName,
    },
  };
}

export default async function ForumLayout({ children }: { children: React.ReactNode }) {
  const [settings, policies, identity] = await Promise.all([
    getPublicSiteSettings(),
    getPublicPolicySettings(),
    getIdentity(),
  ]);
  return (
    <div className="public-canvas min-h-dvh">
      <PublicHeader settings={settings} user={identity ? { name: identity.name, home: identity.home } : null} />
      <main className="public-body">{children}</main>
      <PublicFooter settings={settings} policiesEnabled={policies.enabled} />
    </div>
  );
}
