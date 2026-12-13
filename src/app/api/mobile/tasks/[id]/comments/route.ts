import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, getIdentity } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
type Context = { params: Promise<{ id: string }> };

async function authorize(request: Request, context: Context) {
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "");
  if (!bearer) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  const identity = await getIdentity();
  if (!identity) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  const { id: rawId } = await context.params;
  const taskId = String(rawId ?? "").trim();
  if (!UUID.test(taskId)) return { response: fail(400, "Identitas tugas tidak valid.") } as const;
  return { identity, taskId, tokenHash: createHash("sha256").update(bearer[1]).digest("hex") } as const;
}

/** Read the append-only discussion for the assignee and authorized task managers. */
export async function GET(request: Request, context: Context) {
  const auth = await authorize(request, context);
  if ("response" in auth) return auth.response;
  const { identity, taskId, tokenHash } = auth;
  const isMember = can(identity, "member:self");
  const canManageOrganizationTasks = can(identity, "organization:tasks:write");
  const manageableFields = Object.keys(FIELDS_BY_SLUG).filter((fieldKey) => can(identity, `field:${fieldKey}:*`));
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      task_id: string; id: string | null; body: string | null; author: string | null; author_user_id: string | null; created_at: string | null;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), authorized_task AS MATERIALIZED (
        SELECT task.id AS task_id
        FROM v9.field_tasks AS task CROSS JOIN request_context
        WHERE task.id = ${taskId}::uuid AND task.organization_id = ${identity.organizationId}
          AND ((task.assigned_to_user_id = ${identity.userId} AND ${isMember} AND EXISTS (
            SELECT 1 FROM v9.user_accounts AS account
            INNER JOIN v9.people AS person ON person.id = account.person_id
            INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
            WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
              AND membership.organization_id = ${identity.organizationId} AND membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            ))
            OR ${canManageOrganizationTasks}
            OR task.field_key = ANY(${manageableFields}::text[])
          )
      )
      SELECT authorized_task.task_id::text AS task_id,
        comment.id::text AS id, comment.body, comment.author_user_id::text AS author_user_id,
        COALESCE(person.preferred_name, person.full_name, account.email, 'Akun tidak tersedia') AS author,
        comment.created_at::text AS created_at
      FROM authorized_task
      LEFT JOIN LATERAL (
        SELECT item.id, item.author_user_id, item.body, item.created_at
        FROM v9.field_task_comments AS item
        WHERE item.organization_id = ${identity.organizationId} AND item.task_id = authorized_task.task_id
        ORDER BY item.created_at DESC, item.id DESC
        LIMIT 100
      ) AS comment ON true
      LEFT JOIN v9.user_accounts AS account ON account.id = comment.author_user_id
      LEFT JOIN v9.people AS person ON person.id = account.person_id
      ORDER BY comment.created_at ASC NULLS LAST, comment.id ASC NULLS LAST
    `);
    if (!rows.length) return fail(404, "Tugas tidak ditemukan atau tidak ditugaskan kepada akun Anda.");
    return NextResponse.json({ ok: true, comments: rows.filter((row) => row.id).map((row) => ({
      id: row.id, body: row.body, author: row.author, authorUserId: row.author_user_id, createdAt: row.created_at,
    })) }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-task-comments] Read failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Komentar tugas belum dapat dimuat.");
  }
}

/** Add an immutable note to an assigned task within the caller's organization/field scope. */
export async function POST(request: Request, context: Context) {
  const auth = await authorize(request, context);
  if ("response" in auth) return auth.response;
  const { identity, taskId, tokenHash } = auth;
  const isMember = can(identity, "member:self");
  const canManageOrganizationTasks = can(identity, "organization:tasks:write");
  const manageableFields = Object.keys(FIELDS_BY_SLUG).filter((fieldKey) => can(identity, `field:${fieldKey}:*`));
  let body: unknown;
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as { body?: unknown }).body !== "string") {
    return fail(400, "Isi komentar tidak valid.");
  }
  const text = ((body as { body: string }).body).replace(/\r\n?/g, "\n").trim();
  if (!text || text.length > 3000 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) {
    return fail(400, "Komentar harus berisi 1–3.000 karakter teks.");
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; task_id: string; body: string; author: string; author_user_id: string; created_at: string;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), authorized_task AS MATERIALIZED (
        SELECT task.id AS task_id, task.organization_id
        FROM v9.field_tasks AS task CROSS JOIN request_context
        WHERE task.id = ${taskId}::uuid AND task.organization_id = ${identity.organizationId}
          AND ((task.assigned_to_user_id = ${identity.userId} AND ${isMember} AND EXISTS (
            SELECT 1 FROM v9.user_accounts AS account
            INNER JOIN v9.people AS person ON person.id = account.person_id
            INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
            WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
              AND membership.organization_id = ${identity.organizationId} AND membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            ))
            OR ${canManageOrganizationTasks}
            OR task.field_key = ANY(${manageableFields}::text[])
          )
      ), inserted AS (
        INSERT INTO v9.field_task_comments (organization_id, task_id, author_user_id, body)
        SELECT authorized_task.organization_id, authorized_task.task_id, ${identity.userId}, ${text}
        FROM authorized_task
        RETURNING id, organization_id, task_id, author_user_id, body, created_at
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId}, 'member_task.comment.added',
          'field_task', inserted.task_id::text,
          jsonb_build_object('comment_id', inserted.id, 'author_user_id', inserted.author_user_id,
            'body_length', char_length(inserted.body))
        FROM inserted RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.task_id::text AS task_id, inserted.body,
        inserted.author_user_id::text AS author_user_id,
        COALESCE(person.preferred_name, person.full_name, account.email, ${identity.name}) AS author,
        inserted.created_at::text AS created_at
      FROM inserted INNER JOIN audit ON true
      LEFT JOIN v9.user_accounts AS account ON account.id = inserted.author_user_id
      LEFT JOIN v9.people AS person ON person.id = account.person_id
    `);
    if (!rows[0]) return fail(404, "Tugas tidak ditemukan atau keanggotaan aktif tidak tersedia.");
    revalidatePath("/app/anggota/tugas"); revalidatePath("/app/anggota"); revalidatePath("/app/pengurus/tugas");
    return NextResponse.json({ ok: true, comment: {
      id: rows[0].id, taskId: rows[0].task_id, body: rows[0].body, author: rows[0].author,
      authorUserId: rows[0].author_user_id, createdAt: rows[0].created_at,
    }, pesan: "Komentar tugas berhasil ditambahkan." }, { status: 201, headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-task-comments] Add failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Komentar belum dapat disimpan. Coba lagi.");
  }
}
