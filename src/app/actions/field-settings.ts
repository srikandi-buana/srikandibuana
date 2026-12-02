"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { FIELDS_BY_SLUG } from "@/config/fields";

export async function saveFieldSettings(_state: { message: string }, formData: FormData) {
  const identity = await requireIdentity();
  // Structural settings belong to organization leadership (Matriks 2.4:
  // "Ketua/Admin Organisasi saja"), not field:* holders and not the platform
  // administrator (Gap G1 — no business data for platform admin). Super user
  // (pendiri) termasuk leadership — kunci super_admin dibuka lewat migrasi.
  if (!["super_admin", "organization_admin", "chair"].includes(identity.roleKey)) {
    return { message: "Hanya pengurus organisasi berwenang yang dapat mengubah registri bidang." };
  }
  const field = String(formData.get("field_key") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const shortName = String(formData.get("short_name") ?? "").trim();
  const mandate = String(formData.get("mandate") ?? "").trim();
  const version = String(formData.get("version") ?? "");
  if (!FIELDS_BY_SLUG[field] || name.length < 3 || name.length > 200 || shortName.length < 2 || shortName.length > 80 || mandate.length < 3 || mandate.length > 5000 || !version || version.length > 64 || !Number.isFinite(Date.parse(version))) {
    return { message: "Isian tidak valid. Periksa nama, nama singkat, mandat, dan versi data." };
  }
  try {
    const sql = getV9Sql();
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH before_row AS MATERIALIZED (
        SELECT * FROM v9.field_applications
        WHERE organization_id = ${identity.organizationId} AND field_key = ${field}
          AND updated_at = ${version}::timestamptz
        FOR UPDATE
      ), changed AS (
        UPDATE v9.field_applications AS app
        SET name = ${name}, short_name = ${shortName}, mandate = ${mandate}, updated_at = clock_timestamp()
        FROM before_row
        WHERE app.organization_id = before_row.organization_id AND app.field_key = before_row.field_key
          AND app.updated_at = before_row.updated_at
        RETURNING app.*
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'field.settings.updated', 'field_application', changed.field_key,
          jsonb_build_object('name', before_row.name, 'short_name', before_row.short_name, 'mandate', before_row.mandate),
          jsonb_build_object('name', changed.name, 'short_name', changed.short_name, 'mandate', changed.mandate)
        FROM changed JOIN before_row USING (organization_id, field_key) RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { message: "Data berubah atau tidak tersedia. Muat ulang sebelum menyimpan agar perubahan petugas lain tidak tertimpa." };
    revalidatePath(`/app/bidang/${field}`, 'layout');
    revalidatePath('/app');
    revalidatePath('/');
    return { message: "Pengaturan berhasil disimpan dan dicatat pada audit." };
  } catch {
    console.error('[field-settings] save failed');
    return { message: "Perubahan gagal disimpan. Tidak ada status sukses lokal; muat ulang atau coba kembali." };
  }
}
