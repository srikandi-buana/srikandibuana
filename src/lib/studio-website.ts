import 'server-only';

import { requireIdentity } from '@/lib/session';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { normalizePublicSiteSettings } from '@/lib/site-settings-schema';
import { normalizePublicPolicySettings } from '@/lib/public-policies';
import { normalizeLoginPageContent } from '@/lib/login-page-content';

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
