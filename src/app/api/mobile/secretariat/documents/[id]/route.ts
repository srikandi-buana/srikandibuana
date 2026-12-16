import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CATEGORIES = new Set(["SK", "Laporan", "SOP", "Surat", "Notulen", "Publikasi"]);
const VISIBILITIES = new Set(["publik", "internal", "terbatas"]);
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Dokumen tidak ditemukan.");
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization)?.[1];
  if (!bearer) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "secretariat:documents:write")) return fail(403, "Akun ini tidak berwenang mengubah dokumen.");

  let rawBody: string;
  try { rawBody = await request.text(); }
  catch { return fail(400, "Data perubahan tidak valid."); }
  if (new TextEncoder().encode(rawBody).byteLength > 24_000) return fail(413, "Data perubahan terlalu besar.");
  let body: unknown;
  try { body = JSON.parse(rawBody); }
  catch { return fail(400, "Data perubahan tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Data perubahan tidak valid.");
  const input = body as Record<string, unknown>;
  const action = typeof input.action === "string" ? input.action : "";
  if (!new Set(["update", "finalize", "archive"]).has(action)) return fail(400, "Aksi dokumen tidak dikenali.");

  const number = typeof input.number === "string" ? input.number.trim() : "";
  const title = typeof input.title === "string" ? input.title.trim().replace(/\s+/g, " ") : "";
  const category = typeof input.category === "string" ? input.category.trim() : "";
  const documentDate = typeof input.documentDate === "string" ? input.documentDate.trim() : "";
  const ownerLabel = typeof input.ownerLabel === "string" ? input.ownerLabel.trim() : "";
  const visibility = typeof input.visibility === "string" ? input.visibility.trim() : "internal";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(documentDate) ? new Date(`${documentDate}T00:00:00Z`) : null;
  const validDate = !!date && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === documentDate;
  if (action === "update" && (number.length > 100 || title.length < 3 || title.length > 300 || !CATEGORIES.has(category) ||
      !validDate || ownerLabel.length < 2 || ownerLabel.length > 160 || !VISIBILITIES.has(visibility) || description.length > 4000)) {
    return fail(400, "Metadata dokumen tidak valid.");
  }
  if (action === "update" && visibility === "publik" && !can(identity, "documents:publish")) {
    return fail(403, "Akun ini tidak berwenang mengubah dokumen menjadi publik.");
  }
  const tokenHash = createHash("sha256").update(bearer).digest("hex");

  try {
    const sql = getV9Sql();
    if (action === "update") {
      const result = await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
        ), changed AS (
          UPDATE v9.secretariat_documents AS document
          SET number = NULLIF(${number}, ''), title = ${title}, category = ${category},
            document_date = ${documentDate}::date, owner_label = ${ownerLabel}, visibility = ${visibility},
            description = NULLIF(${description}, ''), updated_by = ${identity.userId}, updated_at = now()
          FROM request_context
          WHERE document.id = ${id} AND document.organization_id = ${identity.organizationId}
            AND document.status = 'draft'
            AND (${visibility} <> 'publik' OR ${can(identity, "documents:publish")})
          RETURNING document.id, document.reference_no, document.organization_id,
            document.title, document.number, document.category, document.visibility
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT organization_id, ${identity.userId}, 'secretariat_document.metadata_updated',
            'secretariat_document', id::text,
            jsonb_build_object('reference_no', reference_no, 'title', title, 'number', number,
              'category', category, 'visibility', visibility)
          FROM changed RETURNING id
        )
        SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
      `;
      if (!rowsFromResult<{ id: string }>(result).length) return fail(409, "Draf tidak ditemukan, sudah berubah, atau terkunci setelah finalisasi.");
      return NextResponse.json({ ok: true, pesan: "Metadata draf diperbarui." }, { headers: NO_STORE });
    }

    if (action === "finalize") {
      const result = await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
        ), changed AS (
          UPDATE v9.secretariat_documents AS document
          SET status = 'final', finalized_by = ${identity.userId}, finalized_at = now(),
            updated_by = ${identity.userId}, updated_at = now()
          FROM request_context
          WHERE document.id = ${id} AND document.organization_id = ${identity.organizationId}
            AND document.status = 'draft'
            AND (document.visibility <> 'publik' OR ${can(identity, "documents:publish")})
            AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_generations AS generation WHERE generation.document_id = document.id)
            AND EXISTS (
              SELECT 1 FROM v9.secretariat_document_files AS file
              LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
              WHERE file.document_id = document.id
                AND (file.asset_id IS NULL OR asset.status = 'active')
            )
          RETURNING document.id, document.reference_no, document.organization_id, document.title, document.visibility
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT organization_id, ${identity.userId}, 'secretariat_document.finalized',
            'secretariat_document', id::text,
            jsonb_build_object('reference_no', reference_no, 'title', title, 'visibility', visibility)
          FROM changed RETURNING id
        )
        SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
      `;
      if (!rowsFromResult<{ id: string }>(result).length) return fail(409, "Dokumen belum siap difinalkan atau tidak tersedia pada organisasi ini.");
      return NextResponse.json({ ok: true, pesan: "Dokumen berhasil difinalkan." }, { headers: NO_STORE });
    }

    const result = await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), changed AS (
        UPDATE v9.secretariat_documents AS document
        SET status = 'arsip', archived_by = ${identity.userId}, archived_at = now(),
          updated_by = ${identity.userId}, updated_at = now()
        FROM request_context
        WHERE document.id = ${id} AND document.organization_id = ${identity.organizationId}
          AND document.status <> 'arsip'
        RETURNING document.id, document.reference_no, document.organization_id, document.title, document.visibility
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${identity.userId}, 'secretariat_document.archived',
          'secretariat_document', id::text,
          jsonb_build_object('reference_no', reference_no, 'title', title, 'visibility', visibility)
        FROM changed RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;
    if (!rowsFromResult<{ id: string }>(result).length) return fail(409, "Dokumen tidak ditemukan atau sudah diarsipkan.");
    return NextResponse.json({ ok: true, pesan: "Dokumen dipindahkan ke arsip." }, { headers: NO_STORE });
  } catch (cause) {
    const code = cause && typeof cause === "object" && "code" in cause && typeof cause.code === "string" ? cause.code : "";
    if (code === "23505") return fail(409, "Nomor dokumen sudah digunakan pada organisasi ini.");
    console.warn("[mobile-secretariat-document-action] Operation failed", cause instanceof Error ? cause.name : "UnknownError");
    return fail(500, "Perubahan dokumen belum dapat disimpan.");
  }
}
