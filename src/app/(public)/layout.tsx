import type { Metadata } from "next";
import { PublicHeader, PublicFooter } from "@/components/public-shell";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { getPublicPolicySettings } from "@/lib/public-policies";

export const dynamic = "force-dynamic";

const PUBLIC_DESCRIPTION =
  "Kenali Kelompok Wanita Tani Srikandi Buana di Desa Ngadimulyo, Kedu, Temanggung melalui profil organisasi, program pemberdayaan, kegiatan, dan informasi resmi.";

function safePublicUrl(value: string, siteOrigin: string): string | undefined {
  if (!value.trim()) return undefined;
  try {
    const url = new URL(value, siteOrigin);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSiteSettings();
  return {
    title: {
      default: settings.identity.siteName,
      template: `%s | ${settings.identity.siteName}`,
    },
    description: PUBLIC_DESCRIPTION,
  };
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, policies] = await Promise.all([getPublicSiteSettings(), getPublicPolicySettings()]);
  const siteOrigin = new URL(process.env.APP_URL || "https://srikandibuana.vercel.app").origin;
  const logo = safePublicUrl(settings.identity.logoUrl, siteOrigin);
  const sameAs = settings.socials
    .filter((social) => social.enabled)
    .map((social) => safePublicUrl(social.href, siteOrigin))
    .filter((url): url is string => Boolean(url));
  const organization = {
    "@type": "Organization",
    name: settings.identity.siteName || "Srikandi Buana",
    url: siteOrigin,
    description: settings.hero.description || PUBLIC_DESCRIPTION,
    ...(logo ? { logo } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
  const website = {
    "@type": "WebSite",
    name: settings.identity.siteName || "Srikandi Buana",
    url: siteOrigin,
    inLanguage: "id-ID",
    publisher: { "@id": `${siteOrigin}/#organization` },
  };
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      { ...organization, "@id": `${siteOrigin}/#organization` },
      { ...website, "@id": `${siteOrigin}/#website` },
    ],
  };

  return (
    <div className="public-canvas min-h-dvh">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <PublicHeader settings={settings} />
      <main className="public-body">{children}</main>
      <PublicFooter settings={settings} policiesEnabled={policies.enabled} />
    </div>
  );
}
