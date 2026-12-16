import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentityFromBearer } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ATTENDANCE = new Set(["hadir", "izin", "sakit", "alpa"]);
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

/** Meeting detail, latest minutes revision, decisions, attendance and eligible member names. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Rapat tidak ditemukan.");
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  if (!can(auth.identity, "secretariat:read")) return fail(403, "Akses rapat Sekretariat tidak tersedia untuk akun ini.");
  try {
    const sql = getV9Sql();
    const meeting = rowsFromResult<{
      id: string; reference_no: string; title: string; meeting_type: string; meeting_date: string;
      time_label: string | null; location: string | null; description: string | null; status: string;
      open_to_public: boolean; unit_name: string | null; minutes_id: string | null; revision_no: number | null;
      minutes_status: string | null; opening_notes: string | null; discussion_notes: string | null;
      closing_notes: string | null; prepared_by_label: string | null; minutes_updated_at: string | null;
      total_attendance: number;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      )
      SELECT meeting.id::text AS id, meeting.reference_no, meeting.title, meeting.meeting_type,
        meeting.meeting_date::text AS meeting_date, meeting.time_label, meeting.location, meeting.description,
        meeting.status, meeting.open_to_public, unit.name AS unit_name,
        minutes.id::text AS minutes_id, minutes.revision_no, minutes.status AS minutes_status,
        minutes.opening_notes, minutes.discussion_notes, minutes.closing_notes, minutes.prepared_by_label,
        minutes.updated_at::text AS minutes_updated_at,
        COALESCE(attendance.count, 0)::int AS total_attendance
      FROM v9.secretariat_meetings AS meeting
      CROSS JOIN request_context
      LEFT JOIN v9.organization_units AS unit ON unit.id = meeting.unit_id AND unit.organization_id = meeting.organization_id
      LEFT JOIN LATERAL (SELECT minutes.* FROM v9.secretariat_minutes AS minutes
        WHERE minutes.meeting_id = meeting.id ORDER BY minutes.revision_no DESC LIMIT 1) AS minutes ON true
      LEFT JOIN LATERAL (SELECT count(*) AS count FROM v9.secretariat_meeting_attendance AS attendee
        WHERE attendee.meeting_id = meeting.id) AS attendance ON true
      WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
      LIMIT 1
    `)[0];
    if (!meeting) return fail(404, "Rapat tidak ditemukan.");
    const decisions = meeting.minutes_id ? rowsFromResult<{
      id: string; order_no: number; decision_text: string; responsible_label: string | null;
      due_date: string | null; status: string;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      )
      SELECT decision.id::text AS id, decision.order_no, decision.decision_text,
        decision.responsible_label, decision.due_date::text AS due_date, decision.status
      FROM v9.secretariat_meeting_decisions AS decision
      INNER JOIN v9.secretariat_minutes AS minutes ON minutes.id = decision.minutes_id
      INNER JOIN v9.secretariat_meetings AS meeting ON meeting.id = minutes.meeting_id
      CROSS JOIN request_context
      WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
        AND minutes.id = ${meeting.minutes_id}::uuid
      ORDER BY decision.order_no
    `) : [];
    const attendance = rowsFromResult<{
      id: string; membership_id: string | null; display_name: string; role_label: string | null;
      attendance_status: string; attendance_note: string | null; signature_recorded: boolean;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      )
      SELECT attendance.id::text AS id, attendance.membership_id::text AS membership_id,
        attendance.display_name, attendance.role_label, attendance.attendance_status,
        attendance.attendance_note, attendance.signature_recorded
      FROM v9.secretariat_meeting_attendance AS attendance
      INNER JOIN v9.secretariat_meetings AS meeting ON meeting.id = attendance.meeting_id
      CROSS JOIN request_context
      WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
      ORDER BY attendance.display_name
    `);
    const members = rowsFromResult<{ id: string; name: string; member_number: string | null; position_title: string | null; status: string }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
      )
      SELECT membership.id::text AS id, person.full_name AS name,
        membership.member_number, membership.position_title, membership.status
      FROM v9.memberships AS membership
      INNER JOIN v9.people AS person ON person.id = membership.person_id
      CROSS JOIN request_context
      WHERE membership.organization_id = ${auth.identity.organizationId}
        AND membership.status IN ('pending', 'active')
      ORDER BY CASE membership.status WHEN 'active' THEN 1 ELSE 2 END, person.full_name
      LIMIT 500
    `);
    return NextResponse.json({ ok: true, meeting: {
      id: meeting.id, referenceNo: meeting.reference_no, title: meeting.title, type: meeting.meeting_type,
      date: meeting.meeting_date, timeLabel: meeting.time_label, location: meeting.location,
      description: meeting.description, status: meeting.status, openToPublic: meeting.open_to_public,
      unitName: meeting.unit_name,
    }, minutes: meeting.minutes_id ? {
      id: meeting.minutes_id, revisionNo: Number(meeting.revision_no), status: meeting.minutes_status,
      opening: meeting.opening_notes ?? "", discussion: meeting.discussion_notes ?? "",
      closing: meeting.closing_notes ?? "", preparedBy: meeting.prepared_by_label,
      updatedAt: meeting.minutes_updated_at,
    } : null,
      decisions: decisions.map((item) => ({ id: item.id, orderNo: Number(item.order_no), text: item.decision_text,
        responsible: item.responsible_label, dueDate: item.due_date, status: item.status })),
      attendance: attendance.map((item) => ({ id: item.id, membershipId: item.membership_id,
        displayName: item.display_name, role: item.role_label, status: item.attendance_status,
        note: item.attendance_note, signatureRecorded: item.signature_recorded })),
      members: members.map((item) => ({ id: item.id, name: item.name, memberNumber: item.member_number,
        position: item.position_title, status: item.status })),
      attendanceCount: Number(meeting.total_attendance),
      capabilities: {
        status: can(auth.identity, "secretariat:meetings:write"),
        minutes: can(auth.identity, "secretariat:minutes:write"),
        attendance: can(auth.identity, "secretariat:attendance:write"),
      },
      notice: "Catatan kehadiran dicatat oleh petugas Sekretariat. Tidak ada tanda tangan peserta yang direkam atau diwakilkan melalui fitur ini.",
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-secretariat-meeting-detail] Load failed", safeErrorName(error));
    return fail(503, "Detail rapat belum dapat dimuat.");
  }
}

/** Update meeting lifecycle, versioned minutes, decisions, or manual attendance records. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return fail(404, "Rapat tidak ditemukan.");
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  let raw: string;
  try { raw = await request.text(); } catch { return fail(400, "Data tindak lanjut tidak valid."); }
  if (new TextEncoder().encode(raw).byteLength > 48_000) return fail(413, "Data tindak lanjut terlalu besar.");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return fail(400, "Data tindak lanjut tidak valid."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail(400, "Data tindak lanjut tidak valid.");
  const body = parsed as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : "";
  const sql = getV9Sql();

  if (action === "status") {
    if (!can(auth.identity, "secretariat:meetings:write")) return fail(403, "Akun ini tidak berwenang memperbarui status rapat.");
    const next = body.next;
    if (next !== "completed" && next !== "cancelled") return fail(400, "Status rapat tidak valid.");
    try {
      const rows = rowsFromResult<{ id: string }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
        ), changed AS (
          UPDATE v9.secretariat_meetings AS meeting
          SET status = ${next}, updated_by = ${auth.identity.userId}::uuid, updated_at = now(),
            completed_at = CASE WHEN ${next} = 'completed' THEN now() ELSE NULL END,
            cancelled_at = CASE WHEN ${next} = 'cancelled' THEN now() ELSE NULL END
          FROM request_context
          WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
            AND meeting.status = 'scheduled'
          RETURNING meeting.id, meeting.organization_id, meeting.reference_no, meeting.status
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT changed.organization_id, ${auth.identity.userId}::uuid,
            'secretariat_meeting.status.' || changed.status, 'secretariat_meeting', changed.id::text,
            jsonb_build_object('reference_no', changed.reference_no, 'status', changed.status)
          FROM changed RETURNING id
        ) SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
      `);
      if (!rows.length) return fail(409, "Rapat sudah berubah, bukan milik organisasi aktif, atau tidak lagi terjadwal.");
      return NextResponse.json({ ok: true, pesan: next === "completed" ? "Rapat ditandai terlaksana." : "Rapat dibatalkan dan tetap tersimpan dalam riwayat." }, { headers: NO_STORE });
    } catch (error) {
      console.warn("[mobile-secretariat-meeting-status] Save failed", safeErrorName(error));
      return fail(503, "Status rapat belum dapat disimpan.");
    }
  }

  if (action === "save_minutes") {
    if (!can(auth.identity, "secretariat:minutes:write")) return fail(403, "Akun ini tidak berwenang menyimpan notulen.");
    const opening = typeof body.opening === "string" ? body.opening.trim() : "";
    const discussion = typeof body.discussion === "string" ? body.discussion.trim() : "";
    const closing = typeof body.closing === "string" ? body.closing.trim() : "";
    const version = typeof body.version === "string" ? body.version : "";
    if (!version || version.length > 64 || !Number.isFinite(Date.parse(version)) || opening.length > 10000 || discussion.length > 30000 || closing.length > 10000) {
      return fail(400, "Isi atau versi notulen tidak valid.");
    }
    try {
      const rows = rowsFromResult<{ id: string }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
        ), changed AS (
          UPDATE v9.secretariat_minutes AS minutes
          SET opening_notes = NULLIF(${opening}, ''), discussion_notes = NULLIF(${discussion}, ''),
            closing_notes = NULLIF(${closing}, ''), prepared_by = ${auth.identity.userId}::uuid,
            prepared_by_label = ${auth.identity.name}, updated_at = now()
          FROM v9.secretariat_meetings AS meeting, request_context
          WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
            AND meeting.status <> 'cancelled' AND minutes.meeting_id = meeting.id
            AND minutes.status = 'draft' AND minutes.updated_at = ${version}::timestamptz
          RETURNING minutes.id, minutes.meeting_id, minutes.revision_no
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${auth.identity.organizationId}::uuid, ${auth.identity.userId}::uuid,
            'secretariat_minutes.draft_saved', 'secretariat_minutes', changed.id::text,
            jsonb_build_object('meeting_id', changed.meeting_id, 'revision_no', changed.revision_no)
          FROM changed RETURNING id
        ) SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
      `);
      if (!rows.length) return fail(409, "Draf notulen sudah berubah, final, atau tidak tersedia.");
      return NextResponse.json({ ok: true, pesan: "Draf notulen tersimpan.", version: new Date().toISOString() }, { headers: NO_STORE });
    } catch (error) {
      console.warn("[mobile-secretariat-minutes-save] Save failed", safeErrorName(error));
      return fail(503, "Draf notulen belum dapat disimpan.");
    }
  }

  if (action === "add_decision") {
    if (!can(auth.identity, "secretariat:minutes:write")) return fail(403, "Akun ini tidak berwenang mencatat keputusan.");
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const responsible = typeof body.responsible === "string" ? body.responsible.trim() : "";
    const dueDate = typeof body.dueDate === "string" ? body.dueDate : "";
    if (text.length < 3 || text.length > 3000 || responsible.length > 160 || (dueDate && !dateOnly(dueDate))) return fail(400, "Keputusan, penanggung jawab, atau tenggat tidak valid.");
    try {
      const rows = rowsFromResult<{ id: string; order_no: number }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
        ), meeting AS MATERIALIZED (
          SELECT meeting.id FROM v9.secretariat_meetings AS meeting CROSS JOIN request_context
          WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
            AND meeting.status <> 'cancelled'
        ), current_draft AS MATERIALIZED (
          SELECT minutes.id, minutes.meeting_id FROM v9.secretariat_minutes AS minutes
          INNER JOIN meeting ON meeting.id = minutes.meeting_id
          WHERE minutes.status = 'draft' FOR UPDATE OF minutes
        ), inserted AS (
          INSERT INTO v9.secretariat_meeting_decisions
            (minutes_id, order_no, decision_text, responsible_label, due_date, created_by, updated_by)
          SELECT current_draft.id,
            COALESCE((SELECT max(existing.order_no) FROM v9.secretariat_meeting_decisions AS existing
              WHERE existing.minutes_id = current_draft.id), 0) + 1,
            ${text}, NULLIF(${responsible}, ''), NULLIF(${dueDate}, '')::date,
            ${auth.identity.userId}::uuid, ${auth.identity.userId}::uuid
          FROM current_draft RETURNING id, minutes_id, order_no, decision_text
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${auth.identity.organizationId}::uuid, ${auth.identity.userId}::uuid,
            'secretariat_meeting_decision.created', 'secretariat_meeting_decision', inserted.id::text,
            jsonb_build_object('minutes_id', inserted.minutes_id, 'order_no', inserted.order_no,
              'decision_text', inserted.decision_text)
          FROM inserted RETURNING id
        ) SELECT inserted.id::text AS id, inserted.order_no FROM inserted INNER JOIN audit ON true
      `);
      if (!rows.length) return fail(409, "Tidak ada draf notulen aktif untuk rapat ini.");
      return NextResponse.json({ ok: true, decision: { id: rows[0].id, orderNo: Number(rows[0].order_no) }, pesan: "Keputusan rapat dicatat pada draf." }, { status: 201, headers: NO_STORE });
    } catch (error) {
      console.warn("[mobile-secretariat-decision] Save failed", safeErrorName(error));
      return fail(503, "Keputusan belum dapat disimpan.");
    }
  }

  if (action === "finalize_minutes") {
    if (!can(auth.identity, "secretariat:minutes:write")) return fail(403, "Akun ini tidak berwenang memfinalkan notulen.");
    try {
      const rows = rowsFromResult<{ id: string; revision_no: number }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
        ), target AS MATERIALIZED (
          SELECT minutes.id, minutes.meeting_id, minutes.revision_no
          FROM v9.secretariat_minutes AS minutes
          INNER JOIN v9.secretariat_meetings AS meeting ON meeting.id = minutes.meeting_id
          CROSS JOIN request_context
          WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
            AND meeting.status = 'completed' AND minutes.status = 'draft'
          FOR UPDATE OF minutes
        ), ready AS MATERIALIZED (
          SELECT target.* FROM target INNER JOIN v9.secretariat_minutes AS minutes ON minutes.id = target.id
          WHERE length(trim(COALESCE(minutes.opening_notes, '') || COALESCE(minutes.discussion_notes, '') || COALESCE(minutes.closing_notes, ''))) > 0
            OR EXISTS (SELECT 1 FROM v9.secretariat_meeting_decisions AS decision WHERE decision.minutes_id = target.id)
        ), changed AS (
          UPDATE v9.secretariat_minutes AS minutes
          SET status = 'final', finalized_by = ${auth.identity.userId}::uuid,
            finalized_at = now(), updated_at = now()
          FROM ready WHERE minutes.id = ready.id
          RETURNING minutes.id, minutes.meeting_id, minutes.revision_no
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${auth.identity.organizationId}::uuid, ${auth.identity.userId}::uuid,
            'secretariat_minutes.finalized', 'secretariat_minutes', changed.id::text,
            jsonb_build_object('meeting_id', changed.meeting_id, 'revision_no', changed.revision_no)
          FROM changed RETURNING id
        ) SELECT changed.id::text AS id, changed.revision_no FROM changed INNER JOIN audit ON true
      `);
      if (!rows.length) return fail(409, "Notulen perlu isi atau keputusan, dan rapat harus berstatus terlaksana.");
      return NextResponse.json({ ok: true, revisionNo: Number(rows[0].revision_no), pesan: "Notulen difinalkan sebagai revisi terkunci." }, { headers: NO_STORE });
    } catch (error) {
      console.warn("[mobile-secretariat-minutes-finalize] Save failed", safeErrorName(error));
      return fail(503, "Notulen belum dapat difinalkan.");
    }
  }

  if (action === "create_minutes_revision") {
    if (!can(auth.identity, "secretariat:minutes:write")) return fail(403, "Akun ini tidak berwenang membuat revisi notulen.");
    try {
      const rows = rowsFromResult<{ id: string; revision_no: number }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
        ), target_meeting AS MATERIALIZED (
          SELECT meeting.id FROM v9.secretariat_meetings AS meeting CROSS JOIN request_context
          WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
            AND meeting.status <> 'cancelled'
        ), latest_final AS MATERIALIZED (
          SELECT minutes.* FROM v9.secretariat_minutes AS minutes
          INNER JOIN target_meeting ON target_meeting.id = minutes.meeting_id
          WHERE minutes.status = 'final' ORDER BY minutes.revision_no DESC LIMIT 1
        ), created AS (
          INSERT INTO v9.secretariat_minutes
            (meeting_id, revision_no, status, opening_notes, discussion_notes, closing_notes, prepared_by, prepared_by_label)
          SELECT latest_final.meeting_id,
            (SELECT COALESCE(max(current.revision_no), 0) + 1 FROM v9.secretariat_minutes AS current
              WHERE current.meeting_id = latest_final.meeting_id), 'draft', latest_final.opening_notes,
            latest_final.discussion_notes, latest_final.closing_notes, ${auth.identity.userId}::uuid,
            ${auth.identity.name}
          FROM latest_final
          WHERE NOT EXISTS (SELECT 1 FROM v9.secretariat_minutes AS draft
            WHERE draft.meeting_id = latest_final.meeting_id AND draft.status = 'draft')
          RETURNING id, meeting_id, revision_no
        ), copied AS (
          INSERT INTO v9.secretariat_meeting_decisions
            (minutes_id, order_no, decision_text, responsible_label, due_date, status, created_by, updated_by)
          SELECT created.id, old.order_no, old.decision_text, old.responsible_label, old.due_date, old.status,
            ${auth.identity.userId}::uuid, ${auth.identity.userId}::uuid
          FROM created INNER JOIN latest_final ON latest_final.meeting_id = created.meeting_id
          INNER JOIN v9.secretariat_meeting_decisions AS old ON old.minutes_id = latest_final.id
          RETURNING id
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${auth.identity.organizationId}::uuid, ${auth.identity.userId}::uuid,
            'secretariat_minutes.revision_created', 'secretariat_minutes', created.id::text,
            jsonb_build_object('meeting_id', created.meeting_id, 'revision_no', created.revision_no)
          FROM created RETURNING id
        ) SELECT created.id::text AS id, created.revision_no FROM created INNER JOIN audit ON true
      `);
      if (!rows.length) return fail(409, "Buat revisi hanya dari notulen final, tanpa draf revisi lain yang masih terbuka.");
      return NextResponse.json({ ok: true, minutes: { id: rows[0].id, revisionNo: Number(rows[0].revision_no) }, pesan: "Revisi baru dibuat dari salinan notulen final." }, { status: 201, headers: NO_STORE });
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      if (code === "23505") return fail(409, "Revisi notulen lain sedang dibuat. Muat ulang data rapat.");
      console.warn("[mobile-secretariat-minutes-revision] Create failed", safeErrorName(error));
      return fail(503, "Revisi notulen belum dapat dibuat.");
    }
  }

  if (action === "record_attendance") {
    if (!can(auth.identity, "secretariat:attendance:write")) return fail(403, "Akun ini tidak berwenang mencatat daftar hadir.");
    const membershipId = typeof body.membershipId === "string" ? body.membershipId.trim() : "";
    const guestName = typeof body.guestName === "string" ? body.guestName.trim().replace(/\s+/g, " ") : "";
    const roleLabel = typeof body.role === "string" ? body.role.trim() : "";
    const status = typeof body.status === "string" ? body.status : "hadir";
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if ((membershipId && !UUID.test(membershipId)) || (membershipId && guestName) || (!membershipId && guestName.length < 2) ||
        guestName.length > 160 || roleLabel.length > 160 || note.length > 1000 || !ATTENDANCE.has(status)) {
      return fail(400, "Anggota/tamu, status kehadiran, atau catatan tidak valid.");
    }
    try {
      const rows = rowsFromResult<{ id: string; display_name: string; attendance_status: string }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${auth.tokenHash}, true)
        ), meeting AS MATERIALIZED (
          SELECT meeting.id FROM v9.secretariat_meetings AS meeting CROSS JOIN request_context
          WHERE meeting.id = ${id}::uuid AND meeting.organization_id = ${auth.identity.organizationId}
            AND meeting.status <> 'cancelled'
        ), member AS MATERIALIZED (
          SELECT membership.id, membership.person_id, person.full_name,
            COALESCE(membership.position_title, 'Anggota') AS role_label
          FROM v9.memberships AS membership INNER JOIN v9.people AS person ON person.id = membership.person_id
          WHERE membership.id = NULLIF(${membershipId}, '')::uuid
            AND membership.organization_id = ${auth.identity.organizationId}
            AND membership.status IN ('pending', 'active')
        ), source AS (
          SELECT meeting.id AS meeting_id, member.person_id, member.id AS membership_id,
            member.full_name AS display_name, member.role_label
          FROM meeting INNER JOIN member ON NULLIF(${membershipId}, '') IS NOT NULL
          UNION ALL
          SELECT meeting.id, NULL::uuid, NULL::uuid, ${guestName}, NULLIF(${roleLabel}, '')
          FROM meeting WHERE NULLIF(${membershipId}, '') IS NULL AND length(btrim(${guestName})) >= 2
        ), saved AS (
          INSERT INTO v9.secretariat_meeting_attendance
            (meeting_id, person_id, membership_id, display_name, role_label, attendance_status,
              attendance_note, signature_recorded, recorded_by)
          SELECT source.meeting_id, source.person_id, source.membership_id, source.display_name,
            COALESCE(NULLIF(${roleLabel}, ''), source.role_label), ${status}, NULLIF(${note}, ''), false,
            ${auth.identity.userId}::uuid FROM source
          ON CONFLICT (meeting_id, attendee_key) DO UPDATE SET
            attendance_status = EXCLUDED.attendance_status, attendance_note = EXCLUDED.attendance_note,
            role_label = EXCLUDED.role_label, recorded_by = EXCLUDED.recorded_by, updated_at = now()
          RETURNING id, meeting_id, display_name, attendance_status, signature_recorded
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${auth.identity.organizationId}::uuid, ${auth.identity.userId}::uuid,
            'secretariat_meeting_attendance.recorded', 'secretariat_meeting_attendance', saved.id::text,
            jsonb_build_object('meeting_id', saved.meeting_id, 'display_name', saved.display_name,
              'attendance_status', saved.attendance_status, 'signature_recorded', saved.signature_recorded)
          FROM saved RETURNING id
        ) SELECT saved.id::text AS id, saved.display_name, saved.attendance_status
          FROM saved INNER JOIN audit ON true
      `);
      if (!rows.length) return fail(409, "Rapat batal/tidak tersedia atau anggota tidak aktif pada organisasi ini.");
      return NextResponse.json({ ok: true, attendance: { id: rows[0].id, displayName: rows[0].display_name, status: rows[0].attendance_status },
        pesan: "Catatan kehadiran tersimpan oleh petugas. Tidak ada tanda tangan peserta yang direkam atau diwakilkan." }, { status: 201, headers: NO_STORE });
    } catch (error) {
      console.warn("[mobile-secretariat-attendance] Save failed", safeErrorName(error));
      return fail(503, "Catatan kehadiran belum dapat disimpan.");
    }
  }

  return fail(400, "Aksi rapat tidak dikenali.");
}
