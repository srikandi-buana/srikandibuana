"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";

/**
 * Pembuat Formulir generik + versi skema. Formulir dimiliki bidang, skemanya
 * ber-Versi (perubahan skema = versi baru; versi terbit tidak dapat diubah),
 * dan setiap jawaban dirujuk ke versi skema yang berlaku saat diisi.
 */

type SkemaItem = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "pilihan" | "centang";
  required: boolean;
  options: string[];
};

const JENIS_ISIAN = new Set(["text", "textarea", "number", "date", "pilihan", "centang"]);

function sectionPath(fieldKey: string): string {
  return `/app/bidang/${fieldKey}/formulir`;
}

function path(fieldKey: string, result: string): string {
  return `${sectionPath(fieldKey)}?result=${result}`;
}

function gagal(fieldKey: string, result: string): never {
  redirect(path(fieldKey, result));
}

function checkFormPermission(
  identity: Awaited<ReturnType<typeof requireIdentity>>,
  fieldKey: string,
): void {
  if (!FIELDS_BY_SLUG[fieldKey]) redirect("/app/bidang");
  if (!can(identity, `field:${fieldKey}:forms:write`)) gagal(fieldKey, "forbidden");
}

function parseSkema(raw: string): SkemaItem[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 30) return null;
  const keys = new Set<string>();
  const items: SkemaItem[] = [];
  for (const entry of parsed) {
    if (typeof entry !== "object" || entry === null) return null;
    const item = entry as Record<string, unknown>;
    const key = String(item.key ?? "");
    const label = String(item.label ?? "").trim();
    const type = String(item.type ?? "");
    const required = item.required === true;
    const options = (Array.isArray(item.options) ? item.options : []).map((o) => String(o).trim());
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key) || keys.has(key)) return null;
    if (label.length < 1 || label.length > 120) return null;
    if (!JENIS_ISIAN.has(type)) return null;
    if (type === "pilihan") {
      if (options.length < 2 || options.length > 20) return null;
      if (options.some((o) => o.length < 1 || o.length > 80)) return null;
      if (new Set(options).size !== options.length) return null;
    } else if (options.length) {
      return null;
    }
    keys.add(key);
    items.push({ key, label, type: type as SkemaItem["type"], required, options });
  }
  return items;
}

function parseJawaban(skema: SkemaItem[], formData: FormData): Record<string, unknown> | null {
  const dikenal = new Set(skema.map((item) => item.key));
  for (const key of formData.keys()) {
    if (key.startsWith("jawaban_") && !dikenal.has(key.slice("jawaban_".length))) return null;
  }
  const answers: Record<string, unknown> = {};
  for (const item of skema) {
    const raw = formData.get(`jawaban_${item.key}`);
    const text = raw === null ? "" : String(raw).trim();
    if (!text) {
      if (item.required) return null;
      continue;
    }
    if (item.type === "text" || item.type === "textarea") {
      if (text.length > 2000) return null;
      answers[item.key] = text;
    } else if (item.type === "number") {
      if (!/^-?\d{1,15}(\.\d{1,4})?$/.test(text)) return null;
      answers[item.key] = text;
    } else if (item.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
      answers[item.key] = text;
    } else if (item.type === "pilihan") {
      if (!item.options.includes(text)) return null;
      answers[item.key] = text;
    } else if (item.type === "centang") {
      answers[item.key] = text === "ya";
    }
  }
  return answers;
}

export async function buatFormulirBidang(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldKey = String(formData.get("field_key") ?? "");
  checkFormPermission(identity, fieldKey);
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  if (title.length < 3 || title.length > 160 || description.length > 1000) gagal(fieldKey, "invalid");

  const sql = getV9Sql();
  const result = rowsFromResult<{ id: string }>(await sql`
    WITH inserted_form AS (
      INSERT INTO v9.field_forms (organization_id, field_key, title, description, status, created_by)
      VALUES (${identity.organizationId}, ${fieldKey}, ${title}, ${description}, 'draft', ${identity.userId})
      RETURNING *
    ), inserted_version AS (
      INSERT INTO v9.field_form_versions (form_id, organization_id, version_no, schema_fields, status, created_by)
      SELECT inserted_form.id, inserted_form.organization_id, 1, '[]'::jsonb, 'draft', ${identity.userId}
      FROM inserted_form
      RETURNING id
    ), audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      SELECT inserted_form.organization_id, ${identity.userId}, 'field_form.created', 'field_form', inserted_form.id,
        '{}'::jsonb, jsonb_build_object('title', inserted_form.title, 'version_no', 1)
      FROM inserted_form RETURNING id
    ) SELECT id::text FROM audit
  `);
  revalidatePath(sectionPath(fieldKey), "layout");
  gagal(fieldKey, result.length ? "created" : "invalid");
}

