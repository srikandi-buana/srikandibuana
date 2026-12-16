import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentityFromBearer } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const TYPES = new Set(["pengurus", "bidang", "anggota"]);
const STATUSES = new Set(["semua", "scheduled", "completed", "cancelled"]);
const UNIT_KEYS = new Set(["pengurus-harian", "sekretariat", "keuangan", "organisasi", "pertanian", "pelatihan", "usaha"]);
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
function bearer(request: Request) { return /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null; }
function dateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function safeErrorName(error: unknown) { return error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError"; }
async function authorize(request: Request) {
  const token = bearer(request);
  if (!token) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  const identity = await getIdentityFromBearer(token, request.headers.get("x-sb-context") ?? undefined);
  if (!identity) return { response: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") } as const;
  return { tokenHash: createHash("sha256").update(token).digest("hex"), identity } as const;
}

/** Tenant-scoped mobile meeting register; references are internal database references. */
export async function GET(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  if (!can(auth.identity, "secretariat:read")) return fail(403, "Akses rapat Sekretariat tidak tersedia untuk akun ini.");
  const params = new URL(request.url).searchParams;
  const status = params.get("status") ?? "semua";
  const query = (params.get("q") ?? "").trim().slice(0, 100);
  const limitRaw = params.get("limit") ?? "100";
  const limit = Number(limitRaw);
  if (!STATUSES.has(status) || !/^\d{1,3}$/.test(limitRaw) || !Number.isInteger(limit) || limit < 1 || limit > 200) {
    return fail(400, "Filter rapat tidak valid.");
  }
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; reference_no: string; title: string; meeting_type: "pengurus" | "bidang" | "anggota";
      meeting_date: string; time_label: string | null; location: string | null; description: string | null;
      status: "scheduled" | "completed" | "cancelled"; open_to_public: boolean; unit_name: string | null;
      attendance_count: number; minutes_id: string | null; minutes_revision: number | null;
      minutes_status: "draft" | "final" | null; total_count: number;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      ), visible AS MATERIALIZED (
        SELECT meeting.id::text AS id, meeting.reference_no, meeting.title, meeting.meeting_type,
          meeting.meeting_date::text AS meeting_date, meeting.time_label, meeting.location,
          meeting.description, meeting.status, meeting.open_to_public, unit.name AS unit_name,
          COALESCE(attendance.count, 0)::int AS attendance_count,
          latest_minutes.id::text AS minutes_id, latest_minutes.revision_no AS minutes_revision,
          latest_minutes.status AS minutes_status
        FROM v9.secretariat_meetings AS meeting
        CROSS JOIN request_context
        LEFT JOIN v9.organization_units AS unit
          ON unit.id = meeting.unit_id AND unit.organization_id = meeting.organization_id
        LEFT JOIN LATERAL (
          SELECT count(*) AS count FROM v9.secretariat_meeting_attendance AS attendee
          WHERE attendee.meeting_id = meeting.id AND attendee.attendance_status = 'hadir'
        ) AS attendance ON true
        LEFT JOIN LATERAL (
          SELECT minutes.id, minutes.revision_no, minutes.status
          FROM v9.secretariat_minutes AS minutes WHERE minutes.meeting_id = meeting.id
          ORDER BY minutes.revision_no DESC LIMIT 1
        ) AS latest_minutes ON true
        WHERE meeting.organization_id = ${auth.identity.organizationId}
          AND (${status} = 'semua' OR meeting.status = ${status})
          AND (${query} = '' OR meeting.title ILIKE ${`%${query}%`}
            OR meeting.reference_no ILIKE ${`%${query}%`}
            OR COALESCE(meeting.location, '') ILIKE ${`%${query}%`})
      )
      SELECT visible.*, count(*) OVER()::int AS total_count FROM visible
      ORDER BY CASE status WHEN 'scheduled' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
        meeting_date DESC, reference_no DESC
      LIMIT ${limit}
    `);
    const meetings = rows.map((row) => ({
      id: row.id, referenceNo: row.reference_no, title: row.title, type: row.meeting_type,
      date: row.meeting_date, timeLabel: row.time_label, location: row.location,
      description: row.description, status: row.status, openToPublic: row.open_to_public,
      unitName: row.unit_name, attendanceCount: Number(row.attendance_count),
      minutes: row.minutes_id ? { id: row.minutes_id, revisionNo: Number(row.minutes_revision), status: row.minutes_status } : null,
    }));
    return NextResponse.json({ ok: true, meetings, total: Number(rows[0]?.total_count) || 0,
      capabilities: {
        read: true, create: can(auth.identity, "secretariat:meetings:write"),
        updateStatus: can(auth.identity, "secretariat:meetings:write"),
        minutes: can(auth.identity, "secretariat:minutes:write"),
        attendance: can(auth.identity, "secretariat:attendance:write"),
      } }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-secretariat-meetings] Load failed", safeErrorName(error));
    return fail(503, "Daftar rapat belum dapat dimuat.");
  }
}

/** Create a scheduled meeting and its initial minutes draft atomically. */
export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  if (!can(auth.identity, "secretariat:meetings:write")) return fail(403, "Akun ini tidak berwenang membuat agenda rapat.");
  let raw: string;
  try { raw = await request.text(); } catch { return fail(400, "Data agenda tidak valid."); }
  if (new TextEncoder().encode(raw).byteLength > 12_000) return fail(413, "Data agenda terlalu besar.");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return fail(400, "Data agenda tidak valid."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail(400, "Data agenda tidak valid.");
  const body = parsed as Record<string, unknown>;
  const title = typeof body.title === "string" ? body.title.trim().replace(/\s+/g, " ") : "";
  const meetingType = typeof body.type === "string" ? body.type : "";
  const meetingDate = typeof body.date === "string" ? body.date : "";
  const timeLabel = typeof body.timeLabel === "string" ? body.timeLabel.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const unitKey = typeof body.unitKey === "string" ? body.unitKey : "";
  const openToPublic = body.openToPublic === true;
  if (title.length < 3 || title.length > 300 || !TYPES.has(meetingType) || !dateOnly(meetingDate) ||
      timeLabel.length > 80 || location.length > 300 || description.length > 4000 ||
      (unitKey && !UNIT_KEYS.has(unitKey))) return fail(400, "Periksa judul, jenis, tanggal, waktu, lokasi, dan lingkup rapat.");
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string; reference_no: string; title: string; meeting_date: string; status: string }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      ), organization AS MATERIALIZED (
        SELECT id FROM v9.organizations WHERE id = ${auth.identity.organizationId} AND status = 'active' LIMIT 1
      ), inserted AS (
        INSERT INTO v9.secretariat_meetings
          (organization_id, title, meeting_type, meeting_date, time_label, location, description,
            unit_id, open_to_public, created_by, updated_by)
        SELECT organization.id, ${title}, ${meetingType}, ${meetingDate}::date,
          NULLIF(${timeLabel}, ''), NULLIF(${location}, ''), NULLIF(${description}, ''),
          unit.id, ${openToPublic}, ${auth.identity.userId}::uuid, ${auth.identity.userId}::uuid
        FROM organization CROSS JOIN request_context
        LEFT JOIN v9.organization_units AS unit
          ON unit.organization_id = organization.id AND unit.unit_key = NULLIF(${unitKey}, '')
        RETURNING id, organization_id, reference_no, title, meeting_date, status
      ), draft AS (
        INSERT INTO v9.secretariat_minutes (meeting_id, revision_no, status, prepared_by, prepared_by_label)
        SELECT inserted.id, 1, 'draft', ${auth.identity.userId}::uuid, ${auth.identity.name} FROM inserted
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT inserted.organization_id, ${auth.identity.userId}::uuid, 'secretariat_meeting.created',
          'secretariat_meeting', inserted.id::text,
          jsonb_build_object('reference_no', inserted.reference_no, 'title', inserted.title,
            'meeting_date', inserted.meeting_date, 'status', inserted.status)
        FROM inserted INNER JOIN draft ON true RETURNING id
      ) SELECT inserted.id::text AS id, inserted.reference_no, inserted.title,
        inserted.meeting_date::text AS meeting_date, inserted.status
        FROM inserted INNER JOIN audit ON true
    `);
    if (!rows.length) return fail(409, "Organisasi tidak tersedia untuk menyimpan agenda.");
    return NextResponse.json({ ok: true, meeting: { id: rows[0].id, referenceNo: rows[0].reference_no,
      title: rows[0].title, date: rows[0].meeting_date, status: rows[0].status },
      pesan: "Agenda rapat tersimpan dan draf notulen awal dibuat." }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-secretariat-meetings] Create failed", safeErrorName(error));
    return fail(503, "Agenda rapat belum dapat disimpan.");
  }
}
