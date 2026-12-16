import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const FIELD_KEY = /^[a-z][a-z0-9_-]{0,39}$/;
const FILTERS = new Set(["semua", "aktif", "terlambat", "selesai"]);

/** Paginated task inbox for the authenticated member; visibility and status are checked on the server. */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  if (!bearer) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "member:self")) return fail(403, "Daftar tugas anggota tidak tersedia untuk akun ini.");

  const params = new URL(request.url).searchParams;
  const rawOffset = params.get("offset") ?? "0";
  const rawLimit = params.get("limit") ?? "25";
  const offset = Number(rawOffset), limit = Number(rawLimit);
  const filter = params.get("filter") ?? "semua";
  const rawField = (params.get("field") ?? "").trim().toLowerCase();
  if (!/^\d{1,6}$/.test(rawOffset) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100_000 ||
      !/^\d{1,2}$/.test(rawLimit) || !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
      !FILTERS.has(filter) || (rawField !== "" && !FIELD_KEY.test(rawField))) {
    return fail(400, "Filter atau halaman tugas tidak valid.");
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      total: number; active: number; overdue: number; completed: number; filtered_total: number;
      task_id: string | null; reference_no: string | null; title: string | null; description: string | null;
      field_key: string | null; due_date: string | null; priority: "tinggi" | "sedang" | "rendah" | null;
      status: "belum" | "proses" | "selesai" | "dibatalkan" | null; is_overdue: boolean | null;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), visible_tasks AS MATERIALIZED (
        SELECT task.id::text AS id, task.reference_no, task.title, task.description, task.field_key,
          to_char(task.due_date, 'YYYY-MM-DD') AS due_date, task.priority, task.status,
          (task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND task.status NOT IN ('selesai', 'dibatalkan')) AS is_overdue,
          task.due_date AS due_order, task.created_at
        FROM v9.field_tasks AS task
        CROSS JOIN request_context
        WHERE task.organization_id = ${identity.organizationId}
          AND task.assigned_to_user_id = ${identity.userId}
          AND (${rawField} = '' OR task.field_key = ${rawField})
          AND EXISTS (
            SELECT 1 FROM v9.user_accounts AS account
            INNER JOIN v9.people AS person ON person.id = account.person_id
            INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
            WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
              AND membership.organization_id = ${identity.organizationId} AND membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          )
      ), summary AS (
        SELECT count(*)::int AS total,
          count(*) FILTER (WHERE status NOT IN ('selesai', 'dibatalkan'))::int AS active,
          count(*) FILTER (WHERE is_overdue)::int AS overdue,
          count(*) FILTER (WHERE status = 'selesai')::int AS completed
        FROM visible_tasks
      ), filtered_tasks AS MATERIALIZED (
        SELECT * FROM visible_tasks
        WHERE ${filter} = 'semua'
          OR (${filter} = 'aktif' AND status NOT IN ('selesai', 'dibatalkan'))
          OR (${filter} = 'terlambat' AND is_overdue)
          OR (${filter} = 'selesai' AND status = 'selesai')
      ), page AS (
        SELECT * FROM filtered_tasks
        ORDER BY CASE WHEN status IN ('selesai', 'dibatalkan') THEN 1 ELSE 0 END,
          due_order ASC NULLS LAST, created_at DESC, id ASC
        LIMIT ${limit} OFFSET ${offset}
      )
      SELECT summary.total, summary.active, summary.overdue, summary.completed,
        (SELECT count(*)::int FROM filtered_tasks) AS filtered_total,
        page.id AS task_id, page.reference_no, page.title, page.description, page.field_key,
        page.due_date, page.priority, page.status, page.is_overdue
      FROM summary LEFT JOIN page ON true
    `);
    const first = rows[0];
    if (!first) throw new Error("Task page query returned no summary");
    const tasks = rows.filter((row) => row.task_id !== null).map((row) => ({
      id: row.task_id!, referenceNo: row.reference_no!, title: row.title!, description: row.description,
      fieldKey: row.field_key!, dueDate: row.due_date, priority: row.priority!, status: row.status!, isOverdue: Boolean(row.is_overdue),
    }));
    const filteredTotal = Number(first.filtered_total) || 0;
    return NextResponse.json({
      ok: true, tasks,
      summary: { total: Number(first.total) || 0, aktif: Number(first.active) || 0, terlambat: Number(first.overdue) || 0, selesai: Number(first.completed) || 0 },
      page: { offset, limit, filteredTotal, hasMore: offset + tasks.length < filteredTotal },
      availability: { tasks: true },
    }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-tasks] Load failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Daftar tugas belum dapat dimuat.");
  }
}
