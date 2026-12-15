"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isStudioAdministrator } from "@/lib/studio-controls";

/**
 * Editor tata kelola — struktur unit organisasi (bukan jabatan, periode, atau
 * penugasan; keputusan pengangkatan tetap mengikuti dokumen organisasi).
 * Kunci unit tidak berubah setelah dibuat; unit tidak dihapus, hanya
 * dinonaktifkan. Setiap perubahan beralasan dan diaudit.
 */

type UnitResult = { ok: boolean; message: string };

const JENIS_UNIT = ["executive", "secretariat", "finance", "field", "support"];

function parseUnitChange(form: FormData) {
  const mode = String(form.get("mode") ?? "");
  const unitId = String(form.get("unit_id") ?? "");
  const unitKey = String(form.get("unit_key") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  const unitType = String(form.get("unit_type") ?? "");
  const mandate = String(form.get("mandate") ?? "").trim();
  const parentId = String(form.get("parent_id") ?? "").trim();
  const sortOrderRaw = String(form.get("sort_order") ?? "").trim();
  const state = String(form.get("state") ?? "");
  const reason = String(form.get("reason") ?? "").trim();
  const sortOrder = sortOrderRaw === "" ? 0 : Number(sortOrderRaw);
  if (!["create", "update"].includes(mode)) return null;
  if (mode === "create" && !/^[a-z][a-z0-9_-]{1,39}$/.test(unitKey)) return null;
  if (mode === "update" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(unitId)) return null;
  if (name.length < 2 || name.length > 120) return null;
  if (!JENIS_UNIT.includes(unitType)) return null;
  if (mandate.length > 5000) return null;
  if (parentId && parentId === unitId) return null;
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) return null;
  if (mode === "update" && !["active", "inactive"].includes(state)) return null;
  if (reason.length < 10 || reason.length > 1000) return null;
  return {
    mode, unitId, unitKey, name, unitType,
    mandate: mandate || null,
    parentId: parentId || null,
    sortOrder,
    isActive: mode === "create" ? true : state === "active",
    reason,
  };
}

export async function changeStudioUnit(
  _previous: UnitResult,
  form: FormData,
): Promise<UnitResult> {
  const identity = await requireIdentity();
  const berwenang = isStudioAdministrator(identity.roleKey)
    || identity.roleKey === "super_admin"
    || identity.permissions.includes("*");
  if (!berwenang) {
    return { ok: false, message: "Editor struktur unit hanya untuk administrator platform/organisasi." };
  }
  const change = parseUnitChange(form);
  if (!change) {
    return { ok: false, message: "Periksa kunci unit (huruf kecil, angka, tanda hubung/garis bawah), nama, jenis, urutan, status, dan alasan (10–1000 karakter)." };
  }

  try {
    const sql = getV9Sql();
    if (change.mode === "create") {
      const result = rowsFromResult<{ id: string }>(await sql`
        WITH inserted AS (
          INSERT INTO v9.organization_units
            (organization_id, parent_id, unit_key, name, unit_type, mandate, is_active, sort_order)
          VALUES (${identity.organizationId}, ${change.parentId}, ${change.unitKey},
            ${change.name}, ${change.unitType}, ${change.mandate}, true, ${change.sortOrder})
          RETURNING *
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
          SELECT inserted.organization_id, ${identity.userId}, 'studio.unit.created', 'organization_unit', inserted.id,
            '{}'::jsonb,
            jsonb_build_object('unit_key', inserted.unit_key, 'name', inserted.name, 'unit_type', inserted.unit_type, 'reason', ${change.reason}::text)
          FROM inserted RETURNING id
        ) SELECT id::text FROM audit
      `);
      if (!result.length) {
        return { ok: false, message: "Unit tidak tersimpan. Kunci unit mungkin sudah dipakai. Periksa kembali." };
      }
      revalidatePath("/studio/organisasi");
      revalidatePath("/app", "layout");
      return { ok: true, message: "Unit baru tersimpan dan diaudit." };
    }

    const result = rowsFromResult<{ id: string }>(await sql`
      WITH target AS (
        SELECT unit.id, unit.is_active
        FROM v9.organization_units AS unit
        WHERE unit.id = ${change.unitId} AND unit.organization_id = ${identity.organizationId}
        FOR UPDATE OF unit
      ), changed AS (
        UPDATE v9.organization_units AS unit
        SET name = ${change.name},
          unit_type = ${change.unitType},
          mandate = ${change.mandate},
          parent_id = ${change.parentId},
          sort_order = ${change.sortOrder},
          is_active = ${change.isActive},
          updated_at = clock_timestamp()
        FROM target
        WHERE unit.id = target.id AND unit.organization_id = ${identity.organizationId}
          AND (unit.name IS DISTINCT FROM ${change.name}
            OR unit.unit_type IS DISTINCT FROM ${change.unitType}
            OR unit.mandate IS DISTINCT FROM ${change.mandate}
            OR unit.parent_id IS DISTINCT FROM ${change.parentId}
            OR unit.sort_order IS DISTINCT FROM ${change.sortOrder}
            OR unit.is_active IS DISTINCT FROM ${change.isActive})
        RETURNING unit.*, target.is_active AS before_active
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId},
          CASE WHEN changed.is_active IS DISTINCT FROM changed.before_active
            THEN 'studio.unit.status_changed' ELSE 'studio.unit.updated' END,
          'organization_unit', changed.id,
          jsonb_build_object('name', changed.name, 'is_active', changed.before_active),
          jsonb_build_object('name', changed.name, 'unit_type', changed.unit_type, 'is_active', changed.is_active, 'reason', ${change.reason}::text)
        FROM changed RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) {
      return { ok: false, message: "Tidak ada perubahan — data unit sudah sesuai atau unit tidak ditemukan. Muat ulang untuk melihat data terkini." };
    }
    revalidatePath("/studio/organisasi");
    revalidatePath("/app", "layout");
    return { ok: true, message: "Perubahan unit tersimpan dan diaudit." };
  } catch (gagalSimpan) {
    console.error("[studio-units] unit change failed:", gagalSimpan instanceof Error ? gagalSimpan.message : "Unknown error");
    return { ok: false, message: "Perubahan belum dapat disimpan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil." };
  }
}
