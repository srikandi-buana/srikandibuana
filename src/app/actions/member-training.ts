"use server";

import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

type EnrollmentResult = {
  ok: boolean;
  message: string;
  status?: "registered" | "waitlisted";
};

type CancellationResult = { ok: boolean; message: string };

function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function safeErrorName(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

/** Let an active member register only themselves, against a server-locked session capacity. */
export async function enrollOwnTrainingSession(sessionId: string): Promise<EnrollmentResult> {
  const identity = await requireIdentity("member:self");
  const id = String(sessionId ?? "").trim();

  if (!validUuid(id)) {
    return { ok: false, message: "Identitas pelatihan tidak valid." };
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string; registration_status: "registered" | "waitlisted" }>(await sql`
      WITH member AS (
        SELECT
          membership.id,
          person.full_name
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
        INNER JOIN v9.memberships AS membership
          ON membership.person_id = person.id
          AND membership.organization_id = ${identity.organizationId}
        WHERE account.id = ${identity.userId}
          AND account.status = 'active'
          AND person.status = 'active'
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
        ORDER BY membership.created_at DESC
        LIMIT 1
      ),
      target AS (
        SELECT
          session.id,
          session.organization_id,
          session.field_key,
          session.max_participants,
          session.registered_count,
          member.id AS membership_id,
          member.full_name AS participant_name,
          (
            session.max_participants IS NULL
            OR session.registered_count < session.max_participants
          ) AS has_slot
        FROM v9.training_sessions AS session
        CROSS JOIN member
        WHERE session.id = ${id}
          AND session.organization_id = ${identity.organizationId}
          AND session.field_key = 'pelatihan'
          AND session.status = 'registration_open'
          AND session.session_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
        FOR UPDATE OF session
      ),
      capacity_update AS (
        UPDATE v9.training_sessions AS session
        SET
          registered_count = session.registered_count
            + CASE WHEN target.has_slot THEN 1 ELSE 0 END,
          updated_at = now()
        FROM target
        WHERE session.id = target.id
        RETURNING session.id
      ),
      inserted AS (
        INSERT INTO v9.training_enrollments (
          organization_id,
          field_key,
          session_id,
          membership_id,
          participant_name,
          registration_status,
          attendance_status,
          recorded_by
        )
        SELECT
          target.organization_id,
          target.field_key,
          target.id,
          target.membership_id,
          target.participant_name,
          CASE WHEN target.has_slot THEN 'registered' ELSE 'waitlisted' END,
          'not_marked',
          ${identity.userId}
        FROM target
        INNER JOIN capacity_update ON capacity_update.id = target.id
        RETURNING id, organization_id, field_key, session_id, membership_id,
          participant_name, registration_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id,
          actor_user_id,
          action,
          entity_type,
          entity_id,
          after_state
        )
        SELECT
          inserted.organization_id,
          ${identity.userId},
          'training_enrollment.created_by_member',
          'training_enrollment',
          inserted.id::text,
          jsonb_build_object(
            'field_key', inserted.field_key,
            'session_id', inserted.session_id,
            'membership_id', inserted.membership_id,
            'participant_name', inserted.participant_name,
            'registration_status', inserted.registration_status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.registration_status
      FROM inserted
      INNER JOIN audit ON true
    `);

    const row = rows[0];
    if (!row) {
      return {
        ok: false,
        message: "Pendaftaran tidak tersedia. Pastikan keanggotaan aktif dan jadwal masih membuka pendaftaran.",
      };
    }

    revalidatePath("/app/anggota");
    revalidatePath("/app/anggota/agenda");
    return row.registration_status === "registered"
      ? { ok: true, status: "registered", message: "Pendaftaran Anda berhasil dicatat." }
      : { ok: true, status: "waitlisted", message: "Kuota utama telah penuh. Nama Anda masuk daftar tunggu." };
  } catch (reason) {
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    const errorType = safeErrorName(reason);
    console.warn("[member-training-enrollment] Registration failed", errorType);

    if (message.includes("training_enrollments_member_session_uq")) {
      return { ok: false, message: "Anda sudah terdaftar pada pelatihan ini." };
    }
    return { ok: false, message: "Pendaftaran belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/** Cancel only the signed-in member's unmarked registration while enrollment is open. */
export async function cancelOwnTrainingSession(sessionId: string): Promise<CancellationResult> {
  const identity = await requireIdentity("member:self");
  const id = String(sessionId ?? "").trim();
  if (!validUuid(id)) return { ok: false, message: "Identitas pelatihan tidak valid." };

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH target AS (
        SELECT enrollment.id, enrollment.session_id, enrollment.organization_id,
          enrollment.field_key, enrollment.registration_status AS previous_status,
          enrollment.participant_name
        FROM v9.training_enrollments AS enrollment
        INNER JOIN v9.memberships AS membership
          ON membership.id = enrollment.membership_id
          AND membership.organization_id = enrollment.organization_id
        INNER JOIN v9.people AS person ON person.id = membership.person_id
        INNER JOIN v9.user_accounts AS account
          ON account.person_id = person.id
          AND account.id = ${identity.userId}
          AND account.status = 'active'
        INNER JOIN v9.training_sessions AS session
          ON session.id = enrollment.session_id
          AND session.organization_id = enrollment.organization_id
          AND session.field_key = enrollment.field_key
        WHERE enrollment.session_id = ${id}
          AND enrollment.organization_id = ${identity.organizationId}
          AND enrollment.field_key = 'pelatihan'
          AND enrollment.registration_status IN ('registered', 'confirmed', 'waitlisted')
          AND enrollment.attendance_status = 'not_marked'
          AND session.status = 'registration_open'
        FOR UPDATE OF session, enrollment
      ),
      changed AS (
        UPDATE v9.training_enrollments AS enrollment
        SET registration_status = 'cancelled', updated_at = now()
        FROM target
        WHERE enrollment.id = target.id
        RETURNING enrollment.id, enrollment.organization_id, enrollment.field_key,
          enrollment.session_id, enrollment.participant_name
      ),
      next_waitlist AS (
        SELECT candidate.id, changed.session_id
        FROM changed
        INNER JOIN target ON target.id = changed.id
        INNER JOIN v9.training_enrollments AS candidate
          ON candidate.session_id = changed.session_id
          AND candidate.organization_id = changed.organization_id
          AND candidate.field_key = changed.field_key
        WHERE target.previous_status IN ('registered', 'confirmed')
          AND candidate.registration_status = 'waitlisted'
          AND candidate.attendance_status = 'not_marked'
        ORDER BY candidate.registered_at, candidate.id
        LIMIT 1
        FOR UPDATE OF candidate
      ),
      promoted AS (
        UPDATE v9.training_enrollments AS enrollment
        SET registration_status = 'registered', updated_at = now()
        FROM next_waitlist
        WHERE enrollment.id = next_waitlist.id
        RETURNING enrollment.id, enrollment.organization_id, enrollment.field_key,
          enrollment.session_id, enrollment.participant_name
      ),
      capacity_adjustment AS (
        UPDATE v9.training_sessions AS session
        SET registered_count = GREATEST(0, session.registered_count
          - CASE WHEN target.previous_status IN ('registered', 'confirmed') THEN 1 ELSE 0 END
          + (SELECT count(*)::int FROM promoted)),
          updated_at = now()
        FROM target
        WHERE session.id = target.session_id
        RETURNING session.id
      ),
      audit_rows AS (
        SELECT changed.organization_id, changed.id,
          'training_enrollment.cancelled_by_member'::text AS action,
          changed.session_id, changed.participant_name
        FROM changed
        UNION ALL
        SELECT promoted.organization_id, promoted.id,
          'training_enrollment.promoted_from_waitlist'::text AS action,
          promoted.session_id, promoted.participant_name
        FROM promoted
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT audit_rows.organization_id, ${identity.userId}, audit_rows.action,
          'training_enrollment', audit_rows.id::text,
          jsonb_build_object('field_key', 'pelatihan', 'session_id', audit_rows.session_id,
            'participant_name', audit_rows.participant_name)
        FROM audit_rows
        INNER JOIN capacity_adjustment ON true
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      WHERE EXISTS (SELECT 1 FROM audit)
    `);
    if (!rows[0]) return { ok: false, message: "Pendaftaran tidak dapat dibatalkan. Pastikan pendaftaran masih dibuka dan kehadiran belum dicatat." };
    revalidatePath("/app/anggota");
    revalidatePath("/app/anggota/agenda");
    return { ok: true, message: "Pendaftaran dibatalkan. Untuk mendaftar kembali, hubungi Bidang Pelatihan." };
  } catch (reason) {
    console.warn("[member-training-cancel] Cancellation failed", safeErrorName(reason));
    return { ok: false, message: "Pendaftaran belum dapat dibatalkan. Periksa koneksi lalu coba lagi." };
  }
}
