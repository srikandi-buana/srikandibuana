import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const STATUSES = new Set(["semua", "draft", "final", "arsip"]);
const CATEGORIES = new Set(["SK", "Laporan", "SOP", "Surat", "Notulen", "Publikasi"]);
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const VISIBILITIES = new Set(["publik", "internal", "terbatas"]);
const RESTRICTED_DOCUMENT_ROLES = new Set(["super_admin", "organization_admin", "chair", "secretary"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type DocumentRow = {
  id: string;
  reference_no: string;
  number: string | null;
  title: string;
  category: "SK" | "Laporan" | "SOP" | "Surat" | "Notulen" | "Publikasi";
  document_date: string;
  owner_label: string;
  visibility: "publik" | "internal" | "terbatas";
  status: "draft" | "final" | "arsip";
  description: string | null;
  has_generated_content: boolean;
  file_revision: number | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
};

function authenticate(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  return bearer?.[1] ?? null;
}

function validDateOnly(value: string) {
  if (!DATE_ONLY.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Mobile Secretariat register: tenant-scoped reads and auditable draft registration. */
export async function GET(request: Request) {
  const token = authenticate(request);
  if (!token) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "secretariat:read")) return fail(403, "Akses dokumen Sekretariat tidak tersedia untuk akun ini.");

  const params = new URL(request.url).searchParams;
  const rawStatus = params.get("status") ?? "semua";
  const query = (params.get("q") ?? "").trim().slice(0, 100);
  const rawCategory = params.get("category") ?? "semua";
  const dateFrom = params.get("dateFrom") ?? "";
  const dateTo = params.get("dateTo") ?? "";
  const rawLimit = params.get("limit") ?? "50";
  const rawOffset = params.get("offset") ?? "0";
  const limit = Number(rawLimit);
  const offset = Number(rawOffset);
  if (!STATUSES.has(rawStatus) || (rawCategory !== "semua" && !CATEGORIES.has(rawCategory)) ||
      (dateFrom !== "" && !validDateOnly(dateFrom)) || (dateTo !== "" && !validDateOnly(dateTo)) ||
      (dateFrom !== "" && dateTo !== "" && dateFrom > dateTo) ||
      !/^\d{1,3}$/.test(rawLimit) || !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      !/^\d{1,6}$/.test(rawOffset) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100_000) {
    return fail(400, "Filter dokumen tidak valid.");
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<DocumentRow & { total_count: number }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), visible_documents AS MATERIALIZED (
        SELECT document.id::text AS id, document.reference_no, document.number,
          document.title, document.category, document.document_date::text AS document_date,
          document.owner_label, document.visibility, document.status, document.description,
          EXISTS (SELECT 1 FROM v9.secretariat_document_generations AS generation WHERE generation.document_id = document.id) AS has_generated_content,
          latest_file.revision_no AS file_revision, latest_file.file_name, latest_file.mime_type, latest_file.size_bytes
        FROM v9.secretariat_documents AS document
        CROSS JOIN request_context
        LEFT JOIN LATERAL (
          SELECT file.revision_no, file.file_name, file.mime_type, file.size_bytes
          FROM v9.secretariat_document_files AS file
          WHERE file.document_id = document.id
          ORDER BY file.revision_no DESC
          LIMIT 1
        ) AS latest_file ON true
        WHERE document.organization_id = ${identity.organizationId}
          AND (${rawStatus} = 'semua' OR document.status = ${rawStatus})
          AND (${rawCategory} = 'semua' OR document.category = ${rawCategory})
          AND (${dateFrom} = '' OR document.document_date >= NULLIF(${dateFrom}, '')::date)
          AND (${dateTo} = '' OR document.document_date <= NULLIF(${dateTo}, '')::date)
          AND (${query} = '' OR document.title ILIKE ${`%${query}%`}
            OR document.reference_no ILIKE ${`%${query}%`}
            OR COALESCE(document.number, '') ILIKE ${`%${query}%`}
            OR document.category ILIKE ${`%${query}%`})
          AND (document.visibility <> 'terbatas' OR ${RESTRICTED_DOCUMENT_ROLES.has(identity.roleKey)})
      )
      SELECT visible_documents.*, count(*) OVER()::int AS total_count
      FROM visible_documents
      ORDER BY document_date DESC, reference_no DESC
      LIMIT ${limit} OFFSET ${offset}
    `);
    const documents = rows.map((row) => ({
      id: row.id,
      referenceNo: row.reference_no,
      number: row.number,
      title: row.title,
      category: row.category,
      documentDate: row.document_date,
      ownerLabel: row.owner_label,
      visibility: row.visibility,
      status: row.status,
      description: row.description,
      hasGeneratedContent: row.has_generated_content,
      file: row.file_name && row.mime_type ? {
        name: row.file_name,
        revisionNo: Number(row.file_revision) || 1,
        mimeType: row.mime_type,
        sizeBytes: Number(row.size_bytes) || 0,
        downloadPath: `/api/secretariat/documents/${row.id}/file?disposition=inline`,
      } : null,
    }));
    const total = Number(rows[0]?.total_count) || 0;
    return NextResponse.json({
      ok: true,
      documents,
      total,
      page: { offset, limit, hasMore: offset + documents.length < total },
      filter: { status: rawStatus, query, category: rawCategory, dateFrom, dateTo, limit },
      capabilities: {
        read: true,
        register: can(identity, "secretariat:documents:write"),
        edit: can(identity, "secretariat:documents:write"),
        finalize: can(identity, "secretariat:documents:write"),
        archive: can(identity, "secretariat:documents:write"),
      },
    }, { headers: NO_STORE });
  } catch (cause) {
    console.warn("[mobile-secretariat-documents] Load failed", cause instanceof Error ? cause.name : "UnknownError");
    return fail(500, "Register dokumen belum dapat dimuat.");
  }
}

/** Register a new draft with optional private file, audit, and metadata in one database statement. */
export async function POST(request: Request) {
  const token = authenticate(request);
  if (!token) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "secretariat:documents:write")) return fail(403, "Akun ini tidak berwenang mendaftarkan dokumen.");
  let rawBody: string;
  try { rawBody = await request.text(); }
  catch { return fail(400, "Data dokumen tidak valid."); }
  if (new TextEncoder().encode(rawBody).byteLength > 24_000) return fail(413, "Data dokumen terlalu besar.");

  let body: unknown;
  try { body = JSON.parse(rawBody); }
  catch { return fail(400, "Data dokumen tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Data dokumen tidak valid.");
  const input = body as Record<string, unknown>;
  const number = typeof input.number === "string" ? input.number.trim() : "";
  const title = typeof input.title === "string" ? input.title.trim().replace(/\s+/g, " ") : "";
  const category = typeof input.category === "string" ? input.category.trim() : "";
  const documentDate = typeof input.documentDate === "string" ? input.documentDate.trim() : "";
  const ownerLabel = typeof input.ownerLabel === "string" ? input.ownerLabel.trim() : "";
  const visibility = typeof input.visibility === "string" ? input.visibility.trim() : "internal";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const assetId = input.assetId === undefined || input.assetId === null || input.assetId === "" ? null : String(input.assetId);
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(documentDate) ? new Date(`${documentDate}T00:00:00Z`) : null;
  const validDate = !!parsedDate && !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === documentDate;

  if (number.length > 100 || title.length < 3 || title.length > 300 || !CATEGORIES.has(category) || !validDate ||
      ownerLabel.length < 2 || ownerLabel.length > 160 || !VISIBILITIES.has(visibility) || description.length > 4000 ||
      (assetId !== null && !UUID.test(assetId))) {
    return fail(400, "Periksa nomor, judul, kategori, tanggal, penanggung jawab, dan klasifikasi dokumen.");
  }
  if (visibility === "publik" && !can(identity, "documents:publish")) return fail(403, "Akun ini tidak berwenang mendaftarkan dokumen publik.");

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), uploaded_asset AS MATERIALIZED (
        SELECT asset.id, asset.file_name, asset.mime_type, asset.size_bytes, asset.sha256
        FROM v9.file_assets AS asset
        CROSS JOIN request_context
        WHERE asset.id = ${assetId}::uuid
          AND asset.organization_id = ${identity.organizationId}
          AND asset.uploaded_by = ${identity.userId}
          AND asset.category = 'document'
          AND asset.scope_kind = 'organization'
          AND asset.status = 'active'
          AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_files AS used WHERE used.asset_id = asset.id)
      ), inserted_document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date,
          owner_label, visibility, status, description, created_by, updated_by
        )
        SELECT ${identity.organizationId}, NULLIF(${number}, ''), ${title}, ${category}, ${documentDate}::date,
          ${ownerLabel}, ${visibility}, 'draft', NULLIF(${description}, ''), ${identity.userId}, ${identity.userId}
        FROM request_context
        WHERE ${assetId === null} OR EXISTS (SELECT 1 FROM uploaded_asset)
        RETURNING id, reference_no, organization_id, title, number, category, document_date,
          owner_label, visibility, status, description
      ), inserted_file AS (
        INSERT INTO v9.secretariat_document_files (
          document_id, revision_no, file_name, mime_type, size_bytes, sha256, file_data, asset_id, uploaded_by
        )
        SELECT document.id, 1, asset.file_name, asset.mime_type, asset.size_bytes, asset.sha256,
          NULL, asset.id, ${identity.userId}
        FROM inserted_document AS document
        CROSS JOIN uploaded_asset AS asset
        RETURNING document_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT document.organization_id, ${identity.userId}, 'secretariat_document.registered',
          'secretariat_document', document.id::text,
          jsonb_build_object(
            'reference_no', document.reference_no, 'title', document.title, 'number', document.number,
            'category', document.category, 'document_date', document.document_date::text,
            'owner_label', document.owner_label, 'visibility', document.visibility,
            'status', document.status, 'file_attached', EXISTS (SELECT 1 FROM inserted_file)
          )
        FROM inserted_document AS document
        RETURNING id
      )
      SELECT document.id::text AS id, document.reference_no
      FROM inserted_document AS document
      INNER JOIN audit ON true
    `;
    const created = rowsFromResult<{ id: string; reference_no: string }>(result)[0];
    if (!created) return fail(409, "Berkas tidak tersedia, bukan milik akun ini, atau sudah digunakan.");
    return NextResponse.json({ ok: true, document: created, pesan: "Draf dokumen berhasil diregistrasi." }, { status: 201, headers: NO_STORE });
  } catch (cause) {
    const code = cause && typeof cause === "object" && "code" in cause && typeof cause.code === "string" ? cause.code : "";
    if (code === "23505") return fail(409, "Nomor dokumen sudah digunakan pada organisasi ini.");
    console.warn("[mobile-secretariat-documents] Registration failed", cause instanceof Error ? cause.name : "UnknownError");
    return fail(500, "Draf dokumen belum dapat diregistrasi.");
  }
}
