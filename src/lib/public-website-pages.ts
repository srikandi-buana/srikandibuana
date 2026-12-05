import { cache } from "react";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { ttlCached } from "@/lib/ttl-cache";

export interface PublicWebsitePage {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  content: string;
  status: "draft" | "published";
  updatedAt: string;
}

interface PageRow {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  content: string;
  status: "draft" | "published";
  updated_at: string;
}

const PUBLIC_CACHE_TTL_MS = 60_000;

async function loadPublicPage(slug: string): Promise<PublicWebsitePage | null> {
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<PageRow>(await sql`
      SELECT id::text AS id, slug, title, summary, content, status, updated_at::text AS updated_at
      FROM v9.website_pages
      WHERE organization_id = (
        SELECT id FROM v9.organizations
        WHERE slug = 'srikandi-buana' AND status = 'active'
        LIMIT 1
      )
        AND slug = ${slug}
        AND status = 'published'
      LIMIT 1
    `);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      content: row.content,
      status: row.status,
      updatedAt: row.updated_at,
    };
  } catch (reason) {
    console.warn("[public-website-pages] read failed", reason instanceof Error ? reason.name : "UnknownError");
    return null;
  }
}

/**
 * Satu kueri per request (React cache menyatukan generateMetadata + halaman)
 * dan maksimal satu kueri per jendela TTL pada fungsi hangat. Aksi simpan
 * memanggil clearTtlCache sehingga perubahan langsung terlihat.
 */
export const getPublicWebsitePage = cache((slug: string): Promise<PublicWebsitePage | null> =>
  ttlCached(`public-website-page:${slug}`, PUBLIC_CACHE_TTL_MS, () => loadPublicPage(slug)),
);
