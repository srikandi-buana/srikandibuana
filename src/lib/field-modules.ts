import { getV9Sql, rowsFromResult } from "@/lib/db";

/**
 * Pembaca sakelar submodul bidang (Pengatur Fitur Bidang). Baris hanya ada
 * saat pernah diubah; tanpa baris = modul aktif. Bila penyimpanan tidak
 * tersedia, perilaku kembali penuh (fail-open) — modul tetap tampil dan
 * kegagalan dicatat, bukan disembunyikan diam-diam.
 */

export interface ModuleToggleRow {
  section_key: string;
  enabled: boolean;
}

export async function daftarToggleModul(
  organizationId: string,
  fieldKey: string,
): Promise<ModuleToggleRow[]> {
  const sql = getV9Sql();
  return rowsFromResult<ModuleToggleRow>(await sql`
    SELECT section_key, enabled
    FROM v9.field_module_toggles
    WHERE organization_id = ${organizationId} AND field_key = ${fieldKey}
  `);
}

export async function disabledSectionsSet(
  organizationId: string,
  fieldKey: string,
): Promise<Set<string>> {
  try {
    const rows = await daftarToggleModul(organizationId, fieldKey);
    return new Set(rows.filter((row) => !row.enabled).map((row) => row.section_key));
  } catch (reason) {
    console.warn(
      "[field-modules] Toggle registry unavailable, all modules stay visible:",
      reason instanceof Error ? reason.name : "UnknownError",
    );
    return new Set<string>();
  }
}

export async function isSectionDisabled(
  organizationId: string,
  fieldKey: string,
  sectionKey: string,
): Promise<boolean> {
  const mati = await disabledSectionsSet(organizationId, fieldKey);
  return mati.has(sectionKey);
}
