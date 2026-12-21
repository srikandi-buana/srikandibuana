import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, getIdentityFromBearer } from "@/lib/session";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RESTRICTED_ROLES = new Set(["super_admin", "platform_admin", "organization_admin", "chair", "secretary"]);
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

async function authFor(request: Request) {
  const token = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  const identity = await getIdentityFromBearer(token, request.headers.get("x-sb-context") ?? undefined);
  if (!identity) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  if (!can(identity, "secretariat:documents:write")) return { response: fail(403, "Akun ini tidak berwenang mencatat tindak lanjut.") } as const;
  return { identity, tokenHash: createHash("sha256").update(token).digest("hex") } as const;
}
function safeErrorName(error: unknown) {
  return error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError";
}

/** Handover is an internal follow-up log only, never proof of dispatch, delivery, or receipt. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Dokumen tidak ditemukan.");
  const auth = await authFor(request);
  if ("response" in auth) return auth.response;
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; action: string; status: string; recipient: string | null; method: string | null;
      planned_at: string | null; completed_at: string | null; note: string | null; actor_name: string; created_at: string;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      ), target AS MATERIALIZED (
        SELECT document.id FROM v9.secretariat_documents AS document
        CROSS JOIN request_context
        WHERE document.id = ${id}::uuid AND document.organization_id = ${auth.identity.organizationId}
          AND document.status <> 'arsip' AND document.visibility <> 'publik'
          AND (document.visibility <> 'terbatas' OR ${RESTRICTED_ROLES.has(auth.identity.roleKey)})
        LIMIT 1
      )
      SELECT log.id::text AS id, log.action, log.status, log.recipient, log.method,
        log.planned_at::text AS planned_at, log.completed_at::text AS completed_at,
        log.note, COALESCE(person.full_name, account.email) AS actor_name, log.created_at::text AS created_at
      FROM v9.secretariat_document_handover_logs AS log
      INNER JOIN target ON target.id = log.document_id
      INNER JOIN v9.user_accounts AS account ON account.id = log.actor_user_id
      LEFT JOIN v9.people AS person ON person.id = account.person_id
      ORDER BY log.created_at DESC LIMIT 50
    `);
    return NextResponse.json({ ok: true, logs: rows.map((row) => ({
      id: row.id, action: row.action, status: row.status, recipient: row.recipient,
      method: row.method, plannedAt: row.planned_at, completedAt: row.completed_at,
      note: row.note, actorName: row.actor_name, createdAt: row.created_at,
    })), notice: "Catatan ini hanya tindak lanjut internal; bukan bukti pengiriman, penerimaan, atau tanda terima surat." }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-document-handover] Load failed", safeErrorName(error));
    return fail(503, "Riwayat tindak lanjut belum dapat dimuat.");
  }
}

/** Record a plan or internal follow-up. It does not claim the letter was delivered. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Dokumen tidak ditemukan.");
  const auth = await authFor(request);
  if ("response" in auth) return auth.response;
  let raw: string;
  try { raw = await request.text(); } catch { return fail(400, "Permintaan tidak valid."); }
  if (new TextEncoder().encode(raw).byteLength > 4_000) return fail(413, "Permintaan terlalu besar.");
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return fail(400, "Permintaan tidak valid."); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail(400, "Permintaan tidak valid.");
  const body = input as Record<string, unknown>;
  const action = body.action;
  const recipient = typeof body.recipient === "string" ? body.recipient.trim() : "";
  const method = body.method;
  const note = typeof body.note === "string" ? body.note.trim() : "";
  const dateValue = body.date;
  if (action !== "planned" && action !== "follow_up") return fail(400, "Pilih rencana penyerahan atau tindak lanjut internal.");
  if (!recipient || recipient.length > 300) return fail(400, "Tujuan atau kontak internal wajib diisi.");
  if (!['manual', 'courier', 'internal'].includes(String(method))) return fail(400, "Metode tindak lanjut tidak valid.");
  if (note.length > 1000) return fail(400, "Catatan terlalu panjang (maksimal 1000 karakter).");
  if (typeof dateValue !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?$/.test(dateValue) || !Number.isFinite(Date.parse(dateValue))) {
    return fail(400, "Tanggal atau waktu tidak valid.");
  }
  const date = new Date(dateValue.length === 10 ? `${dateValue}T12:00:00.000Z` : dateValue);
  const sql = getV9Sql();
  const doneAt = new Date().toISOString();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      ), target AS MATERIALIZED (
        SELECT document.id, document.organization_id FROM v9.secretariat_documents AS document
        CROSS JOIN request_context
        WHERE document.id = ${id}::uuid AND document.organization_id = ${auth.identity.organizationId}
          AND document.status = 'final' AND document.visibility <> 'publik'
          AND (document.visibility <> 'terbatas' OR ${RESTRICTED_ROLES.has(auth.identity.roleKey)})
          AND EXISTS (SELECT 1 FROM v9.secretariat_document_generations AS generation
            WHERE generation.document_id = document.id AND generation.template_code = 'TPL-KEL'
              AND generation.content_json->'source'->>'kind' = 'letter')
          AND EXISTS (SELECT 1 FROM v9.secretariat_document_generations AS generation
            INNER JOIN v9.secretariat_document_endorsements AS compiler
              ON compiler.document_id = document.id AND compiler.generation_id = generation.id
              AND compiler.signer_role = 'secretary' AND compiler.content_sha256 = generation.content_sha256
            INNER JOIN v9.secretariat_document_endorsements AS approver
              ON approver.document_id = document.id AND approver.generation_id = generation.id
              AND approver.signer_role = 'chair' AND approver.content_sha256 = generation.content_sha256
              AND approver.signed_at > compiler.signed_at
              AND document.finalized_by = approver.signer_user_id AND document.finalized_at = approver.signed_at
            INNER JOIN LATERAL (SELECT file.sha256 FROM v9.secretariat_document_files AS file
              LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
              WHERE file.document_id = document.id
                AND file.revision_no = (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest WHERE latest.document_id = file.document_id)
                AND (file.asset_id IS NULL OR asset.status = 'active')
              ORDER BY file.revision_no DESC LIMIT 1) AS latest_file ON true
            WHERE generation.document_id = document.id
              AND generation.id = (SELECT latest.id FROM v9.secretariat_document_generations AS latest
                WHERE latest.document_id = document.id ORDER BY latest.revision_no DESC LIMIT 1)
              AND compiler.document_snapshot->>'file_sha256' = btrim(latest_file.sha256)
              AND approver.document_snapshot->>'file_sha256' = btrim(latest_file.sha256)
              AND (compiler.document_snapshot - 'file_sha256') = jsonb_build_object(
                'number', document.number, 'title', document.title, 'document_date', document.document_date,
                'visibility', document.visibility, 'reference_no', document.reference_no)
              AND (approver.document_snapshot - 'file_sha256') = jsonb_build_object(
                'number', document.number, 'title', document.title, 'document_date', document.document_date,
                'visibility', document.visibility, 'reference_no', document.reference_no))
        LIMIT 1
        FOR UPDATE OF document
      ), inserted AS (
        INSERT INTO v9.secretariat_document_handover_logs
          (organization_id, document_id, actor_user_id, action, status, recipient, method, planned_at, completed_at, note)
        SELECT target.organization_id, target.id, ${auth.identity.userId}::uuid,
          ${action}, ${action === "planned" ? "planned" : "follow_up"}, ${recipient}, ${method},
          ${action === "planned" ? date.toISOString() : null}::timestamptz,
          ${action === "follow_up" ? date.toISOString() : null}::timestamptz, NULLIF(${note}, '')
        FROM target RETURNING id, organization_id, document_id, action, status, recipient, method, planned_at, completed_at
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${auth.identity.userId}::uuid,
          'secretariat_document.handover_follow_up_logged', 'secretariat_document', inserted.document_id::text,
          jsonb_build_object('handover_log_id', inserted.id, 'action', inserted.action,
            'status', inserted.status, 'recipient', inserted.recipient, 'method', inserted.method,
            'planned_at', inserted.planned_at, 'completed_at', inserted.completed_at,
            'is_proof_of_delivery', false)
        FROM inserted RETURNING id
      ) SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `);
    if (!rows.length) return fail(409, "Hanya surat keluar final yang dapat dicatat untuk tindak lanjut.");
    // Notifikasi serah-terima (V10 §6.4-4): kabari pihak yang bertanggung jawab atas
    // surat final (finalized_by) — bukan pelaku sendiri. Sumber kejadian = baris log
    // handover yang baru saja tertulis (norma D8: setiap notifikasi punya baris pemicu).
    // Fire-and-forget: kegagalan push tidak menggagalkan pencatatan (langkah-41).
    void (async () => {
      try {
        const detail = rowsFromResult<{ finalized_by: string | null }>(await sql`
          SELECT finalized_by FROM v9.secretariat_documents WHERE id = ${id}::uuid LIMIT 1
        `);
        const penerima = detail[0]?.finalized_by;
        if (!penerima || penerima === auth.identity.userId) return;
        const { kirimNotifikasi } = await import("@/lib/notifikasi");
        await kirimNotifikasi({
          userId: penerima,
          organizationId: auth.identity.organizationId,
          kind: "secretariat_document.handover",
          judul: "Tindak lanjut dokumen · Srikandi Buana",
          isi: `${auth.identity.name || "Pengurus"} mencatat ${action === "planned" ? "rencana penyerahan" : "tindak lanjut"} untuk tujuan ${recipient}`.slice(0, 180),
          url: "/app/sekretariat/dokumen",
          routeMobile: "/notifications",
        });
      } catch { /* push tidak pernah menggagalkan aksi */ }
    })();
    return NextResponse.json({ ok: true, id: rows[0].id,
      pesan: action === "planned"
        ? "Rencana tindak lanjut internal tercatat. Ini bukan bukti surat sudah diserahkan atau diterima."
        : "Tindak lanjut internal tercatat. Sistem tidak mengirim surat dan catatan ini bukan bukti penerimaan." }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-document-handover] Save failed", safeErrorName(error));
    return fail(503, "Tindak lanjut belum dapat dicatat.");
  }
}
