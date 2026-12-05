"use server";

import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity, can } from "@/lib/session";
import { notificationTaskScope } from "@/lib/notifications";

export async function markTaskNotificationRead(_previous: { message: string }, formData: FormData) {
  const identity = await requireIdentity();
  const id = String(formData.get("taskId") ?? "");
  const scope = notificationTaskScope(identity);
  if (!scope.allowed || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { message: "Notifikasi tidak tersedia untuk akun ini." };
  }
  try {
    const sql = getV9Sql();
    const result = rowsFromResult<{ id: string }>(await sql`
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
      )
      SELECT id::text FROM audit
    `);
    revalidatePath("/app/notifikasi");
    return { message: result.length ? "Notifikasi ditandai dibaca." : "Tidak ada perubahan: sudah dibaca atau tugas tidak lagi tersedia." };
  } catch {
    console.error("[notifications] mark-read failed");
    return { message: "Status baca gagal disimpan. Silakan coba kembali." };
  }
}
