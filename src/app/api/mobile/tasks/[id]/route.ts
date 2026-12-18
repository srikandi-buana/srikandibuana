import { createHash } from "node:crypto";
import { after, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";
import { can } from "@/lib/identity";
import { FIELDS_BY_SLUG } from "@/config/fields";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function unauthorized() {
  return NextResponse.json(
    { ok: false, pesan: "Sesi perangkat tidak valid atau sudah kedaluwarsa." },
    { status: 401, headers: NO_STORE }
  );
}

function badRequest(pesan: string, status = 400) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

function safeErrorName(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

type RouteContext = { params: Promise<{ id: string }> };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function currentTask(request: Request, context: RouteContext) {
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "");
  if (!bearer) return { response: unauthorized() } as const;
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");
  const identity = await getIdentity();
  if (!identity) return { response: unauthorized() } as const;
  const { id: rawId } = await context.params;
  const id = String(rawId ?? "").trim();
  if (!UUID_RE.test(id)) return { response: badRequest("Identitas tugas tidak valid.") } as const;
  return { identity, id, tokenHash } as const;
}

/** Read task details for its assignee or an authorized organization/field task manager. */
export async function GET(request: Request, context: RouteContext) {
  const current = await currentTask(request, context);
  if ("response" in current) return current.response;
  const { identity, id, tokenHash } = current;
  const isMember = can(identity, "member:self");
  const canManageOrganizationTasks = can(identity, "organization:tasks:write");
  const manageableFields = Object.keys(FIELDS_BY_SLUG).filter((fieldKey) => can(identity, `field:${fieldKey}:*`));
  try {
    const sql = getV9Sql();
    const task = rowsFromResult<{
      id: string; reference_no: string; title: string; description: string | null; field_key: string;
      due_date: string | null; priority: "tinggi" | "sedang" | "rendah"; status: "belum" | "proses" | "selesai" | "dibatalkan";
      is_overdue: boolean; assignee_label: string | null;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT task.id::text AS id, task.reference_no, task.title, task.description, task.field_key,
        to_char(task.due_date, 'YYYY-MM-DD') AS due_date, task.priority, task.status,
        task.assignee_label,
        (task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date AND task.status NOT IN ('selesai', 'dibatalkan')) AS is_overdue
      FROM v9.field_tasks AS task CROSS JOIN request_context
      WHERE task.id = ${id}::uuid AND task.organization_id = ${identity.organizationId}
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
      LIMIT 1
    `);
    if (!task[0]) return badRequest("Tugas tidak ditemukan atau tidak ditugaskan kepada akun Anda.", 404);

    const history = rowsFromResult<{
      id: string; action: string; status: string | null; actor: string; occurred_at: string;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT event.id::text AS id, event.action, event.after_state->>'status' AS status,
        COALESCE(person.full_name, account.email, 'Sistem') AS actor,
        to_char(event.occurred_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS occurred_at
      FROM v9.audit_events AS event
      CROSS JOIN request_context
      LEFT JOIN v9.user_accounts AS account ON account.id = event.actor_user_id
      LEFT JOIN v9.people AS person ON person.id = account.person_id
      WHERE event.organization_id = ${identity.organizationId}
        AND event.entity_type = 'field_task' AND event.entity_id = ${id}
        AND event.action LIKE '%task.status.%'
      ORDER BY event.occurred_at ASC, event.id ASC
      LIMIT 30
    `);
    return NextResponse.json({
      ok: true,
      task: {
        id: task[0].id, referenceNo: task[0].reference_no, title: task[0].title,
        description: task[0].description, fieldKey: task[0].field_key, dueDate: task[0].due_date,
        priority: task[0].priority, status: task[0].status, isOverdue: task[0].is_overdue,
        assigneeLabel: task[0].assignee_label,
      },
      history: history.map((item) => ({
        id: item.id, action: item.action, status: item.status, actor: item.actor, occurredAt: item.occurred_at,
      })),
    }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-task-detail] Read failed", safeErrorName(reason));
    return badRequest("Detail tugas belum dapat dimuat.", 500);
  }
}

/** Member updates only their own assigned task status (belum->proses, proses->selesai). */
export async function PATCH(request: Request, context: RouteContext) {
  const current = await currentTask(request, context);
  if ("response" in current) return current.response;
  const { identity, id, tokenHash } = current;
  if (!can(identity, "member:self")) return badRequest("Perubahan status hanya tersedia untuk anggota yang ditugaskan.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Format permintaan tidak valid.");
  }
  const nextStatus = (body as { status?: unknown })?.status;
  if (nextStatus !== "proses" && nextStatus !== "selesai") return badRequest("Status tugas tidak dikenali.");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string; status: string; field_key: string; title: string; reference_no: string; created_by: string | null }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), changed AS (
        UPDATE v9.field_tasks
        SET status = ${nextStatus},
          completed_at = CASE WHEN ${nextStatus} = 'selesai' THEN now() ELSE NULL END,
          updated_by = ${identity.userId}, updated_at = now()
        WHERE id = ${id}
          AND organization_id = ${identity.organizationId}
          AND assigned_to_user_id = ${identity.userId}
          AND EXISTS (SELECT 1 FROM request_context)
          AND EXISTS (
            SELECT 1 FROM v9.user_accounts AS account
            INNER JOIN v9.people AS person ON person.id = account.person_id
            INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
            WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
              AND membership.organization_id = ${identity.organizationId} AND membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          )
          AND ((status = 'belum' AND ${nextStatus} = 'proses') OR (status = 'proses' AND ${nextStatus} = 'selesai'))
        RETURNING id, organization_id, field_key, reference_no, title, status, created_by
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'member_task.status.' || changed.status,
          'field_task', changed.id::text,
          jsonb_build_object('reference_no', changed.reference_no, 'field_key', changed.field_key,
            'title', changed.title, 'status', changed.status, 'source', 'mobile')
        FROM changed RETURNING id
      )
      SELECT changed.id::text AS id, changed.status, changed.field_key, changed.title,
        changed.reference_no, changed.created_by::text AS created_by
      FROM changed INNER JOIN audit ON true
    `);

    if (!rows[0]) return badRequest("Status tidak berubah. Tugas mungkin sudah ditutup, belum bisa dipindahkan ke status ini, atau tidak ditugaskan kepada akun Anda.", 409);
    revalidatePath("/app/anggota"); revalidatePath("/app/anggota/tugas"); revalidatePath("/app/pengurus/tugas");
    revalidatePath(`/app/bidang/${rows[0].field_key}/tugas`);
    const row = rows[0];
    if (row.created_by && row.created_by !== identity.userId) {
      after(async () => {
        try {
          const statusText = row.status === "selesai" ? "menandai selesai" : "mulai mengerjakan";
          const { kirimNotifikasi } = await import("@/lib/notifikasi");
          await kirimNotifikasi({
            userId: row.created_by!,
            organizationId: identity.organizationId,
            kind: "tugas.pembaruan",
            judul: "Pembaruan tugas · Srikandi Buana",
            isi: `${identity.name || "Anggota"} ${statusText}: ${(row.reference_no ? row.reference_no + " · " : "") + row.title}`.slice(0, 180),
            url: `/app/bidang/${row.field_key}/tugas`,
            routeMobile: `/tasks?taskId=${row.id}`,
          });
        } catch { /* push tidak pernah menggagalkan aksi */ }
      });
    }
    return NextResponse.json({ ok: true, task: row, pesan: nextStatus === "proses" ? "Tugas ditandai sedang dikerjakan." : "Tugas berhasil ditandai selesai." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-task-status] Update failed", safeErrorName(reason));
    return badRequest("Status tugas belum dapat disimpan. Silakan coba kembali.", 500);
  }
}
