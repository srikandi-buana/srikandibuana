import 'server-only';

import { requireIdentity } from '@/lib/session';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { normalizePublicSiteSettings } from '@/lib/site-settings-schema';
import { normalizePublicPolicySettings } from '@/lib/public-policies';
import { normalizeLoginPageContent } from '@/lib/login-page-content';

export interface WebsitePageSummary {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  content: string;
  status: 'draft' | 'published';
  revision: number;
  updatedAt: string;
  revisions: Array<{
    revision: number;
    title: string;
    status: 'draft' | 'published';
    changeNote: string | null;
    restoredFrom: number | null;
    author: string | null;
    createdAt: string;
    preview: string;
  }>;
}

/** Daftar halaman CMS + riwayat revisi (ringkas) untuk editor Studio Situs Web. */
export async function listWebsitePages(): Promise<WebsitePageSummary[] | null> {
  const identity = await requireIdentity('cms:publish');
  try {
    const sql = getV9Sql();
    const [pageRows, revisionRows] = await Promise.all([
      sql`
        SELECT page.id::text AS id, page.slug, page.title, page.summary, page.content, page.status,
          coalesce(history.max_revision, 0) AS revision, page.updated_at::text AS updated_at
        FROM v9.website_pages AS page
        LEFT JOIN LATERAL (
          SELECT max(revision) AS max_revision
          FROM v9.website_page_revisions AS item WHERE item.page_id = page.id
        ) AS history ON true
        WHERE page.organization_id = ${identity.organizationId}
        ORDER BY page.updated_at DESC
        LIMIT 100
      `,
      sql`
        SELECT item.page_id::text AS page_id, item.revision, item.title, item.status,
          item.change_note, item.restored_from, item.content,
          COALESCE(person.full_name, account.email) AS author, item.created_at::text AS created_at
        FROM v9.website_page_revisions AS item
        JOIN v9.website_pages AS page ON page.id = item.page_id AND page.organization_id = ${identity.organizationId}
        LEFT JOIN v9.user_accounts AS account ON account.id = item.created_by
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        ORDER BY item.page_id, item.revision DESC
      `,
    ]);
    const pages = rowsFromResult<{
      id: string; slug: string; title: string; summary: string | null; content: string;
      status: 'draft' | 'published'; revision: number; updated_at: string;
    }>(pageRows);
    const revisions = rowsFromResult<{
      page_id: string; revision: number; title: string; status: 'draft' | 'published';
      change_note: string | null; restored_from: number | null; content: string;
      author: string | null; created_at: string;
    }>(revisionRows);
    return pages.map((page) => ({
      id: page.id,
      slug: page.slug,
      title: page.title,
      summary: page.summary,
      content: page.content,
      status: page.status,
      revision: page.revision,
      updatedAt: page.updated_at,
      revisions: revisions
        .filter((item) => item.page_id === page.id)
        .slice(0, 30)
        .map((item) => ({
          revision: item.revision,
          title: item.title,
          status: item.status,
          changeNote: item.change_note,
          restoredFrom: item.restored_from,
          author: item.author,
          createdAt: item.created_at,
          preview: item.content.length > 600 ? item.content.slice(0, 600) + '…' : item.content,
        })),
    }));
  } catch {
    console.warn('[studio-website] website pages unavailable');
    return null;
  }
}

/** Authoritative editor read: never use public-site fallbacks after a database failure. */
export async function getStudioWebsiteSettings() {
  const identity = await requireIdentity('cms:publish');
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ setting_key: string; setting_value: unknown; updated_at: string }>(await sql`
      SELECT setting_key, setting_value, updated_at::text
      FROM v9.system_settings
      WHERE organization_id = ${identity.organizationId}
        AND setting_key IN ('public_site', 'public_profile_content', 'public_policies', 'login_page_content')
    `);
    const value = (key: string) => rows.find(row => row.setting_key === key)?.setting_value;
    return {
      ok: true as const,
      settings: normalizePublicSiteSettings(value('public_site'), value('public_profile_content')),
      policySettings: normalizePublicPolicySettings(value('public_policies')),
      loginContent: normalizeLoginPageContent(value('login_page_content')),
      savedKeys: rows.map(row => row.setting_key),
    };
  } catch {
    console.warn('[studio-website] Organization settings unavailable');
    return { ok: false as const };
  }
}
