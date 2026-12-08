import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface AutoMembershipResult {
  memberNumber: string | null;
  created: boolean;
}

const NUMBER_RE = /^KWT-[0-9]{4}-([0-9]+)$/;

/**
 * Keanggotaan otomatis (keputusan pengguna 2026-11-30): pendaftar yang
 * email-nya terverifikasi langsung menjadi anggota aktif dan memperoleh
 * No ID (KWT-YYYY-NNNN) otomatis — tanpa pengajuan/pengesahan.
 *
 * Idempoten: bila keanggotaan pending sudah ada, statusnya diaktifkan dan
 * nomor diterbitkan bila belum ada; bila sudah aktif, nomor yang ada dipakai.
 * Nomor diterbitkan di bawah advisory lock per organisasi sehingga tidak
 * ganda pada pendaftaran bersamaan.
 */
export async function issueAutoMembership(input: {
  organizationId: string;
  personId: string;
}): Promise<AutoMembershipResult> {
  const sql = getV9Sql();
  const { organizationId, personId } = input;

  const rows = rowsFromResult<{ issued_number: string | null; created: boolean }>(await sql`
    WITH lock_key AS MATERIALIZED (
      SELECT pg_advisory_xact_lock(
        hashtextextended(${organizationId} || ':auto-member-number', 0)
      ) AS acquired
    ),
    next_seq AS MATERIALIZED (
      SELECT COALESCE(
          MAX((regexp_match(member_number, '^KWT-' || to_char(now(), 'YYYY') || '-([0-9]+)$'))[1]::integer),
          0
        ) + 1 AS n
      FROM v9.memberships
      WHERE organization_id = ${organizationId}::uuid
        AND member_number LIKE 'KWT-' || to_char(now(), 'YYYY') || '-%'
    ),
    pending_row AS MATERIALIZED (
      SELECT id, member_number
      FROM v9.memberships
      WHERE organization_id = ${organizationId}::uuid
        AND person_id = ${personId}::uuid
        AND status = 'pending'
      LIMIT 1
    ),
    created AS (
      INSERT INTO v9.memberships (organization_id, person_id, member_number, status, valid_from)
      SELECT
        ${organizationId}::uuid,
        ${personId}::uuid,
        'KWT-' || to_char(now(), 'YYYY') || '-' || lpad((SELECT n FROM next_seq)::text, 4, '0'),
        'active',
        current_date
      FROM lock_key
      WHERE (SELECT id FROM pending_row) IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM v9.memberships AS existing
          WHERE existing.organization_id = ${organizationId}::uuid
            AND existing.person_id = ${personId}::uuid
            AND existing.status IN ('pending', 'active')
        )
      ON CONFLICT DO NOTHING
      RETURNING member_number
    ),
    promoted AS (
      UPDATE v9.memberships AS membership
      SET status = 'active',
          valid_from = COALESCE(membership.valid_from, current_date),
          member_number = COALESCE(
            membership.member_number,
            'KWT-' || to_char(now(), 'YYYY') || '-' || lpad((SELECT n FROM next_seq)::text, 4, '0')
          ),
          updated_at = now()
      WHERE membership.id = (SELECT id FROM pending_row)
      RETURNING membership.member_number
    )
    SELECT
      COALESCE(
        (SELECT member_number FROM created),
        (SELECT member_number FROM promoted),
        (SELECT member_number FROM v9.memberships
          WHERE organization_id = ${organizationId}::uuid
            AND person_id = ${personId}::uuid
            AND status = 'active'
          LIMIT 1)
      ) AS issued_number,
      EXISTS (SELECT 1 FROM created) AS created
  `);

  const row = rows[0];
  const memberNumber = row?.issued_number ?? null;
  if (memberNumber) {
    try {
      await sql`
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${organizationId}::uuid, NULL, 'membership.auto_activated', 'membership',
          ${personId},
          jsonb_build_object('member_number', ${memberNumber}::text,
            'note', 'keanggotaan otomatis saat verifikasi email — No ID diterbitkan sistem')
      `;
    } catch {
      // audit gagal tidak membatalkan keanggotaan yang sudah terbit
    }
  }
  return { memberNumber, created: row?.created === true };
}

/**
 * Menerbitkan keanggotaan otomatis untuk sebuah alamat email pendaftar:
 * akun bila ada, bila tidak orang terdaftar dengan email yang sama.
 */
export async function issueAutoMembershipByEmail(input: {
  organizationId: string;
  email: string;
}): Promise<AutoMembershipResult> {
  const sql = getV9Sql();
  const email = input.email.trim().toLowerCase();
  const rows = rowsFromResult<{ person_id: string | null }>(await sql`
    SELECT COALESCE(
      (SELECT person_id FROM v9.user_accounts WHERE lower(email) = ${email} LIMIT 1),
      (SELECT id FROM v9.people WHERE lower(email) = ${email} AND status = 'active'
        ORDER BY created_at ASC LIMIT 1)
    ) AS person_id
  `);
  const personId = rows[0]?.person_id ?? null;
  if (!personId) return { memberNumber: null, created: false };
  return issueAutoMembership({ organizationId: input.organizationId, personId });
}

export { NUMBER_RE };
