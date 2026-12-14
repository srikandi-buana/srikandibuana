import { getV9Sql, rowsFromResult } from "@/lib/db";

/**
 * Pembaca susunan menu per instance (Template & Duplikasi). Baris hanya ada
 * saat pernah disimpan lewat Studio; tanpa baris = urutan kode (rilis kode).
 * Bila penyimpanan tidak tersedia, perilaku kembali ke urutan kode
 * (fail-open) dan kegagalan dicatat, bukan menghilangkan menu diam-diam.
 */

export async function menuOrderFor(organizationId: string, fieldKey: string): Promise<string[]> {
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ section_keys: unknown }>(await sql`
      SELECT section_keys
      FROM v9.application_menu_layouts
      WHERE organization_id = ${organizationId} AND field_key = ${fieldKey}
    `);
    const value = rows[0]?.section_keys;
    const parsed = typeof value === "string" ? safeParse(value) : value;
    if (Array.isArray(parsed)) {
      return parsed.filter((key): key is string => typeof key === "string");
    }
    return [];
  } catch (reason) {
    console.warn(
      "[application-menus] Menu layout unavailable, code order stays:",
      reason instanceof Error ? reason.name : "UnknownError",
    );
    return [];
  }
}

function safeParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
