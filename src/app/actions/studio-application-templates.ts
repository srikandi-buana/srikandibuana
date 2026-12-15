"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isStudioAdministrator } from "@/lib/studio-controls";
import { FIELDS_BY_SLUG } from "@/config/fields";
import { fieldVisibleSections, orderSectionKeys } from "@/config/field-nav";

/**
 * Template & Duplikasi (Application Studio) — operasi tersimpan, bukan tampilan
 * semu: template aplikasi (salinan konfigurasi instance: nama, mandat, susunan
 * menu, status modul turunan), penggandaan template, pembuatan instance dari
 * rute rilis kode, dan susunan menu per instance. Semua perubahan memakai
 * alasan dan ditulis ke riwayat audit. Daftar rute aplikasi inti tetap
 * dikelola melalui rilis kode — admin tidak dapat menemukan rute baru.
 */

type Hasil = { ok: boolean; message: string };

interface TemplateConfig {
  app_name: string;
  short_name: string;
  mandate: string;
  menu_order: string[];
  module_toggles: Record<string, boolean>;
}

const KEY_SAH = /^[a-z][a-z0-9_-]{1,39}$/;

function berwenang(identity: { roleKey: string; permissions: string[] }): boolean {
  return isStudioAdministrator(identity.roleKey)
    || identity.roleKey === "super_admin"
    || identity.permissions.includes("*");
}

