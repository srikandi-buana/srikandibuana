import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getTaskNotifications, notificationTaskScope } from "@/lib/notifications";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const validBearer = (request: Request) => /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "");

/** Mobile task inbox mirrors web visibility and server-side read receipts. */
export async function GET(request: Request) {
  if (!validBearer(request)) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const scope = notificationTaskScope(identity);
  if (!scope.allowed) return fail(403, "Kotak notifikasi tugas tidak tersedia untuk akun ini.");
  try {
    const notifications = await getTaskNotifications(identity);
    return NextResponse.json({ ok: true, notifications, unread: notifications.filter((item) => !item.read_at).length }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-notifications] Load failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Kotak notifikasi tugas belum dapat dimuat.");
  }
}

export async function POST(request: Request) {
  if (!validBearer(request)) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const scope = notificationTaskScope(identity);
  if (!scope.allowed) return fail(403, "Status baca tidak tersedia untuk akun ini.");

  let body: { taskId?: unknown };
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }
  const id = typeof body.taskId === "string" ? body.taskId.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return fail(400, "Identitas notifikasi tidak valid.");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ task_id: string }>(await sql`
      WITH receipt AS (
        INSERT INTO v9.task_notification_reads (organization_id, user_id, task_id)
        SELECT task.organization_id, ${identity.userId}, task.id
        FROM v9.field_tasks AS task
        WHERE task.id = ${id}::uuid AND task.organization_id = ${identity.organizationId}
          AND task.assigned_to_user_id = ${identity.userId}
          AND task.status IN ('belum', 'proses')
          AND (${scope.organization} OR task.field_key = ${scope.field} OR ${can(identity, "member:self")})
        ON CONFLICT (organization_id, user_id, task_id) DO NOTHING
        RETURNING task_id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id)
        SELECT organization_id, ${identity.userId}, 'notification.read', 'field_task', task_id::text
        FROM receipt RETURNING id
      ) SELECT receipt.task_id::text AS task_id FROM receipt INNER JOIN audit ON true
    `);
    if (!rows[0]) return fail(409, "Tugas tidak lagi tersedia atau notifikasi sudah ditandai dibaca.");
    revalidatePath("/app/notifikasi");
    return NextResponse.json({ ok: true, pesan: "Notifikasi ditandai dibaca. Status tugas tidak berubah." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-notifications] Mark-read failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Status baca belum dapat disimpan.");
  }
}
