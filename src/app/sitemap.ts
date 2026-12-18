import type { MetadataRoute } from "next";

const SITE_ORIGIN = new URL(process.env.APP_URL || "https://srikandibuana.vercel.app").origin;

/**
 * Only routes verified as active public pages on the rehabilitation Preview
 * are listed. The policy CMS index and slug pages currently return 404 on
 * Preview, so do not advertise them until their publication route is fixed.
 * Authenticated workspaces, APIs, private documents and member records are
 * deliberately excluded.
 */
const PUBLIC_ROUTES = [
  "/",
  "/profil",
  "/program",
  "/pelatihan",
  "/tutorial",
  "/kegiatan",
  "/kabar",
  "/galeri",
  "/kemitraan",
  "/transparansi",
  "/faq",
  "/kontak",
  "/gabung",
  "/privasi",
  "/bantuan",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: new URL(route, SITE_ORIGIN).toString(),
    changeFrequency: route === "/" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : route === "/privasi" || route === "/bantuan" ? 0.5 : 0.7,
  }));
}
