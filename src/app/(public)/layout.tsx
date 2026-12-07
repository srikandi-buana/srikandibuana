import type { Metadata } from "next";
import { PublicHeader, PublicFooter } from "@/components/public-shell";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { getPublicPolicySettings } from "@/lib/public-policies";
import { getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSiteSettings();
  return {
    title: {
      default: settings.identity.siteName,
      template: `%s | ${settings.identity.siteName}`,
    },
    description: settings.identity.tagline,
  };
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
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
