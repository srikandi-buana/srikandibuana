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
  const isMember = can(identity, "member:self");
  const canManageOrganizationTasks = can(identity, "organization:tasks:write");
  const manageableFields = Object.keys(FIELDS_BY_SLUG).filter((fieldKey) => can(identity, `field:${fieldKey}:*`));
  return { identity, taskId, tokenHash: createHash("sha256").update(bearer[1]).digest("hex"), isMember, canManageOrganizationTasks, manageableFields } as const;
}

/** List private task files visible to the assigned member or an authorized task manager. */
export async function GET(request: Request, context: Context) {
  const auth = await authorize(request, context);
  if ("response" in auth) return auth.response;
  const { identity, taskId, tokenHash, isMember, canManageOrganizationTasks, manageableFields } = auth;
  if (!can(identity, "files:read")) return fail(403, "Akses lampiran tugas tidak tersedia untuk akun ini.");
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      task_id: string; link_id: string | null; asset_id: string | null; file_name: string | null;
      mime_type: string | null; size_bytes: number | null; created_at: string | null;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), authorized_task AS MATERIALIZED (
        SELECT task.id AS task_id
        FROM v9.field_tasks AS task CROSS JOIN request_context
        WHERE task.id = ${taskId}::uuid AND task.organization_id = ${identity.organizationId}
          AND (
            (task.assigned_to_user_id = ${identity.userId} AND ${isMember} AND EXISTS (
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
        attachment.id::text AS link_id, asset.id::text AS asset_id, asset.file_name,
        asset.mime_type, asset.size_bytes, attachment.created_at::text AS created_at
      FROM authorized_task
      LEFT JOIN LATERAL (
        SELECT link.id, link.file_asset_id, link.created_at
        FROM v9.field_task_attachments AS link
        WHERE link.organization_id = ${identity.organizationId} AND link.task_id = authorized_task.task_id
        ORDER BY link.created_at DESC, link.id DESC LIMIT 50
      ) AS attachment ON true
      LEFT JOIN v9.file_assets AS asset ON asset.id = attachment.file_asset_id AND asset.status = 'active'
      ORDER BY attachment.created_at DESC NULLS LAST, attachment.id DESC NULLS LAST
    `);
    if (!rows.length) return fail(404, "Tugas tidak ditemukan atau tidak dapat diakses akun ini.");
    return NextResponse.json({ ok: true, attachments: rows.filter((row) => row.asset_id).map((row) => ({
      id: row.link_id, assetId: row.asset_id, fileName: row.file_name, mimeType: row.mime_type,
      sizeBytes: Number(row.size_bytes) || 0, createdAt: row.created_at, downloadPath: `/api/files/${row.asset_id}`,
    })) }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-task-attachments] Read failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Lampiran tugas belum dapat dimuat.");
  }
}

/** Link only an active, self-owned private upload to a task visible to this member/manager. */
export async function POST(request: Request, context: Context) {
  const auth = await authorize(request, context);
  if ("response" in auth) return auth.response;
  const { identity, taskId, tokenHash, isMember, canManageOrganizationTasks, manageableFields } = auth;
  if (!can(identity, "files:upload")) return fail(403, "Akses unggah lampiran tidak tersedia untuk akun ini.");
  let body: unknown;
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }
  const assetId = body && typeof body === "object" && !Array.isArray(body) && typeof (body as { assetId?: unknown }).assetId === "string"
    ? (body as { assetId: string }).assetId.trim() : "";
  if (!UUID.test(assetId)) return fail(400, "Identitas berkas tidak valid.");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; task_id: string; asset_id: string; file_name: string; mime_type: string; size_bytes: number; created_at: string; created: boolean;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), authorized_task AS MATERIALIZED (
        SELECT task.id AS task_id, task.organization_id
        FROM v9.field_tasks AS task CROSS JOIN request_context
        WHERE task.id = ${taskId}::uuid AND task.organization_id = ${identity.organizationId}
          AND (
            (task.assigned_to_user_id = ${identity.userId} AND ${isMember} AND EXISTS (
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
      ), eligible_asset AS MATERIALIZED (
        SELECT asset.id, asset.organization_id, asset.file_name, asset.mime_type, asset.size_bytes
        FROM v9.file_assets AS asset CROSS JOIN request_context
        WHERE asset.id = ${assetId}::uuid AND asset.organization_id = ${identity.organizationId}
          AND asset.uploaded_by = ${identity.userId} AND asset.scope_kind = 'self'
          AND asset.category = 'task_attachment' AND asset.status = 'active'
      ), inserted AS (
        INSERT INTO v9.field_task_attachments (organization_id, task_id, file_asset_id, uploaded_by)
        SELECT authorized_task.organization_id, authorized_task.task_id, eligible_asset.id, ${identity.userId}
        FROM authorized_task CROSS JOIN eligible_asset
        ON CONFLICT (organization_id, task_id, file_asset_id) DO NOTHING
        RETURNING id, organization_id, task_id, file_asset_id, created_at
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${identity.userId}, 'member_task.attachment.added',
          'field_task', inserted.task_id::text,
          jsonb_build_object('attachment_id', inserted.id, 'asset_id', inserted.file_asset_id,
            'file_name', eligible_asset.file_name, 'size_bytes', eligible_asset.size_bytes)
        FROM inserted INNER JOIN eligible_asset ON eligible_asset.id = inserted.file_asset_id
        RETURNING id
      ), linked AS (
        SELECT inserted.id, inserted.task_id, inserted.file_asset_id, eligible_asset.file_name,
          eligible_asset.mime_type, eligible_asset.size_bytes, inserted.created_at, true AS created
        FROM inserted INNER JOIN eligible_asset ON eligible_asset.id = inserted.file_asset_id
        UNION ALL
        SELECT link.id, link.task_id, link.file_asset_id, eligible_asset.file_name,
          eligible_asset.mime_type, eligible_asset.size_bytes, link.created_at, false AS created
        FROM authorized_task
        CROSS JOIN eligible_asset
        INNER JOIN v9.field_task_attachments AS link
          ON link.organization_id = authorized_task.organization_id
          AND link.task_id = authorized_task.task_id AND link.file_asset_id = eligible_asset.id
        WHERE NOT EXISTS (SELECT 1 FROM inserted)
      )
      SELECT linked.id::text AS id, linked.task_id::text AS task_id,
        linked.file_asset_id::text AS asset_id, linked.file_name, linked.mime_type,
        linked.size_bytes, linked.created_at::text AS created_at, linked.created
      FROM linked
    `);
    if (!rows[0]) return fail(409, "Lampiran tidak dapat ditautkan. Pastikan file milik akun ini dan belum pernah ditambahkan.");
    const created = rows[0].created !== false;
    revalidatePath("/app/anggota/tugas"); revalidatePath("/app/anggota"); revalidatePath("/app/pengurus/tugas");
    return NextResponse.json({ ok: true, attachment: {
      id: rows[0].id, taskId: rows[0].task_id, assetId: rows[0].asset_id,
      fileName: rows[0].file_name, mimeType: rows[0].mime_type, sizeBytes: Number(rows[0].size_bytes) || 0,
      createdAt: rows[0].created_at, downloadPath: `/api/files/${rows[0].asset_id}`,
    }, pesan: created ? "Lampiran berhasil ditambahkan." : "Lampiran ini sudah tertaut pada tugas." }, { status: created ? 201 : 200, headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-task-attachments] Add failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Lampiran belum dapat ditambahkan. Coba lagi.");
  }
}
