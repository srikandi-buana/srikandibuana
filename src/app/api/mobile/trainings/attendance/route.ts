import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/** Read-only attendance history limited to the authenticated member's own enrollment. */
export async function GET(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "member:self")) return fail(403, "Riwayat kehadiran hanya tersedia untuk anggota.");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; reference_no: string; title: string; date: string; start_time: string | null;
      location: string | null; registration_status: string; attendance_status: string;
    }>(await sql`
      SELECT enrollment.id::text AS id, session.reference_no, session.title,
        to_char(session.session_date, 'YYYY-MM-DD') AS date,
        CASE WHEN session.start_time IS NULL THEN NULL ELSE to_char(session.start_time, 'HH24:MI') END AS start_time,
        session.location, enrollment.registration_status, enrollment.attendance_status
      FROM v9.training_enrollments AS enrollment
      INNER JOIN v9.training_sessions AS session
        ON session.id = enrollment.session_id
        AND session.organization_id = enrollment.organization_id
        AND session.field_key = enrollment.field_key
      INNER JOIN v9.memberships AS membership
        ON membership.id = enrollment.membership_id
        AND membership.organization_id = enrollment.organization_id
      INNER JOIN v9.user_accounts AS account
        ON account.person_id = membership.person_id
        AND account.id = ${identity.userId}
        AND account.status = 'active'
      WHERE enrollment.organization_id = ${identity.organizationId}
        AND enrollment.field_key = 'pelatihan'
        AND enrollment.registration_status <> 'cancelled'
        AND (session.session_date < (now() AT TIME ZONE 'Asia/Jakarta')::date OR enrollment.attendance_status <> 'not_marked')
      ORDER BY session.session_date DESC, session.start_time DESC NULLS LAST
      LIMIT 50
    `);
    const attendance = rows.map((row) => ({
      id: row.id, referenceNo: row.reference_no, title: row.title, date: row.date,
      startTime: row.start_time, location: row.location,
      registrationStatus: row.registration_status, attendanceStatus: row.attendance_status,
    }));
    return NextResponse.json({ ok: true, attendance }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-training-attendance] Read failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Riwayat kehadiran belum dapat dimuat.");
  }
}