export async function simpanSkemaFormulir(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldKey = String(formData.get("field_key") ?? "");
  checkFormPermission(identity, fieldKey);
  const formId = String(formData.get("form_id") ?? "");
  const skema = parseSkema(String(formData.get("skema") ?? ""));
  if (!formId || !skema) gagal(fieldKey, "invalid");

  const sql = getV9Sql();
  const formRows = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM v9.field_forms
    WHERE id = ${formId} AND organization_id = ${identity.organizationId} AND field_key = ${fieldKey}
  `);
  if (!formRows.length) gagal(fieldKey, "not-found");
  const versiRows = rowsFromResult<{ id: string; version_no: number; status: string }>(await sql`
    SELECT id, version_no, status FROM v9.field_form_versions
    WHERE form_id = ${formId}
    ORDER BY version_no DESC
    LIMIT 1
  `);
  const terbaru = versiRows[0];
  const skemaJson = JSON.stringify(skema);
  const jumlahIsian = String(skema.length);
  if (terbaru && terbaru.status === "draft") {
    await sql`
      WITH changed AS (
        UPDATE v9.field_form_versions
        SET schema_fields = ${skemaJson}::jsonb
        WHERE id = ${terbaru.id} AND status = 'draft'
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'field_form.schema.updated', 'field_form_version', changed.id,
          '{}'::jsonb, jsonb_build_object('form_id', changed.form_id, 'version_no', changed.version_no, 'field_count', ${jumlahIsian}::text)
        FROM changed RETURNING id
      ) SELECT id::text FROM audit
    `;
  } else {
    await sql`
      WITH inserted AS (
        INSERT INTO v9.field_form_versions (form_id, organization_id, version_no, schema_fields, status, created_by)
        VALUES (${formId}, ${identity.organizationId},
          (SELECT COALESCE(max(version_no), 0) + 1 FROM v9.field_form_versions WHERE form_id = ${formId}),
          ${skemaJson}::jsonb, 'draft', ${identity.userId})
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT inserted.organization_id, ${identity.userId}, 'field_form.schema.updated', 'field_form_version', inserted.id,
          '{}'::jsonb, jsonb_build_object('form_id', inserted.form_id, 'version_no', inserted.version_no, 'field_count', ${jumlahIsian}::text)
        FROM inserted RETURNING id
      ) SELECT id::text FROM audit
    `;
  }
  revalidatePath(sectionPath(fieldKey), "layout");
  gagal(fieldKey, "schema-saved");
}

export async function terbitkanVersiFormulir(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldKey = String(formData.get("field_key") ?? "");
  checkFormPermission(identity, fieldKey);
  const formId = String(formData.get("form_id") ?? "");
  if (!formId) gagal(fieldKey, "invalid");

  const sql = getV9Sql();
  const result = rowsFromResult<{ id: string }>(await sql`
    WITH target AS (
      SELECT versions.id
      FROM v9.field_form_versions AS versions
      INNER JOIN v9.field_forms AS forms
        ON forms.id = versions.form_id
        AND forms.organization_id = versions.organization_id
      WHERE versions.form_id = ${formId}
        AND versions.organization_id = ${identity.organizationId}
        AND versions.status = 'draft'
        AND versions.schema_fields <> '[]'::jsonb
      ORDER BY versions.version_no DESC
      LIMIT 1
      FOR UPDATE OF versions
    ), changed AS (
      UPDATE v9.field_form_versions AS versions
      SET status = 'published', published_at = clock_timestamp()
      FROM target
      WHERE versions.id = target.id AND versions.status = 'draft'
      RETURNING versions.*
    ), audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      SELECT changed.organization_id, ${identity.userId}, 'field_form.version.published', 'field_form_version', changed.id,
        '{}'::jsonb, jsonb_build_object('form_id', changed.form_id, 'version_no', changed.version_no)
      FROM changed RETURNING id
    ) SELECT id::text FROM audit
  `);
  revalidatePath(sectionPath(fieldKey), "layout");
  gagal(fieldKey, result.length ? "published" : "stale");
}

export async function ubahStatusFormulir(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldKey = String(formData.get("field_key") ?? "");
  checkFormPermission(identity, fieldKey);
  const formId = String(formData.get("form_id") ?? "");
  const target = String(formData.get("status") ?? "");
  if (!formId || !["active", "closed"].includes(target)) gagal(fieldKey, "invalid");

  const sql = getV9Sql();
  const result = rowsFromResult<{ id: string }>(await sql`
    WITH published AS (
      SELECT count(*)::int AS total FROM v9.field_form_versions
      WHERE form_id = ${formId} AND organization_id = ${identity.organizationId} AND status = 'published'
    ), changed AS (
      UPDATE v9.field_forms AS forms
      SET status = ${target}, updated_at = clock_timestamp()
      WHERE forms.id = ${formId}
        AND forms.organization_id = ${identity.organizationId}
        AND forms.field_key = ${fieldKey}
        AND (SELECT total FROM published) > 0
        AND forms.status <> ${target}
      RETURNING forms.*
    ), audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      SELECT changed.organization_id, ${identity.userId}, 'field_form.status.changed', 'field_form', changed.id,
        '{}'::jsonb, jsonb_build_object('title', changed.title, 'status', changed.status)
      FROM changed RETURNING id
    ) SELECT id::text FROM audit
  `);
  revalidatePath(sectionPath(fieldKey), "layout");
  gagal(fieldKey, result.length ? "status-changed" : "stale");
}

export async function kirimJawabanFormulir(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldKey = String(formData.get("field_key") ?? "");
  if (!FIELDS_BY_SLUG[fieldKey]) redirect("/app/bidang");
  const formId = String(formData.get("form_id") ?? "");
  if (!formId) gagal(fieldKey, "invalid");

  const sql = getV9Sql();
  const versiRows = rowsFromResult<{ id: string; version_no: number; schema_fields: SkemaItem[] }>(await sql`
    SELECT versions.id, versions.version_no, versions.schema_fields
    FROM v9.field_form_versions AS versions
    INNER JOIN v9.field_forms AS forms
      ON forms.id = versions.form_id
      AND forms.organization_id = versions.organization_id
    WHERE versions.form_id = ${formId}
      AND versions.organization_id = ${identity.organizationId}
      AND forms.field_key = ${fieldKey}
      AND forms.status = 'active'
      AND versions.status = 'published'
    ORDER BY versions.version_no DESC
    LIMIT 1
  `);
  const versi = versiRows[0];
  if (!versi) gagal(fieldKey, "not-found");
  const skema = parseSkema(JSON.stringify(versi.schema_fields)) ?? [];
  const jawaban = parseJawaban(skema, formData);
  if (!jawaban) gagal(fieldKey, "invalid");

  await sql`
    WITH inserted AS (
      INSERT INTO v9.field_form_submissions (organization_id, form_id, version_id, answers, respondent_name, submitted_by)
      VALUES (${identity.organizationId}, ${formId}, ${versi.id}, ${JSON.stringify(jawaban)}::jsonb, ${identity.name}, ${identity.userId})
      RETURNING *
    ), audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      SELECT inserted.organization_id, ${identity.userId}, 'field_form.submitted', 'field_form_submission', inserted.id,
        '{}'::jsonb, jsonb_build_object('form_id', inserted.form_id, 'version_no', ${String(versi.version_no)}::text)
      FROM inserted RETURNING id
    ) SELECT id::text FROM audit
  `;
  revalidatePath(sectionPath(fieldKey), "layout");
  gagal(fieldKey, "submitted");
}
