import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentityFromBearer } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { canSignDocument, SIGN_STAGE_ROLE, type DocumentSignStage } from "@/lib/document-endorsement-policy";
import type { GeneratedDocumentContent } from "@/lib/secretariat-templates";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESTRICTED_ROLES = new Set(["super_admin", "platform_admin", "organization_admin", "chair", "secretary"]);
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

function bearer(request: Request) {
  return /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
}
function safeErrorName(error: unknown) {
  return error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError";
}

async function authorize(request: Request) {
  const token = bearer(request);
  if (!token) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  const identity = await getIdentityFromBearer(token, request.headers.get("x-sb-context") ?? undefined);
  if (!identity) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  if (!can(identity, "secretariat:documents:write")) return { response: fail(403, "Akun ini tidak berwenang mengelola pengesahan dokumen.") } as const;
  return { token, identity } as const;
}

async function readDocument(sql: ReturnType<typeof getV9Sql>, id: string, organizationId: string, tokenHash: string) {
  return rowsFromResult<{
    id: string; organization_id: string; version: string; reference_no: string; number: string | null;
    title: string; document_date: string; owner_label: string; visibility: "publik" | "internal" | "terbatas";
    status: "draft" | "final" | "arsip"; finalized_at: string | null;
    generation_id: string; generation_revision: number; template_code: string; content_hash: string;
    content: GeneratedDocumentContent; source_letter_id: string | null;
    file_name: string | null; file_mime: string | null; file_revision: number | null;
    file_size: number | null; file_sha256: string | null;
  }>(await sql`
    WITH request_context AS MATERIALIZED (
      SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
    )
    SELECT document.id::text AS id, document.organization_id::text AS organization_id,
      document.updated_at::text AS version, document.reference_no, document.number,
      document.title, document.document_date::text AS document_date, document.owner_label,
      document.visibility, document.status, document.finalized_at::text AS finalized_at,
      generation.id::text AS generation_id, generation.revision_no AS generation_revision,
      generation.template_code, generation.content_sha256 AS content_hash,
      generation.content_json AS content, document.source_letter_id::text AS source_letter_id,
      latest_file.file_name, latest_file.mime_type AS file_mime,
      latest_file.revision_no AS file_revision, latest_file.size_bytes AS file_size,
      latest_file.sha256 AS file_sha256
    FROM v9.secretariat_documents AS document
    CROSS JOIN request_context
    INNER JOIN LATERAL (
      SELECT id, revision_no, template_code, content_sha256, content_json
      FROM v9.secretariat_document_generations
      WHERE document_id = document.id
      ORDER BY revision_no DESC LIMIT 1
    ) AS generation ON true
    LEFT JOIN LATERAL (
      SELECT file.file_name, file.mime_type, file.revision_no, file.size_bytes, file.sha256
      FROM v9.secretariat_document_files AS file
      LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
      WHERE file.document_id = document.id
        AND file.revision_no = (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest WHERE latest.document_id = file.document_id)
        AND (file.asset_id IS NULL OR asset.status = 'active')
      ORDER BY file.revision_no DESC LIMIT 1
    ) AS latest_file ON true
    WHERE document.id = ${id}::uuid AND document.organization_id = ${organizationId}
      AND document.status <> 'arsip'
      AND document.visibility <> 'publik'
      AND generation.template_code = 'TPL-KEL'
      AND generation.content_json->'source'->>'kind' = 'letter'
    LIMIT 1
  `)[0];
}

function hiddenForRole(visibility: string, roleKey: string) {
  return visibility === "terbatas" && !RESTRICTED_ROLES.has(roleKey);
}

function makeVerificationUrl(token: string) {
  const origin = new URL(process.env.DOCUMENT_VERIFICATION_ORIGIN || "https://srikandibuana.vercel.app");
  if (origin.protocol !== "https:" || origin.username || origin.password) throw new Error("Verification origin must be trusted HTTPS");
  return `${origin.origin}/verifikasi-surat/${token}`;
}