function teks(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

function alasanSah(reason: string): boolean {
  return reason.length >= 10 && reason.length <= 1000;
}

function configSah(config: unknown): config is TemplateConfig {
  if (!config || typeof config !== "object") return false;
  const c = config as Record<string, unknown>;
  if (typeof c.app_name !== "string" || c.app_name.length < 3 || c.app_name.length > 200) return false;
  if (typeof c.short_name !== "string" || c.short_name.length < 2 || c.short_name.length > 80) return false;
  if (typeof c.mandate !== "string" || c.mandate.length < 3 || c.mandate.length > 5000) return false;
  if (!Array.isArray(c.menu_order) || !c.menu_order.every((k) => typeof k === "string")) return false;
  if (!c.module_toggles || typeof c.module_toggles !== "object" || Array.isArray(c.module_toggles)) return false;
  return Object.values(c.module_toggles as Record<string, unknown>).every((v) => typeof v === "boolean");
}

/** Turunkan konfigurasi template untuk bidang tujuan: urutan menu disesuaikan
 * dengan seksi yang terlihat pada bidang tujuan, dan status modul turunan
 * hanya mengatur seksi yang dikenal template (tanpa karangan). */
function deriveUntukBidang(
  config: TemplateConfig,
  visibleKeys: string[],
): { menu: string[]; toggles: Record<string, boolean> } {
  const menu = orderSectionKeys(visibleKeys, config.menu_order);
  const toggles: Record<string, boolean> = {};
  for (const key of visibleKeys) {
    const value = config.module_toggles[key];
    if (typeof value === "boolean") toggles[key] = value;
  }
  return { menu, toggles };
}

export async function saveStudioApplicationTemplate(_previous: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) return { ok: false, message: "Pengelolaan template hanya untuk administrator platform/organisasi." };
  const mode = teks(form, "mode");
  const templateKey = teks(form, "template_key");
  const name = teks(form, "name");
  const description = teks(form, "description");
  const reason = teks(form, "reason");
  if (
    !["instance", "duplicate"].includes(mode) || !KEY_SAH.test(templateKey) ||
    name.length < 3 || name.length > 120 || description.length > 500 || !alasanSah(reason)
  ) {
    return { ok: false, message: "Periksa kunci template (huruf kecil, angka, - atau _), nama, dan alasan (10–1000 karakter)." };
  }
  try {
    const sql = getV9Sql();
    const bentrok = rowsFromResult(await sql`
      SELECT 1 FROM v9.application_templates
      WHERE organization_id = ${identity.organizationId} AND template_key = ${templateKey}
    `);
    if (bentrok.length) return { ok: false, message: "Kunci template sudah dipakai pada organisasi ini. Pilih kunci lain." };

    let config: TemplateConfig;
    let sumber = "";
    let aksi = "";
    if (mode === "instance") {
      const fieldKey = teks(form, "source_field");
      const field = FIELDS_BY_SLUG[fieldKey];
      if (!field) return { ok: false, message: "Instance sumber tidak ditemukan. Daftar rute aplikasi inti dikelola melalui rilis kode." };
      const instance = rowsFromResult<{ name: string; short_name: string; mandate: string }>(await sql`
        SELECT name, short_name, mandate FROM v9.field_applications
        WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
      `);
      if (!instance.length) return { ok: false, message: "Instance sumber belum terdaftar pada organisasi ini." };
      const visible = fieldVisibleSections(field).map((section) => section.key);
      const stored = rowsFromResult<{ section_keys: unknown }>(await sql`
        SELECT section_keys FROM v9.application_menu_layouts
        WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
      `);
      const urutanTersimpan = Array.isArray(stored[0]?.section_keys)
        ? (stored[0].section_keys as unknown[]).filter((k): k is string => typeof k === "string")
        : [];
      const toggleRows = rowsFromResult<{ section_key: string; enabled: boolean }>(await sql`
        SELECT section_key, enabled FROM v9.field_module_toggles
        WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
      `);
      const toggles: Record<string, boolean> = {};
      for (const key of visible) toggles[key] = true;
      for (const row of toggleRows) if (visible.includes(row.section_key)) toggles[row.section_key] = row.enabled;
      config = {
        app_name: instance[0].name,
        short_name: instance[0].short_name,
        mandate: instance[0].mandate,
        menu_order: orderSectionKeys(visible, urutanTersimpan),
        module_toggles: toggles,
      };
      sumber = fieldKey;
      aksi = "studio.application.template_created";
    } else {
      const sourceKey = teks(form, "source_template");
      const source = rowsFromResult<{ config: unknown }>(await sql`
        SELECT config FROM v9.application_templates
        WHERE organization_id = ${identity.organizationId} AND template_key = ${sourceKey}
      `);
      if (!source.length) return { ok: false, message: "Sumber template tidak ditemukan pada organisasi ini." };
      const mentah = typeof source[0].config === "string" ? JSON.parse(source[0].config) : source[0].config;
      if (!configSah(mentah)) return { ok: false, message: "Konfigurasi template sumber tidak valid dan tidak dapat digandakan." };
      config = mentah;
      sumber = sourceKey;
      aksi = "studio.application.template_duplicated";
    }

    const result = rowsFromResult<{ id: string }>(await sql`
      WITH inserted AS (
        INSERT INTO v9.application_templates
          (organization_id, template_key, name, description, source_field_key, config, created_by)
        VALUES (
          ${identity.organizationId}, ${templateKey}, ${name}, ${description}, ${sumber},
          ${JSON.stringify(config)}::jsonb, ${identity.userId}
        )
        RETURNING template_key
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, ${aksi}::text, 'application_template', inserted.template_key,
          NULL, jsonb_build_object(
            'name', ${name}::text, 'source', ${sumber}::text,
            'config', ${JSON.stringify(config)}::jsonb, 'reason', ${reason}::text
          )
        FROM inserted RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { ok: false, message: "Template belum tersimpan. Muat ulang dan coba kembali." };
    revalidatePath("/studio/aplikasi");
    revalidatePath("/studio");
    return {
      ok: true,
      message: mode === "instance"
        ? "Template tersimpan dari instance dengan salinan susunan menu dan status modul; perubahan tercatat pada riwayat."
        : "Template digandakan dengan konfigurasi yang sama; perubahan tercatat pada riwayat.",
    };
  } catch {
    console.error("[studio-application-templates] template save failed");
    return { ok: false, message: "Template belum dapat disimpan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil." };
  }
}

export async function createStudioApplicationInstance(_previous: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) return { ok: false, message: "Pembuatan instance hanya untuk administrator platform/organisasi." };
  const fieldKey = teks(form, "field");
  const field = FIELDS_BY_SLUG[fieldKey];
  const unitId = teks(form, "unit_id");
  const name = teks(form, "name");
  const shortName = teks(form, "short_name");
  const mandate = teks(form, "mandate");
  const reason = teks(form, "reason");
  const templateKey = teks(form, "template_key");
  const displayOrder = Number(form.get("display_order") ?? "");
  if (
    !field || !/^[0-9a-f-]{36}$/i.test(unitId) ||
    name.length < 3 || name.length > 200 || shortName.length < 2 || shortName.length > 80 ||
    mandate.length < 3 || mandate.length > 5000 || !alasanSah(reason) ||
    !Number.isInteger(displayOrder) || displayOrder < 0 || displayOrder > 9999 ||
    (templateKey !== "" && !KEY_SAH.test(templateKey))
  ) {
    return { ok: false, message: "Periksa rute, unit, nama, mandat, urutan tampil (0–9999), dan alasan (10–1000 karakter)." };
  }
  try {
    const sql = getV9Sql();
    const terpakai = rowsFromResult(await sql`
      SELECT 1 FROM v9.field_applications WHERE field_key = ${fieldKey}
    `);
    if (terpakai.length) {
      return { ok: false, message: "Rute aplikasi inti tersebut sudah memiliki instance; daftar rute dikelola melalui rilis kode." };
    }
    const unit = rowsFromResult(await sql`
      SELECT u.id FROM v9.organization_units AS u
      LEFT JOIN v9.field_applications AS app
        ON app.organization_id = u.organization_id AND app.unit_id = u.id
      WHERE u.organization_id = ${identity.organizationId} AND u.id = ${unitId}::uuid
        AND u.is_active = true AND app.field_key IS NULL
    `);
    if (!unit.length) return { ok: false, message: "Pilih unit aktif organisasi yang belum memiliki aplikasi." };

    let menu: string[] | null = null;
    let toggles: Record<string, boolean> = {};
    if (templateKey) {
      const source = rowsFromResult<{ config: unknown }>(await sql`
        SELECT config FROM v9.application_templates
        WHERE organization_id = ${identity.organizationId} AND template_key = ${templateKey}
      `);
      const mentah = source.length && typeof source[0].config === "string" ? JSON.parse(source[0].config) : source.length ? source[0].config : null;
      if (!configSah(mentah)) return { ok: false, message: "Template tidak ditemukan atau konfigurasinya tidak valid pada organisasi ini." };
      const visible = fieldVisibleSections(field).map((section) => section.key);
      const derived = deriveUntukBidang(mentah, visible);
      menu = derived.menu;
      toggles = derived.toggles;
    }
    // 'null'::jsonb BUKAN SQL NULL — tanpa template kirim param NULL sungguhan.
    const menuParam: string | null = menu ? JSON.stringify(menu) : null;

    const after = {
      name, short_name: shortName, route: field.appHref, unit_id: unitId, display_order: displayOrder,
      template_key: templateKey || null, menu_order: menu, module_toggles: toggles,
    };
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH unit_ok AS MATERIALIZED (
        SELECT u.id
        FROM v9.organization_units AS u
        LEFT JOIN v9.field_applications AS app
          ON app.organization_id = u.organization_id AND app.unit_id = u.id
        WHERE u.organization_id = ${identity.organizationId} AND u.id = ${unitId}::uuid
          AND u.is_active = true AND app.field_key IS NULL
        FOR UPDATE OF u
      ), inserted AS (
        INSERT INTO v9.field_applications
          (field_key, organization_id, unit_id, name, short_name, route, mandate, display_order)
        SELECT ${fieldKey}, ${identity.organizationId}, unit_ok.id, ${name}, ${shortName}, ${field.appHref}, ${mandate}, ${displayOrder}::int
        FROM unit_ok
        RETURNING organization_id, field_key
      ), menu AS (
        INSERT INTO v9.application_menu_layouts (organization_id, field_key, section_keys, updated_by, updated_at)
        SELECT ${identity.organizationId}, ${fieldKey}, ${menuParam}::jsonb, ${identity.userId}, clock_timestamp()
        FROM inserted WHERE ${menuParam}::jsonb IS NOT NULL
        RETURNING 1
      ), toggles AS (
        INSERT INTO v9.field_module_toggles (organization_id, field_key, section_key, enabled, updated_by, updated_at)
        SELECT ${identity.organizationId}, ${fieldKey}, e.key, (e.value #>> '{}')::boolean, ${identity.userId}, clock_timestamp()
        FROM jsonb_each(${JSON.stringify(toggles)}::jsonb) AS e(key, value)
        WHERE EXISTS (SELECT 1 FROM inserted)
        RETURNING 1
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'studio.application.instance_created', 'field_application', ${fieldKey},
          NULL, ${JSON.stringify(after)}::jsonb
        FROM inserted RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { ok: false, message: "Instance belum tersimpan — data mungkin berubah. Muat ulang dan periksa unit." };
    revalidatePath("/studio/aplikasi");
    revalidatePath("/studio");
    revalidatePath(`/app/bidang/${fieldKey}`, "layout");
    revalidatePath("/app");
    return {
      ok: true,
      message: "Instance aplikasi tersimpan dari rute rilis kode" + (templateKey ? " dengan susunan menu dan status modul turunan template" : "") + "; perubahan tercatat pada riwayat.",
    };
  } catch {
    console.error("[studio-application-templates] instance creation failed");
    return { ok: false, message: "Instance belum dapat disimpan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil." };
  }
}

export async function applyStudioApplicationTemplate(_previous: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) return { ok: false, message: "Penerapan template hanya untuk administrator platform/organisasi." };
  const fieldKey = teks(form, "field");
  const templateKey = teks(form, "template_key");
  const reason = teks(form, "reason");
  const field = FIELDS_BY_SLUG[fieldKey];
  if (!field || !KEY_SAH.test(templateKey) || !alasanSah(reason)) {
    return { ok: false, message: "Periksa instance tujuan, template, dan alasan (10–1000 karakter)." };
  }
  try {
    const sql = getV9Sql();
    const instance = rowsFromResult(await sql`
      SELECT 1 FROM v9.field_applications
      WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
    `);
    if (!instance.length) return { ok: false, message: "Instance tujuan belum terdaftar pada organisasi ini." };
    const source = rowsFromResult<{ config: unknown }>(await sql`
      SELECT config FROM v9.application_templates
      WHERE organization_id = ${identity.organizationId} AND template_key = ${templateKey}
    `);
    const mentah = source.length && typeof source[0].config === "string" ? JSON.parse(source[0].config) : source.length ? source[0].config : null;
    if (!configSah(mentah)) return { ok: false, message: "Template tidak ditemukan atau konfigurasinya tidak valid pada organisasi ini." };

    const visible = fieldVisibleSections(field).map((section) => section.key);
    const derived = deriveUntukBidang(mentah, visible);
    const beforeMenu = rowsFromResult<{ section_keys: unknown }>(await sql`
      SELECT section_keys FROM v9.application_menu_layouts
      WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
    `);
    const beforeDisabled = rowsFromResult<{ section_key: string }>(await sql`
      SELECT section_key FROM v9.field_module_toggles
      WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey} AND enabled = false
    `);
    const before = {
      menu_order: Array.isArray(beforeMenu[0]?.section_keys) ? beforeMenu[0].section_keys : null,
      disabled_sections: beforeDisabled.map((row) => row.section_key),
    };
    const after = {
      template_key: templateKey, menu_order: derived.menu, module_toggles: derived.toggles, reason,
    };
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH changed_menu AS (
        INSERT INTO v9.application_menu_layouts (organization_id, field_key, section_keys, updated_by, updated_at)
        SELECT ${identity.organizationId}, ${fieldKey}, ${JSON.stringify(derived.menu)}::jsonb, ${identity.userId}, clock_timestamp()
        WHERE EXISTS (SELECT 1 FROM v9.field_applications WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey})
        ON CONFLICT (organization_id, field_key) DO UPDATE
          SET section_keys = EXCLUDED.section_keys, updated_by = EXCLUDED.updated_by, updated_at = clock_timestamp()
          WHERE v9.application_menu_layouts.section_keys IS DISTINCT FROM EXCLUDED.section_keys
        RETURNING 1
      ), changed_toggles AS (
        INSERT INTO v9.field_module_toggles (organization_id, field_key, section_key, enabled, updated_by, updated_at)
        SELECT ${identity.organizationId}, ${fieldKey}, e.key, (e.value #>> '{}')::boolean, ${identity.userId}, clock_timestamp()
        FROM jsonb_each(${JSON.stringify(derived.toggles)}::jsonb) AS e(key, value)
        WHERE EXISTS (SELECT 1 FROM v9.field_applications WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey})
        ON CONFLICT (organization_id, field_key, section_key) DO UPDATE
          SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = clock_timestamp()
          WHERE v9.field_module_toggles.enabled IS DISTINCT FROM EXCLUDED.enabled
        RETURNING 1
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'studio.application.template_applied', 'field_application', ${fieldKey},
          ${JSON.stringify(before)}::jsonb, ${JSON.stringify(after)}::jsonb
        WHERE EXISTS (SELECT 1 FROM changed_menu) OR EXISTS (SELECT 1 FROM changed_toggles)
        RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { ok: false, message: "Tidak ada perubahan — susunan menu dan status modul sudah sesuai template." };
    revalidatePath("/studio/aplikasi");
    revalidatePath(`/app/bidang/${fieldKey}`, "layout");
    revalidatePath("/studio/modul");
    return { ok: true, message: "Susunan menu dan status modul turunan template diterapkan ke instance; perubahan tercatat pada riwayat." };
  } catch {
    console.error("[studio-application-templates] template apply failed");
    return { ok: false, message: "Template belum dapat diterapkan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil." };
  }
}

export async function changeStudioMenuLayout(_previous: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) return { ok: false, message: "Susunan menu hanya untuk administrator platform/organisasi." };
  const fieldKey = teks(form, "field");
  const reason = teks(form, "reason");
  const field = FIELDS_BY_SLUG[fieldKey];
  const urutan = form.getAll("section").map((value) => String(value ?? ""));
  if (!field || !alasanSah(reason)) {
    return { ok: false, message: "Periksa instance tujuan dan alasan (10–1000 karakter)." };
  }
  const visible = fieldVisibleSections(field).map((section) => section.key);
  const permuted = urutan.length === visible.length && new Set(urutan).size === urutan.length && visible.every((key) => urutan.includes(key));
  if (!permuted) {
    return { ok: false, message: "Susunan menu harus memuat setiap seksi bidang tepat satu kali. Muat ulang dan susun kembali." };
  }
  try {
    const sql = getV9Sql();
    const instance = rowsFromResult(await sql`
      SELECT 1 FROM v9.field_applications
      WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
    `);
    if (!instance.length) return { ok: false, message: "Instance tujuan belum terdaftar pada organisasi ini." };
    const beforeMenu = rowsFromResult<{ section_keys: unknown }>(await sql`
      SELECT section_keys FROM v9.application_menu_layouts
      WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
    `);
    const before = { menu_order: Array.isArray(beforeMenu[0]?.section_keys) ? beforeMenu[0].section_keys : null };
    const after = { menu_order: urutan, reason };
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH changed_menu AS (
        INSERT INTO v9.application_menu_layouts (organization_id, field_key, section_keys, updated_by, updated_at)
        SELECT ${identity.organizationId}, ${fieldKey}, ${JSON.stringify(urutan)}::jsonb, ${identity.userId}, clock_timestamp()
        WHERE EXISTS (SELECT 1 FROM v9.field_applications WHERE organization_id = ${identity.organizationId} AND field_key = ${fieldKey})
        ON CONFLICT (organization_id, field_key) DO UPDATE
          SET section_keys = EXCLUDED.section_keys, updated_by = EXCLUDED.updated_by, updated_at = clock_timestamp()
          WHERE v9.application_menu_layouts.section_keys IS DISTINCT FROM EXCLUDED.section_keys
        RETURNING 1
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'studio.application.menu_layout_changed', 'field_application', ${fieldKey},
          ${JSON.stringify(before)}::jsonb, ${JSON.stringify(after)}::jsonb
        WHERE EXISTS (SELECT 1 FROM changed_menu)
        RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { ok: false, message: "Tidak ada perubahan — susunan menu sudah sesuai." };
    revalidatePath("/studio/aplikasi");
    revalidatePath(`/app/bidang/${fieldKey}`, "layout");
    return { ok: true, message: "Susunan menu per instance tersimpan dan tercatat pada riwayat; navigasi bidang mengikuti urutan baru." };
  } catch {
    console.error("[studio-application-templates] menu layout change failed");
    return { ok: false, message: "Susunan menu belum dapat disimpan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil." };
  }
}
