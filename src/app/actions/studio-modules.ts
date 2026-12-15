"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isStudioAdministrator } from "@/lib/studio-controls";
import { FIELDS_BY_SLUG } from "@/config/fields";
import { fieldVisibleSections } from "@/config/field-nav";

/**
 * Pengatur Fitur Bidang — sakelar submodul per aplikasi bidang. Perubahan
 * tersimpan (bukan tampilan semu), memakai alasan, dan diaudit sebagai
 * studio.module_toggle.changed. Modul yang dimatikan hilang dari navigasi
 * dan rutenya tidak tersedia.
 */

type ToggleResult = { ok: boolean; message: string };

export async function changeStudioModuleToggle(
  _previous: ToggleResult,
  form: FormData,
): Promise<ToggleResult> {
  const identity = await requireIdentity();
  const berwenang = isStudioAdministrator(identity.roleKey)
    || identity.roleKey === "super_admin"
    || identity.permissions.includes("*");
  if (!berwenang) {
    return { ok: false, message: "Pengaturan submodul hanya untuk administrator platform/organisasi." };
  }

  const fieldKey = String(form.get("field_key") ?? "");
  const sectionKey = String(form.get("section_key") ?? "");
  const state = String(form.get("state") ?? "");
  const reason = String(form.get("reason") ?? "").trim();
  const field = FIELDS_BY_SLUG[fieldKey];
  const kunciSah = field
    ? fieldVisibleSections(field).map((section) => section.key)
    : [];
  if (
    !field || !kunciSah.includes(sectionKey) ||
    !["enabled", "disabled"].includes(state) ||
    reason.length < 10 || reason.length > 1000
  ) {
    return { ok: false, message: "Periksa modul tujuan, status, dan alasan (10–1000 karakter)." };
  }
  const enabled = state === "enabled";

  try {
    const sql = getV9Sql();
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH target AS (
        SELECT app.field_key
        FROM v9.field_applications AS app
        WHERE app.organization_id = ${identity.organizationId} AND app.field_key = ${fieldKey}
        FOR UPDATE OF app
      ), changed AS (
        INSERT INTO v9.field_module_toggles
          (organization_id, field_key, section_key, enabled, updated_by, updated_at)
        SELECT ${identity.organizationId}, ${fieldKey}, ${sectionKey}, ${enabled}, ${identity.userId}, clock_timestamp()
        FROM target
        ON CONFLICT (organization_id, field_key, section_key) DO UPDATE
          SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = clock_timestamp()
          WHERE v9.field_module_toggles.enabled IS DISTINCT FROM EXCLUDED.enabled
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'studio.module_toggle.changed', 'field_module_toggle',
          (changed.field_key || ':' || changed.section_key),
          jsonb_build_object('enabled', NOT changed.enabled),
          jsonb_build_object('enabled', changed.enabled, 'section_key', changed.section_key, 'reason', ${reason}::text)
        FROM changed RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) {
      return { ok: false, message: "Tidak ada perubahan — status modul sudah sesuai. Muat ulang untuk melihat data terkini." };
    }
    revalidatePath("/studio/modul");
    revalidatePath(`/app/bidang/${fieldKey}`, "layout");
    return {
      ok: true,
      message: enabled
        ? "Submodul diaktifkan dan tersimpan. Navigasi serta rute bidang kini tersedia kembali."
        : "Submodul dinonaktifkan dan tersimpan. Navigasi menyembunyikannya dan rutenya tidak tersedia.",
    };
  } catch (gagalSimpan) {
    console.error("[studio-modules] toggle change failed:", gagalSimpan instanceof Error ? gagalSimpan.message : "Unknown error");
    return { ok: false, message: "Perubahan belum dapat disimpan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil." };
  }
}