async function activeSigningRoles(sql: ReturnType<typeof getV9Sql>, organizationId: string, userId: string, tokenHash: string) {
  return rowsFromResult<{ role_key: string }>(await sql`
    WITH request_context AS MATERIALIZED (
      SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
    )
    SELECT assignment.role_key FROM v9.role_assignments AS assignment
    CROSS JOIN request_context
    WHERE assignment.organization_id = ${organizationId} AND assignment.user_id = ${userId}
      AND assignment.is_active AND assignment.role_key IN ('chair', 'secretary')
      AND assignment.valid_from <= now()
      AND (assignment.valid_until IS NULL OR assignment.valid_until > now())
  `).map((row) => row.role_key);
}

async function endorsementChain(sql: ReturnType<typeof getV9Sql>, documentId: string, tokenHash: string) {
  return rowsFromResult<{
    id: string; signer_role: "chair" | "secretary"; signer_name: string; signed_at: string;
    generation_id: string; revision_no: number; is_current: boolean;
  }>(await sql`
    WITH request_context AS MATERIALIZED (
      SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
    ), latest_generation AS MATERIALIZED (
      SELECT id, revision_no, content_sha256 FROM v9.secretariat_document_generations
      WHERE document_id = ${documentId}::uuid ORDER BY revision_no DESC LIMIT 1
    ), latest_file AS MATERIALIZED (
      SELECT file.sha256 FROM v9.secretariat_document_files AS file
      LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
      WHERE file.document_id = ${documentId}::uuid
        AND file.revision_no = (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest WHERE latest.document_id = file.document_id)
        AND (file.asset_id IS NULL OR asset.status = 'active')
      ORDER BY file.revision_no DESC LIMIT 1
    )
    SELECT endorsement.id::text AS id, endorsement.signer_role, endorsement.signer_name,
      endorsement.signed_at::text AS signed_at, endorsement.generation_id::text AS generation_id,
      endorsement.revision_no,
      (endorsement.generation_id = latest_generation.id
        AND endorsement.content_sha256 = latest_generation.content_sha256
        AND (endorsement.document_snapshot - 'file_sha256') = jsonb_build_object(
          'number', document.number, 'title', document.title, 'document_date', document.document_date,
          'visibility', document.visibility, 'reference_no', document.reference_no)
        AND (NOT (endorsement.document_snapshot ? 'file_sha256') OR
          endorsement.document_snapshot->>'file_sha256' = btrim(latest_file.sha256))
        AND (endorsement.signer_role <> 'chair' OR
          (document.finalized_by = endorsement.signer_user_id AND document.finalized_at = endorsement.signed_at))) AS is_current
    FROM v9.secretariat_document_endorsements AS endorsement
    INNER JOIN v9.secretariat_documents AS document ON document.id = endorsement.document_id
    CROSS JOIN latest_generation
    CROSS JOIN request_context
    LEFT JOIN latest_file ON true
    WHERE endorsement.document_id = ${documentId}::uuid
    ORDER BY endorsement.signed_at ASC
  `);
}

