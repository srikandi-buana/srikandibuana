import "server-only";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, type AppIdentity } from "@/lib/identity";

export interface TaskNotification {
  id: string;
  title: string;
  reference_no: string;
  field_key: string;
  due_date: string | null;
  priority: string;
  read_at: string | null;
  overdue: boolean;
}

/** Match launcher task visibility; recipients are always the actual assignee. */
export function notificationTaskScope(identity: AppIdentity) {
  const organization = can(identity, "organization:read");
  const field = identity.field && can(identity, `field:${identity.field}:read`) ? identity.field : null;
  return { organization, field, allowed: organization || Boolean(field) || can(identity, "member:self") };
}

export async function getTaskNotifications(identity: AppIdentity): Promise<TaskNotification[]> {
  const scope = notificationTaskScope(identity);
  if (!scope.allowed) return [];
  const sql = getV9Sql();
  return rowsFromResult<TaskNotification>(await sql`
    SELECT task.id::text, task.title, task.reference_no, task.field_key,
      to_char(task.due_date, 'YYYY-MM-DD') AS due_date, task.priority,
      receipt.read_at::text,
      COALESCE(task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date, false) AS overdue
    FROM v9.field_tasks AS task
    LEFT JOIN v9.task_notification_reads AS receipt
      ON receipt.task_id = task.id AND receipt.organization_id = task.organization_id
      AND receipt.user_id = ${identity.userId}
    WHERE task.organization_id = ${identity.organizationId}
      AND task.assigned_to_user_id = ${identity.userId}
      AND task.status IN ('belum', 'proses')
      AND (${scope.organization} OR task.field_key = ${scope.field} OR ${can(identity, "member:self")})
    ORDER BY (receipt.read_at IS NULL) DESC, task.due_date ASC NULLS LAST, task.created_at DESC, task.id
    LIMIT 100
  `);
}
