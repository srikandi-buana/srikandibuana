import type { MetadataRoute } from "next";

const SITE_ORIGIN = new URL(process.env.APP_URL || "https://srikandibuana.vercel.app").origin;

/**
 * Robots directives are indexing hints, never an access-control mechanism.
 * Private routes must remain protected by authentication and server-side
 * authorization even when they are disallowed here.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/verifikasi-surat/",
        "/app/",
        "/studio/",
        "/portal/",
        "/portal-eksternal/",
        "/dashboard/",
        "/media/",
        "/masuk",
        "/keluar",
        "/aktivasi",
        "/aktivasi-anggota/",
        "/aktivasi-admin",
        "/qa-pulihkan",
      ],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
    host: SITE_ORIGIN,
  };
}