/** Read-only preview and signer capabilities for one generated outgoing-letter draft. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Dokumen tidak ditemukan.");
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const tokenHash = createHash("sha256").update(auth.token).digest("hex");
  try {
    const sql = getV9Sql();
    const document = await readDocument(sql, id, auth.identity.organizationId, tokenHash);
    if (!document || hiddenForRole(document.visibility, auth.identity.roleKey)) return fail(404, "Dokumen tidak ditemukan.");
    const chain = await endorsementChain(sql, document.id, tokenHash);
    const activeRoles = await activeSigningRoles(sql, auth.identity.organizationId, auth.identity.userId, tokenHash);
    const fileIsReady = document.file_mime === "application/pdf" && !!document.file_sha256;
    const generationSignatures = chain.filter((entry) => entry.generation_id === document.generation_id);
    const secretaryEntries = generationSignatures.filter((entry) => entry.signer_role === "secretary");
    const chairEntries = generationSignatures.filter((entry) => entry.signer_role === "chair");
    const secretaryEntry = [...secretaryEntries].reverse().find((entry) => entry.is_current) ?? secretaryEntries.at(-1);
    const chairEntry = [...chairEntries].reverse().find((entry) => entry.is_current) ?? chairEntries.at(-1);
    const secretaryFileBound = secretaryEntry?.is_current && fileIsReady;
    const maySignCompiler = document.status === "draft" && fileIsReady && !!document.number?.trim() &&
      canSignDocument("penyusun", activeRoles) && !secretaryEntry?.is_current;
    const maySignApprover = document.status === "draft" && fileIsReady && !!document.number?.trim() &&
      canSignDocument("penanggung_jawab", activeRoles) && !!secretaryFileBound && !chairEntry?.is_current;
    const currentFinal = document.status === "final" && !!chairEntry?.is_current && !!secretaryEntry?.is_current;
    let verificationUrl: string | null = null;
    if (currentFinal) {
      const receipt = rowsFromResult<{ verification_token: string }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
        )
        SELECT verification_token FROM v9.secretariat_document_endorsements
        CROSS JOIN request_context
        WHERE document_id = ${id}::uuid AND generation_id = ${document.generation_id}::uuid AND signer_role = 'chair'
        ORDER BY signed_at DESC LIMIT 1
      `)[0];
      if (receipt) verificationUrl = makeVerificationUrl(receipt.verification_token);
    }
    return NextResponse.json({
      ok: true,
      document: {
        id: document.id, referenceNo: document.reference_no, number: document.number,
        title: document.title, date: document.document_date, ownerLabel: document.owner_label,
        visibility: document.visibility, status: document.status, version: document.version,
        generationId: document.generation_id, generationRevision: Number(document.generation_revision),
        templateCode: document.template_code, contentHash: document.content_hash,
        content: document.content, file: document.file_name && document.file_mime ? {
          name: document.file_name, mimeType: document.file_mime,
          revisionNo: Number(document.file_revision), sizeBytes: Number(document.file_size),
          sha256: document.file_sha256?.trim() ?? "",
          downloadPath: `/api/secretariat/documents/${id}/file?disposition=inline`,
        } : null,
      },
      chain: chain.map((entry) => ({
        id: entry.id, role: entry.signer_role, roleLabel: entry.signer_role === "secretary" ? "Sekretaris" : "Ketua",
        stageLabel: entry.signer_role === "secretary" ? "Penyusun" : "Penanggung Jawab",
        name: entry.signer_name, signedAt: entry.signed_at,
        generationId: entry.generation_id, revisionNo: Number(entry.revision_no), isCurrent: entry.is_current,
      })),
      capabilities: {
        upload: can(auth.identity, "secretariat:documents:write"),
        print: true, signCompiler: maySignCompiler, signApprover: maySignApprover,
        final: currentFinal, verificationUrl,
      },
      notice: "Simpan PDF lalu unggah salinan yang akan disahkan. Penandatangan Sekretaris dan Ketua harus memiliki penugasan peran aktif; izin administratif saja tidak cukup.",
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-document-finalization] Load failed", safeErrorName(error));
    return fail(503, "Data pemeriksaan dokumen belum dapat dimuat.");
  }
}

/** Issue a one-use print grant or apply the existing two-stage role-based endorsement policy. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Dokumen tidak ditemukan.");
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 2_000) return fail(413, "Permintaan terlalu besar.");
    body = JSON.parse(raw);
  } catch { return fail(400, "Permintaan tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Permintaan tidak valid.");
  const input = body as Record<string, unknown>;
  const action = typeof input.action === "string" ? input.action : "";
  const tokenHash = createHash("sha256").update(auth.token).digest("hex");

  if (action === "print") {
    const printToken = randomBytes(32).toString("hex");
    const printHash = createHash("sha256").update(printToken).digest("hex");
    try {
      const sql = getV9Sql();
      const result = rowsFromResult<{ generation_id: string }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
        ), target AS MATERIALIZED (
          SELECT document.id, document.organization_id, generation.id AS generation_id,
            latest_file.revision_no AS file_revision, latest_file.sha256 AS file_sha256
          FROM v9.secretariat_documents AS document
          INNER JOIN LATERAL (
            SELECT id, template_code, content_json FROM v9.secretariat_document_generations
            WHERE document_id = document.id ORDER BY revision_no DESC LIMIT 1
          ) AS generation ON generation.template_code = 'TPL-KEL'
            AND generation.content_json->'source'->>'kind' = 'letter'
          LEFT JOIN LATERAL (SELECT file.revision_no, file.sha256 FROM v9.secretariat_document_files AS file
            WHERE file.document_id = document.id ORDER BY file.revision_no DESC LIMIT 1) AS latest_file ON true
          CROSS JOIN request_context
          WHERE document.id = ${id}::uuid AND document.organization_id = ${auth.identity.organizationId}
            AND document.status <> 'arsip' AND document.visibility <> 'publik'
            AND (${RESTRICTED_ROLES.has(auth.identity.roleKey)}::boolean OR document.visibility <> 'terbatas')
          LIMIT 1
          FOR UPDATE OF document
        ), inserted AS (
          INSERT INTO v9.secretariat_document_print_grants
            (token_hash, organization_id, document_id, generation_id, file_revision, file_sha256, created_by, expires_at)
          SELECT ${printHash}::char(64), target.organization_id, target.id, target.generation_id,
            target.file_revision, target.file_sha256, ${auth.identity.userId}::uuid, now() + interval '5 minutes'
          FROM target
          RETURNING organization_id, document_id, generation_id, file_revision, file_sha256
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT organization_id, ${auth.identity.userId}::uuid, 'secretariat_document.print_view_issued',
            'secretariat_document', document_id::text,
            jsonb_build_object('generation_id', generation_id, 'expires_in_seconds', 300)
          FROM inserted RETURNING id
        )
        SELECT inserted.generation_id::text AS generation_id FROM inserted INNER JOIN audit ON true
      `);
      if (!result.length) return fail(404, "Dokumen tidak ditemukan.");
      const appOrigin = new URL(process.env.APP_URL || "https://srikandibuana.vercel.app");
      if (appOrigin.protocol !== "https:" || appOrigin.username || appOrigin.password) throw new Error("Print origin must be trusted HTTPS");
      const printUrl = new URL(`/api/mobile/secretariat/documents/${id}/print?token=${printToken}`, appOrigin.origin).toString();
      return NextResponse.json({ ok: true, url: printUrl, expiresInSeconds: 300,
        pesan: "Tautan pratinjau cetak berlaku lima menit dan hanya dapat dibuka satu kali." }, { headers: NO_STORE });
    } catch (error) {
      console.warn("[mobile-document-finalization] Print grant failed", safeErrorName(error));
      return fail(503, "Tautan cetak belum dapat dibuat.");
    }
  }

  if (action !== "sign") return fail(400, "Aksi pengesahan tidak dikenali.");
  const stage = input.stage;
  if ((stage !== "penyusun" && stage !== "penanggung_jawab") || input.confirm !== true ||
      typeof input.version !== "string" || !input.version.trim() || input.version.length > 64 ||
      !Number.isFinite(Date.parse(input.version)) || typeof input.generationId !== "string" || !UUID.test(input.generationId)) {
    return fail(400, "Persetujuan, versi dokumen, atau tahap tanda tangan tidak valid.");
  }
  const signStage = stage as DocumentSignStage;
  const signerRole = SIGN_STAGE_ROLE[signStage];
  const sql = getV9Sql();
  const activeRoles = await activeSigningRoles(sql, auth.identity.organizationId, auth.identity.userId, tokenHash);
  if (!canSignDocument(signStage, activeRoles)) return fail(403, "Penugasan peran aktif tidak memberikan wewenang tanda tangan pada tahap ini.");
  const verificationToken = randomBytes(32).toString("hex");
  try {
    makeVerificationUrl(verificationToken);
    const sql = getV9Sql();
    const result = signStage === "penyusun" ? await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), locked AS MATERIALIZED (
        SELECT document.* FROM v9.secretariat_documents AS document
        CROSS JOIN request_context
        WHERE document.id = ${id}::uuid AND document.organization_id = ${auth.identity.organizationId}
          AND document.updated_at = ${input.version}::timestamptz AND document.status = 'draft'
          AND document.visibility <> 'publik' AND NULLIF(btrim(document.number), '') IS NOT NULL
          AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = document.organization_id AND status = 'active')
          AND EXISTS (SELECT 1 FROM v9.role_assignments WHERE organization_id = document.organization_id
            AND user_id = ${auth.identity.userId} AND role_key = 'secretary' AND is_active)
          AND EXISTS (SELECT 1 FROM v9.secretariat_letters AS letter
            WHERE letter.id = document.source_letter_id AND letter.organization_id = document.organization_id
              AND letter.direction = 'keluar')
        FOR UPDATE OF document
      ), eligible AS MATERIALIZED (
        SELECT locked.id, generation.id AS generation_id, generation.revision_no,
          generation.content_sha256, file.sha256 AS file_sha256
        FROM locked
        JOIN LATERAL (SELECT id, revision_no, content_sha256 FROM v9.secretariat_document_generations
          WHERE document_id = locked.id ORDER BY revision_no DESC LIMIT 1) AS generation
          ON generation.id = ${input.generationId}::uuid
        JOIN LATERAL (SELECT file.sha256, file.mime_type FROM v9.secretariat_document_files AS file
          LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
          WHERE file.document_id = locked.id AND file.mime_type = 'application/pdf'
            AND file.revision_no = (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest WHERE latest.document_id = file.document_id)
            AND (file.asset_id IS NULL OR asset.status = 'active')
          ORDER BY file.revision_no DESC LIMIT 1) AS file ON true
        WHERE NOT EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS prior
          WHERE prior.document_id = locked.id AND prior.generation_id = generation.id AND prior.signer_role = 'secretary'
            AND prior.document_snapshot->>'file_sha256' = btrim(file.sha256))
      ), receipt AS (
        INSERT INTO v9.secretariat_document_endorsements
          (organization_id, document_id, generation_id, revision_no, content_sha256, verification_token,
            signer_user_id, signer_name, signer_role, letter_kind, signed_at, document_snapshot)
        SELECT locked.organization_id, locked.id, eligible.generation_id, eligible.revision_no,
          eligible.content_sha256, ${verificationToken}, ${auth.identity.userId}, ${auth.identity.name},
          'secretary', 'routine', clock_timestamp(),
          jsonb_build_object('number', locked.number, 'title', locked.title, 'document_date', locked.document_date,
            'visibility', locked.visibility, 'reference_no', locked.reference_no, 'file_sha256', btrim(eligible.file_sha256))
        FROM eligible JOIN locked ON locked.id = eligible.id
        RETURNING id, generation_id, revision_no, content_sha256, verification_token, signed_at
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${auth.identity.organizationId}::uuid, ${auth.identity.userId}::uuid,
          'secretariat_document.compiled', 'secretariat_document', ${id}::text,
          jsonb_build_object('endorsement_id', receipt.id, 'generation_id', receipt.generation_id,
            'revision_no', receipt.revision_no, 'content_sha256', receipt.content_sha256,
            'signer_role', 'secretary', 'letter_kind', 'routine', 'stage', 'penyusun')
        FROM receipt RETURNING id
      ) SELECT receipt.id, receipt.generation_id::text AS generation_id, receipt.revision_no,
        receipt.content_sha256, receipt.verification_token, receipt.signed_at::text AS signed_at
        FROM receipt INNER JOIN audit ON true
    ` : await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), locked AS MATERIALIZED (
        SELECT document.* FROM v9.secretariat_documents AS document
        CROSS JOIN request_context
        WHERE document.id = ${id}::uuid AND document.organization_id = ${auth.identity.organizationId}
          AND document.updated_at = ${input.version}::timestamptz AND document.status = 'draft'
          AND document.visibility <> 'publik' AND NULLIF(btrim(document.number), '') IS NOT NULL
          AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = document.organization_id AND status = 'active')
          AND EXISTS (SELECT 1 FROM v9.role_assignments WHERE organization_id = document.organization_id
            AND user_id = ${auth.identity.userId} AND role_key = 'chair' AND is_active)
          AND EXISTS (SELECT 1 FROM v9.secretariat_letters AS letter
            WHERE letter.id = document.source_letter_id AND letter.organization_id = document.organization_id
              AND letter.direction = 'keluar')
        FOR UPDATE OF document
      ), eligible AS MATERIALIZED (
        SELECT locked.id, generation.id AS generation_id, generation.revision_no,
          generation.content_sha256, file.sha256 AS file_sha256
        FROM locked
        JOIN LATERAL (SELECT id, revision_no, content_sha256 FROM v9.secretariat_document_generations
          WHERE document_id = locked.id ORDER BY revision_no DESC LIMIT 1) AS generation
          ON generation.id = ${input.generationId}::uuid
        JOIN LATERAL (SELECT file.sha256, file.mime_type FROM v9.secretariat_document_files AS file
          LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
          WHERE file.document_id = locked.id AND file.mime_type = 'application/pdf'
            AND file.revision_no = (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest WHERE latest.document_id = file.document_id)
            AND (file.asset_id IS NULL OR asset.status = 'active')
          ORDER BY file.revision_no DESC LIMIT 1) AS file ON true
        WHERE EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS compiler
          WHERE compiler.document_id = locked.id AND compiler.generation_id = generation.id
            AND compiler.signer_role = 'secretary'
            AND compiler.document_snapshot->>'file_sha256' = btrim(file.sha256))
          AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS prior
            WHERE prior.document_id = locked.id AND prior.generation_id = generation.id AND prior.signer_role = 'chair'
              AND prior.document_snapshot->>'file_sha256' = btrim(file.sha256))
      ), approved AS (
        UPDATE v9.secretariat_documents AS document
        SET status = 'final', finalized_by = ${auth.identity.userId}, finalized_at = clock_timestamp(),
          updated_by = ${auth.identity.userId}, updated_at = clock_timestamp()
        FROM eligible WHERE document.id = eligible.id
        RETURNING document.*
      ), receipt AS (
        INSERT INTO v9.secretariat_document_endorsements
          (organization_id, document_id, generation_id, revision_no, content_sha256, verification_token,
            signer_user_id, signer_name, signer_role, letter_kind, signed_at, document_snapshot)
        SELECT approved.organization_id, approved.id, eligible.generation_id, eligible.revision_no,
          eligible.content_sha256, ${verificationToken}, ${auth.identity.userId}, ${auth.identity.name},
          'chair', 'routine', approved.finalized_at,
          jsonb_build_object('number', approved.number, 'title', approved.title,
            'document_date', approved.document_date, 'visibility', approved.visibility,
            'reference_no', approved.reference_no, 'file_sha256', btrim(eligible.file_sha256))
        FROM approved JOIN eligible ON eligible.id = approved.id
        RETURNING id, generation_id, revision_no, content_sha256, verification_token, signed_at
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${auth.identity.organizationId}::uuid, ${auth.identity.userId}::uuid,
          'secretariat_document.endorsed', 'secretariat_document', ${id}::text,
          jsonb_build_object('endorsement_id', receipt.id, 'generation_id', receipt.generation_id,
            'revision_no', receipt.revision_no, 'content_sha256', receipt.content_sha256,
            'signer_role', 'chair', 'letter_kind', 'routine', 'stage', 'penanggung_jawab')
        FROM receipt RETURNING id
      ) SELECT receipt.id, receipt.generation_id::text AS generation_id, receipt.revision_no,
        receipt.content_sha256, receipt.verification_token, receipt.signed_at::text AS signed_at
        FROM receipt INNER JOIN audit ON true
    `;
    const receipt = rowsFromResult<{ id: string; generation_id: string; revision_no: number; content_sha256: string; verification_token: string; signed_at: string }>(result)[0];
    if (!receipt) return fail(409, "Dokumen, PDF, versi, atau tahap pengesahan berubah. Muat ulang dan periksa ulang sebelum mencoba.");
    const verificationUrl = signStage === "penanggung_jawab" ? makeVerificationUrl(receipt.verification_token) : null;
    return NextResponse.json({ ok: true, stage: signStage, signedAt: receipt.signed_at,
      verificationUrl, pesan: signStage === "penyusun"
        ? "Tanda tangan digital Penyusun tercatat. Ketua dapat melanjutkan setelah memeriksa dokumen dan berkas PDF yang sama."
        : "Dokumen difinalkan oleh Penanggung Jawab. QR verifikasi berlaku untuk isi, revisi, dan berkas PDF terlampir ini." }, { headers: NO_STORE });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "23505") return fail(409, "Tahap tanda tangan ini sudah tercatat untuk revisi tersebut.");
    console.warn("[mobile-document-finalization] Sign failed", safeErrorName(error));
    return fail(503, "Pengesahan belum dapat disimpan.");
  }
}
