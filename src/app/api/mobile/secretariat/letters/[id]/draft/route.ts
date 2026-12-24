import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getSecretariatTemplate, type GeneratedDocumentContent } from "@/lib/secretariat-templates";
import { canonicalJson, contentSha256Hex } from "@/lib/document-content-hash";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESTRICTED_ROLES = new Set(["super_admin", "platform_admin", "organization_admin", "chair", "secretary"]);
const TEMPLATE = getSecretariatTemplate("TPL-KEL");
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

function bearer(request: Request) {
  return /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function safeErrorName(error: unknown) {
  return error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError";
}

type SourceRow = {
  id: string;
  organization_id: string;
  updated_at: string;
  reference_no: string;
  number: string | null;
  subject: string;
  counterpart: string;
  letter_date: string;
  assignee_label: string;
  legal_name: string;
  short_name: string;
  address: string | null;
  timezone: string;
};

type DraftRow = SourceRow & {
  document_id: string | null;
  document_reference: string | null;
  document_title: string | null;
  document_number: string | null;
  document_date: string | null;
  owner_label: string | null;
  visibility: "publik" | "internal" | "terbatas" | null;
  document_status: "draft" | "final" | null;
  revision_no: number | null;
  content_json: GeneratedDocumentContent | null;
};

async function authorized(request: Request) {
  const token = bearer(request);
  if (!token) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  const identity = await getIdentity();
  if (!identity) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  if (!can(identity, "secretariat:documents:write")) return { response: fail(403, "Akun ini tidak berwenang menyusun naskah Sekretariat.") } as const;
  return { token, identity } as const;
}

/** Load a tenant-scoped outgoing letter and its latest active generated draft, if any. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Surat keluar tidak ditemukan.");
  const auth = await authorized(request);
  if ("response" in auth) return auth.response;
  const tokenHash = createHash("sha256").update(auth.token).digest("hex");
  try {
    const sql = getV9Sql();
    const row = rowsFromResult<DraftRow>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT letter.id::text AS id, letter.organization_id::text AS organization_id,
        letter.updated_at::text AS updated_at, letter.reference_no, letter.number,
        letter.subject, letter.counterpart, letter.letter_date::text AS letter_date,
        letter.assignee_label, organization.legal_name, organization.short_name,
        organization.address, organization.timezone,
        linked.id::text AS document_id, linked.reference_no AS document_reference,
        linked.title AS document_title, linked.number AS document_number,
        linked.document_date::text AS document_date, linked.owner_label, linked.visibility,
        linked.status AS document_status, latest.revision_no, latest.content_json
      FROM v9.secretariat_letters AS letter
      CROSS JOIN request_context
      INNER JOIN v9.organizations AS organization
        ON organization.id = letter.organization_id AND organization.status = 'active'
      LEFT JOIN LATERAL (
        SELECT document.id, document.reference_no, document.title, document.number,
          document.document_date, document.owner_label, document.visibility, document.status
        FROM v9.secretariat_documents AS document
        WHERE document.organization_id = letter.organization_id
          AND document.source_letter_id = letter.id
          AND document.status <> 'arsip'
        ORDER BY document.created_at DESC
        LIMIT 1
      ) AS linked ON true
      LEFT JOIN LATERAL (
        SELECT generation.revision_no, generation.content_json
        FROM v9.secretariat_document_generations AS generation
        WHERE generation.document_id = linked.id AND generation.template_code = 'TPL-KEL'
        ORDER BY generation.revision_no DESC
        LIMIT 1
      ) AS latest ON true
      WHERE letter.id = ${id}::uuid
        AND letter.organization_id = ${auth.identity.organizationId}
        AND letter.direction = 'keluar'
      LIMIT 1
    `)[0];
    if (!row) return fail(404, "Surat keluar tidak ditemukan di organisasi aktif.");
    if (row.visibility === "publik" || (row.visibility === "terbatas" && !RESTRICTED_ROLES.has(auth.identity.roleKey))) {
      return fail(404, "Naskah tidak ditemukan.");
    }
    if (!TEMPLATE) return fail(503, "Template surat keluar belum tersedia.");
    const defaults: Record<string, string> = { tujuan: row.counterpart, perihal: row.subject };
    const initialValues: Record<string, string> = { ...defaults };
    for (const group of row.content_json?.groups ?? []) {
      for (const field of group.fields) initialValues[field.key] = field.value;
    }
    const distribution = row.content_json?.distribution ?? {
      recipients: row.counterpart,
      channel: "internal_review" as const,
      note: "",
    };
    return NextResponse.json({
      ok: true,
      source: {
        id: row.id, referenceNo: row.reference_no, version: row.updated_at,
        direction: "keluar", number: row.number, subject: row.subject,
        counterpart: row.counterpart, date: row.letter_date, assignee: row.assignee_label,
      },
      template: { code: TEMPLATE.code, name: TEMPLATE.name, purpose: TEMPLATE.purpose,
        category: TEMPLATE.category, documentHeading: TEMPLATE.documentHeading,
        fields: TEMPLATE.fields, sections: TEMPLATE.sections },
      organization: { legalName: row.legal_name, shortName: row.short_name, address: row.address },
      initialValues,
      distribution,
      document: row.document_id && row.revision_no !== null ? {
        id: row.document_id, referenceNo: row.document_reference, title: row.document_title,
        number: row.document_number, date: row.document_date, ownerLabel: row.owner_label,
        visibility: row.visibility, status: row.document_status, revisionNo: Number(row.revision_no),
      } : null,
      capabilities: { generate: true, revise: !!row.document_id && row.revision_no !== null },
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-secretariat-letter-draft] Load failed", safeErrorName(error));
    return fail(503, "Data penyusunan naskah belum dapat dimuat.");
  }
}

/** Create or version an outgoing-letter draft using the existing immutable generator register. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Surat keluar tidak ditemukan.");
  const auth = await authorized(request);
  if ("response" in auth) return auth.response;
  const tokenHash = createHash("sha256").update(auth.token).digest("hex");
  if (!TEMPLATE) return fail(503, "Template surat keluar belum tersedia.");

  let rawBody: string;
  try { rawBody = await request.text(); }
  catch { return fail(400, "Data naskah tidak valid."); }
  if (new TextEncoder().encode(rawBody).byteLength > 50_000) return fail(413, "Data naskah terlalu besar.");
  let body: unknown;
  try { body = JSON.parse(rawBody); }
  catch { return fail(400, "Data naskah tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Data naskah tidak valid.");
  const input = body as Record<string, unknown>;
  const sourceVersion = typeof input.sourceVersion === "string" ? input.sourceVersion.trim() : "";
  const documentId = typeof input.documentId === "string" ? input.documentId.trim() : "";
  const expectedRevision = input.expectedRevision;
  const title = typeof input.title === "string" ? input.title.trim().replace(/\s+/g, " ") : "";
  const number = typeof input.number === "string" ? input.number.trim() : "";
  const documentDate = typeof input.documentDate === "string" ? input.documentDate.trim() : "";
  const ownerLabel = typeof input.ownerLabel === "string" ? input.ownerLabel.trim().replace(/\s+/g, " ") : "";
  const visibility = typeof input.visibility === "string" ? input.visibility.trim() : "internal";
  const rawValues = input.fields;
  const rawDistribution = input.distribution;
  if (!sourceVersion || sourceVersion.length > 64 || !Number.isFinite(Date.parse(sourceVersion)) ||
      (documentId && !UUID.test(documentId)) ||
      (documentId ? !Number.isSafeInteger(expectedRevision) || Number(expectedRevision) < 1 : expectedRevision !== null && expectedRevision !== undefined) ||
      title.length < 3 || title.length > 300 || number.length > 100 || /[\r\n]/.test(number) ||
      !validDate(documentDate) || ownerLabel.length < 2 || ownerLabel.length > 160 ||
      !["internal", "terbatas"].includes(visibility) ||
      (visibility === "terbatas" && !RESTRICTED_ROLES.has(auth.identity.roleKey)) ||
      !rawValues || typeof rawValues !== "object" || Array.isArray(rawValues) ||
      !rawDistribution || typeof rawDistribution !== "object" || Array.isArray(rawDistribution)) {
    return fail(400, "Periksa identitas, klasifikasi, dan sumber naskah.");
  }
  const fieldsInput = rawValues as Record<string, unknown>;
  const distributionInput = rawDistribution as Record<string, unknown>;
  const recipients = typeof distributionInput.recipients === "string" ? distributionInput.recipients.trim() : "";
  const channel = distributionInput.channel;
  const distributionNote = typeof distributionInput.note === "string" ? distributionInput.note.trim() : "";
  if (recipients.length < 3 || recipients.length > 1500 || distributionNote.length > 1500 ||
      (channel !== "internal_review" && channel !== "manual")) {
    return fail(400, "Lengkapi penerima dan rencana penanganan hasil.");
  }

  const values = new Map<string, string>();
  let totalCharacters = title.length + number.length + ownerLabel.length + recipients.length + distributionNote.length;
  for (const field of TEMPLATE.fields) {
    const raw = fieldsInput[field.key];
    if (raw !== undefined && typeof raw !== "string") return fail(400, "Isian template tidak valid.");
    const rawValue = typeof raw === "string" ? raw : "";
    const value = field.type === "textarea" ? rawValue.replace(/\r\n?/g, "\n").trim() : rawValue.trim().replace(/\s+/g, " ");
    if ((field.required && !value) || value.length > field.maxLength || (field.type === "date" && value && !validDate(value))) {
      return fail(400, `Periksa isian ${field.label.toLowerCase()}.`);
    }
    totalCharacters += value.length;
    values.set(field.key, value);
  }
  if (Object.keys(fieldsInput).some((key) => !TEMPLATE.fields.some((field) => field.key === key)) || totalCharacters > 30_000) {
    return fail(400, "Isian naskah memuat data yang tidak dikenal atau terlalu panjang.");
  }

  let source: SourceRow | undefined;
  try {
    const sql = getV9Sql();
    source = rowsFromResult<SourceRow>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT letter.id::text AS id, letter.organization_id::text AS organization_id,
        letter.updated_at::text AS updated_at, letter.reference_no, letter.number,
        letter.subject, letter.counterpart, letter.letter_date::text AS letter_date,
        letter.assignee_label, organization.legal_name, organization.short_name,
        organization.address, organization.timezone
      FROM v9.secretariat_letters AS letter
      CROSS JOIN request_context
      INNER JOIN v9.organizations AS organization ON organization.id = letter.organization_id
      WHERE letter.id = ${id}::uuid AND letter.organization_id = ${auth.identity.organizationId}
        AND letter.direction = 'keluar' AND organization.status = 'active'
      LIMIT 1
    `)[0];
  } catch (error) {
    console.warn("[mobile-secretariat-letter-draft] Source read failed", safeErrorName(error));
    return fail(503, "Data surat sumber belum dapat dimuat.");
  }
  if (!source) return fail(404, "Surat keluar tidak ditemukan di organisasi aktif.");
  if (source.updated_at !== sourceVersion) return fail(409, "Data surat berubah. Muat ulang sebelum menyimpan naskah.");

  const groups = TEMPLATE.sections.map((section) => ({
    title: section.title,
    fields: section.fields.map((key) => {
      const definition = TEMPLATE.fields.find((field) => field.key === key);
      if (!definition) throw new Error(`Template field definition missing: ${key}`);
      return { key: definition.key, label: definition.label, value: values.get(key) ?? "", type: definition.type };
    }).filter((field) => field.value !== ""),
  })).filter((section) => section.fields.length > 0);
  const content: GeneratedDocumentContent = {
    version: 1,
    templateCode: TEMPLATE.code,
    templateName: TEMPLATE.name,
    documentHeading: TEMPLATE.documentHeading,
    title,
    documentNumber: number || null,
    documentDate,
    ownerLabel,
    organization: { legalName: source.legal_name, shortName: source.short_name, address: source.address },
    distribution: { recipients, channel, note: distributionNote },
    groups,
    source: { kind: "letter", id, reference: source.reference_no },
  };
  const contentJson = canonicalJson(content);
  if (Buffer.byteLength(contentJson, "utf8") > 100_000) return fail(413, "Isi naskah terlalu besar.");
  const contentSha256 = contentSha256Hex(content);
  const description = `Dibuat melalui Generator ${TEMPLATE.name}. Periksa isi dan hak penandatangan sebelum difinalkan.`;

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), source AS MATERIALIZED (
        SELECT letter.id, letter.organization_id
        FROM v9.secretariat_letters AS letter
        CROSS JOIN request_context
        WHERE letter.id = ${id}::uuid AND letter.organization_id = ${auth.identity.organizationId}
          AND letter.direction = 'keluar' AND letter.updated_at = ${sourceVersion}::timestamptz
        FOR UPDATE OF letter
      ), organization AS MATERIALIZED (
        SELECT organization.id FROM v9.organizations AS organization
        INNER JOIN source ON source.organization_id = organization.id
        WHERE organization.status = 'active'
      ), linked AS MATERIALIZED (
        SELECT document.id, document.reference_no, document.organization_id, document.title,
          document.number, document.category, document.visibility, document.status,
          latest.revision_no
        FROM v9.secretariat_documents AS document
        INNER JOIN source ON source.id = document.source_letter_id
        LEFT JOIN LATERAL (
          SELECT generation.revision_no FROM v9.secretariat_document_generations AS generation
          WHERE generation.document_id = document.id AND generation.template_code = ${TEMPLATE.code}::text
          ORDER BY generation.revision_no DESC LIMIT 1
        ) AS latest ON true
        WHERE document.organization_id = source.organization_id AND document.status <> 'arsip'
        ORDER BY document.created_at DESC
        LIMIT 1
        FOR UPDATE OF document
      ), new_document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date, owner_label,
          visibility, status, description, source_letter_id, created_by, updated_by
        )
        SELECT organization.id, NULLIF(${number}::text, ''), ${title}::text, ${TEMPLATE.category}::text,
          ${documentDate}::date, ${ownerLabel}::text, ${visibility}::text, 'draft', ${description}::text,
          source.id, ${auth.identity.userId}::uuid, ${auth.identity.userId}::uuid
        FROM source INNER JOIN organization ON organization.id = source.organization_id
        WHERE ${documentId}::text = '' AND NOT EXISTS (SELECT 1 FROM linked)
        RETURNING id, reference_no, organization_id, title, number, category, visibility, status
      ), existing_target AS MATERIALIZED (
        SELECT linked.* FROM linked
        WHERE ${documentId}::text <> '' AND linked.id = NULLIF(${documentId}::text, '')::uuid
          AND linked.revision_no = ${Number(expectedRevision) || 0}::integer
          AND linked.revision_no IS NOT NULL AND linked.visibility <> 'publik'
          AND (linked.visibility <> 'terbatas' OR ${RESTRICTED_ROLES.has(auth.identity.roleKey)}::boolean)
          AND (${visibility}::text <> 'terbatas' OR ${RESTRICTED_ROLES.has(auth.identity.roleKey)}::boolean)
      ), updated_document AS (
        UPDATE v9.secretariat_documents AS document
        SET number = NULLIF(${number}::text, ''), title = ${title}::text,
          category = ${TEMPLATE.category}::text, document_date = ${documentDate}::date,
          owner_label = ${ownerLabel}::text, visibility = ${visibility}::text,
          description = ${description}::text,
          status = CASE WHEN document.status = 'final' THEN 'draft' ELSE document.status END,
          finalized_by = CASE WHEN document.status = 'final' THEN NULL ELSE document.finalized_by END,
          finalized_at = CASE WHEN document.status = 'final' THEN NULL ELSE document.finalized_at END,
          updated_by = ${auth.identity.userId}::uuid, updated_at = now()
        FROM existing_target
        WHERE document.id = existing_target.id
        RETURNING document.id, document.reference_no, document.organization_id,
          document.title, document.number, document.category, document.visibility, document.status
      ), target_document AS (
        SELECT id, reference_no, organization_id, title, number, category, visibility, status,
          'created'::text AS operation FROM new_document
        UNION ALL
        SELECT id, reference_no, organization_id, title, number, category, visibility, status,
          'revised'::text AS operation FROM updated_document
      ), next_revision AS (
        SELECT target_document.*,
          COALESCE(MAX(previous.revision_no), 0) + 1 AS revision_no
        FROM target_document LEFT JOIN v9.secretariat_document_generations AS previous
          ON previous.document_id = target_document.id
        GROUP BY target_document.id, target_document.reference_no, target_document.organization_id,
          target_document.title, target_document.number, target_document.category,
          target_document.visibility, target_document.status, target_document.operation
      ), generation AS (
        INSERT INTO v9.secretariat_document_generations (
          document_id, revision_no, template_code, content_json, content_sha256, created_by
        )
        SELECT id, revision_no, ${TEMPLATE.code}::text, ${contentJson}::jsonb,
          ${contentSha256}::text, ${auth.identity.userId}::uuid FROM next_revision
        RETURNING id, document_id, revision_no
      ), audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT next_revision.organization_id, ${auth.identity.userId}::uuid,
          CASE WHEN next_revision.operation = 'created' THEN 'secretariat_document.generated'
            ELSE 'secretariat_document.content_revision_created' END,
          'secretariat_document', next_revision.id::text,
          CASE WHEN next_revision.operation = 'created' THEN NULL::jsonb ELSE
            (SELECT jsonb_build_object('previous_status', linked.status,
              'previous_title', linked.title, 'previous_number', linked.number)
             FROM linked WHERE linked.id = next_revision.id) END,
          jsonb_build_object('reference_no', next_revision.reference_no,
            'template_code', ${TEMPLATE.code}::text, 'template_name', ${TEMPLATE.name}::text,
            'title', next_revision.title, 'revision_no', generation.revision_no,
            'content_sha256', ${contentSha256}::text, 'status', next_revision.status,
            'source_reference', ${source.reference_no}::text)
        FROM next_revision INNER JOIN generation ON generation.document_id = next_revision.id
        RETURNING id
      )
      SELECT next_revision.id::text AS id, next_revision.reference_no,
        next_revision.revision_no, next_revision.status, next_revision.operation
      FROM next_revision INNER JOIN generation ON generation.document_id = next_revision.id
      INNER JOIN audit ON true
    `;
    const saved = rowsFromResult<{ id: string; reference_no: string; revision_no: number; status: string; operation: "created" | "revised" }>(result)[0];
    if (!saved) return fail(409, "Surat berubah, naskah sudah dibuat, atau revisi tidak lagi terbaru. Muat ulang sebelum menyimpan.");
    return NextResponse.json({ ok: true, document: saved,
      pesan: saved.operation === "created" ? "Draf naskah surat tersimpan di Register Dokumen." : "Revisi naskah tersimpan sebagai versi baru dan kembali berstatus draf." }, { headers: NO_STORE });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "23505") return fail(409, "Nomor dokumen atau sumber surat sudah terdaftar.");
    console.warn("[mobile-secretariat-letter-draft] Save failed", safeErrorName(error));
    return fail(503, "Draf naskah belum dapat disimpan.");
  }
}
