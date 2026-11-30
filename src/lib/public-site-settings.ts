import "server-only";

import { cache } from "react";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { ttlCached } from "@/lib/ttl-cache";
import { DEFAULT_PUBLIC_SITE_SETTINGS, normalizePublicSiteSettings, type PublicSiteSettings } from "@/lib/site-settings-schema";

/** Public settings change only through the studio; serve them for at most 30 s. */
const PUBLIC_CACHE_TTL_MS = 30_000;

interface SettingsRow { setting_key: string; setting_value: unknown; }
function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
}

async function loadPublicSiteSettings(): Promise<PublicSiteSettings> {
  try {
    const sql = getV9Sql();
    const result = await sql
      `SELECT setting_key, setting_value
       FROM v9.system_settings
       WHERE organization_id = (
         SELECT id FROM v9.organizations
         WHERE slug = 'srikandi-buana' AND status = 'active'
         LIMIT 1
       )
         AND setting_key IN ('public_site', 'public_profile_content')
         AND visibility = 'public'
       ORDER BY CASE setting_key WHEN 'public_site' THEN 0 ELSE 1 END`;
    const rows = rowsFromResult<SettingsRow>(result);
    const site = rows.find((row) => row.setting_key === "public_site");
    const profile = rows.find((row) => row.setting_key === "public_profile_content");
    return normalizePublicSiteSettings(site?.setting_value, profile?.setting_value);
  } catch (reason) {
    console.warn("[public-site-settings] Defaults used", safeErrorType(reason));
    return DEFAULT_PUBLIC_SITE_SETTINGS;
  }
}

/**
 * One query per request (React cache dedupes generateMetadata + layout +
 * page) and at most one query per TTL window across requests on a warm
 * function — the dominant latency cost is serialised database round trips,
 * not the query itself. Save actions call `clearTtlCache()`, so a studio
 * write is visible immediately on the writing instance and within the TTL
 * everywhere else.
 */
export const getPublicSiteSettings = cache((): Promise<PublicSiteSettings> =>
  ttlCached("public-site-settings", PUBLIC_CACHE_TTL_MS, loadPublicSiteSettings),
);
