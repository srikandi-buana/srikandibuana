"use server";

import { createHash, randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { requireIdentity } from '@/lib/session';
import { hashPassword } from '@/lib/password';
import { memberMailConfiguration, sendMemberActivationEmail } from '@/lib/member-activation-email';
import { sendMemberRegistrationEmail } from '@/lib/member-registration-email';

export interface MemberInvitationState { ok: boolean; message: string; path?: string; }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Undangan portal anggota selalu memakai alamat email tersimpan yang sudah
 * diverifikasi. Email otomatis adalah jalur utama; tautan manual hanya tersedia
 * setelah petugas memberi attestasi pemeriksaan langsung. Tidak ada input email
 * tujuan dari petugas.
 */
export async function inviteMemberPortal(_previous: MemberInvitationState, form: FormData): Promise<MemberInvitationState> {
  const identity = await requireIdentity('membership:activate');
  const membershipId = String(form.get('membership_id') ?? '');
  if (!uuid.test(membershipId)) return { ok: false, message: 'Permintaan undangan tidak valid.' };
  const delivery = String(form.get('delivery') ?? 'email');
  if (delivery === 'manual') {
    if (form.get('manual_email_verified') !== 'yes') {
      return { ok: false, message: 'Verifikasi kepemilikan email secara langsung terlebih dahulu. Tanpa konfirmasi petugas, undangan manual tidak dibuat.' };
    }
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    try {
      const sql = getV9Sql();
      const created = rowsFromResult(await sql`
        WITH member AS MATERIALIZED (
          SELECT membership.id, membership.organization_id, membership.person_id, person.email
          FROM v9.memberships AS membership
          JOIN v9.people AS person ON person.id = membership.person_id
          JOIN v9.organizations AS organization ON organization.id = membership.organization_id
          WHERE membership.id = ${membershipId}::uuid
            AND membership.organization_id = ${identity.organizationId}
            AND membership.status = 'active'
            AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
            AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
            AND person.status = 'active' AND organization.status = 'active'
            AND person.email IS NOT NULL AND person.email_verified_at IS NOT NULL
            AND NOT EXISTS (
              SELECT 1 FROM v9.user_accounts
              WHERE person_id = membership.person_id OR lower(email) = lower(person.email)
            )
          FOR UPDATE OF membership
        ), revoked AS (
          UPDATE v9.member_portal_invitations
          SET revoked_at = now()
          WHERE membership_id IN (SELECT id FROM member)
            AND consumed_at IS NULL AND revoked_at IS NULL
          RETURNING id
        ), invitation AS (
          INSERT INTO v9.member_portal_invitations(
            organization_id, membership_id, email, token_hash, created_by, delivery_method
          )
          SELECT organization_id, id, email, ${tokenHash}, ${identity.userId}, 'manual'
          FROM member
          WHERE (SELECT count(*) FROM revoked) >= 0
          RETURNING id, organization_id
        ), audit AS (
          INSERT INTO v9.audit_events(
            organization_id, actor_user_id, action, entity_type, entity_id, after_state
          )
          SELECT organization_id, ${identity.userId}, 'member.portal.invited',
            'membership', ${membershipId},
            jsonb_build_object(
              'invitation_id', id,
              'delivery_method', 'manual',
              'contact_ownership_verified', true
            )
          FROM invitation
          RETURNING id
        )
        SELECT invitation.id FROM invitation JOIN audit ON true
      `);
      if (!created.length) {
        return { ok: false, message: 'Undangan manual tidak dibuat. Pastikan anggota aktif, email tercatat dan telah diverifikasi, serta belum memiliki akun.' };
      }
      return {
        ok: true,
        path: `/aktivasi-anggota/${token}`,
        message: 'Undangan pribadi siap diserahkan langsung kepada pemilik alamat email yang telah diperiksa petugas. Tautan berlaku 48 jam dan hanya sekali pakai. Jangan kirim ke grup atau pihak lain.',
      };
    } catch {
      console.warn('[member-onboarding] Manual invitation not persisted');
      return { ok: false, message: 'Undangan manual belum dapat dibuat. Periksa koneksi, migrasi 0046/0047/0054, dan izin akun petugas.' };
    }
  }
  if (delivery !== 'email') return { ok: false, message: 'Metode undangan tidak dikenal.' };
  try { memberMailConfiguration(); }
  catch { return { ok: false, message: 'Email otomatis belum dikonfigurasi. Periksa akun pengirim, App Password, dan MEMBER_ACTIVATION_ORIGIN pada pengaturan server.' }; }
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH member AS MATERIALIZED (
        SELECT membership.id, membership.organization_id, membership.person_id, person.email
        FROM v9.memberships AS membership JOIN v9.people AS person ON person.id = membership.person_id
        JOIN v9.organizations AS organization ON organization.id = membership.organization_id
        WHERE membership.id = ${membershipId}::uuid AND membership.organization_id = ${identity.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
          AND person.status = 'active' AND organization.status = 'active'
          AND person.email IS NOT NULL AND person.email_verified_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM v9.user_accounts WHERE person_id = membership.person_id OR lower(email) = lower(person.email))
        FOR UPDATE OF membership
      ), revoked AS (
        UPDATE v9.member_portal_invitations SET revoked_at = now()
        WHERE membership_id IN (SELECT id FROM member) AND consumed_at IS NULL AND revoked_at IS NULL
        RETURNING id
      ), invitation AS (
        INSERT INTO v9.member_portal_invitations(organization_id,membership_id,email,token_hash,created_by,delivery_method)
        SELECT organization_id,id,email,${tokenHash},${identity.userId},'email' FROM member
        WHERE (SELECT count(*) FROM revoked) >= 0
        RETURNING id,organization_id,email
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${identity.userId},'member.portal.invited','membership',${membershipId},
          jsonb_build_object('invitation_id',id,'email_from_registration',true,'delivery_method','email') FROM invitation RETURNING id
      ) SELECT invitation.id, invitation.email FROM invitation JOIN audit ON true
    `;
    const rows = rowsFromResult<{ id: string; email: string }>(result);
    if (!rows.length) return { ok: false, message: 'Undangan tidak dibuat. Syaratnya: keanggotaan aktif, email pendaftaran sudah diverifikasi pemiliknya, dan akun belum ada. Jika email belum diverifikasi, kirim ulang tautan verifikasi; jika belum tercatat, arahkan anggota ke formulir pendaftaran.' };
    const accepted = await sendMemberActivationEmail(rows[0].email, token);
    if (!accepted) {
      await sql`
        WITH revoked AS (
          UPDATE v9.member_portal_invitations SET revoked_at = now()
          WHERE token_hash = ${tokenHash} AND organization_id = ${identity.organizationId}
            AND consumed_at IS NULL AND revoked_at IS NULL RETURNING id,organization_id
        ), audit AS (
          INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
          SELECT organization_id,${identity.userId},'member.portal.email_failed','member_invitation',id::text,
            jsonb_build_object('smtp_accepted',false) FROM revoked RETURNING id
        ) SELECT id FROM audit
      `;
      return { ok: false, message: 'SMTP tidak mengonfirmasi penerimaan email. Undangan baru dinonaktifkan. Periksa App Password/koneksi, lalu kirim ulang; tidak ada klaim email berhasil masuk.' };
    }
    const recorded = await sql`
      WITH delivered AS (
        UPDATE v9.member_portal_invitations SET smtp_accepted_at = now()
        WHERE token_hash = ${tokenHash} AND organization_id = ${identity.organizationId}
          AND delivery_method = 'email' AND revoked_at IS NULL AND consumed_at IS NULL AND expires_at > now()
        RETURNING id,organization_id
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${identity.userId},'member.portal.email_accepted','member_invitation',id::text,
          jsonb_build_object('smtp_accepted',true) FROM delivered RETURNING id
      ) SELECT id FROM audit
    `;
    if (!rowsFromResult(recorded).length) return { ok: false, message: 'Email sempat diterima SMTP tetapi undangan sudah berubah/tidak aktif. Kirim ulang undangan; jangan gunakan link lama.' };
    return { ok: true, message: 'Server email menerima pesan aktivasi untuk dikirim ke alamat pendaftaran anggota yang terverifikasi. Minta anggota memeriksa Inbox/Spam. Ini belum membuktikan pesan masuk kotak penerima. Link berlaku 48 jam, sekali pakai; pemilik email membuat kata sandi sendiri.' };
  } catch {
    console.warn('[member-onboarding] Invitation or email processing failed');
    return { ok: false, message: 'Pembuatan/pengiriman undangan belum tuntas. Periksa koneksi dan migrasi 0046/0047/0053. Jika email sempat tiba, link mungkin belum aktif; ulangi dari petugas.' };
  }
}

/**
 * Kirim ulang tautan verifikasi email pendaftaran (satu klik, tanpa input).
 * Tautan baru menggantikan yang lama; setelah pemilik memverifikasi, tombol
 * undangan portal aktif otomatis.
 */
export async function resendMemberEmailVerification(_previous: MemberInvitationState, form: FormData): Promise<MemberInvitationState> {
  const identity = await requireIdentity('membership:activate');
  const membershipId = String(form.get('membership_id') ?? '');
  if (!uuid.test(membershipId)) return { ok: false, message: 'Permintaan tidak valid.' };
  try { memberMailConfiguration(); }
  catch { return { ok: false, message: 'Email otomatis belum dikonfigurasi. Periksa akun pengirim, App Password, dan MEMBER_ACTIVATION_ORIGIN pada pengaturan server.' }; }
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ email: string }>(await sql`
      WITH member AS MATERIALIZED (
        SELECT person.full_name, person.phone, membership.organization_id
        FROM v9.memberships AS membership JOIN v9.people AS person ON person.id = membership.person_id
        WHERE membership.id = ${membershipId}::uuid AND membership.organization_id = ${identity.organizationId}
          AND person.status = 'active'
      ), target AS (
        SELECT interest.id
        FROM v9.membership_interests AS interest, member
        WHERE interest.organization_id = member.organization_id
          AND lower(interest.applicant_name) = lower(member.full_name)
          AND interest.phone = member.phone
          AND interest.email IS NOT NULL
          AND interest.email_verified_at IS NULL
        ORDER BY interest.created_at DESC
        LIMIT 1
      ), rotated AS (
        UPDATE v9.membership_interests AS interest
        SET email_token_hash = ${tokenHash}, email_token_expires_at = now() + interval '48 hours', updated_at = now()
        FROM target
        WHERE interest.id = target.id
        RETURNING interest.email
      )
      SELECT email FROM rotated
    `);
    if (!rows.length) return { ok: false, message: 'Tidak ada pendaftaran dengan email yang menunggu verifikasi untuk anggota ini. Jika email belum tercatat, arahkan anggota ke formulir pendaftaran.' };
    const accepted = await sendMemberRegistrationEmail(rows[0].email, token);
    return accepted
      ? { ok: true, message: 'Tautan verifikasi dikirim ulang ke email pendaftaran anggota. Berlaku 48 jam, sekali pakai; tautan lama tidak berlaku. Setelah anggota memverifikasi, tombol undangan portal aktif otomatis.' }
      : { ok: false, message: 'SMTP tidak mengonfirmasi penerimaan. Tidak ada klaim email berhasil masuk; ulangi beberapa saat lagi.' };
  } catch {
    console.warn('[member-onboarding] Resend verification failed');
    return { ok: false, message: 'Pengiriman ulang belum tuntas. Periksa koneksi; tidak ada perubahan yang dicatat.' };
  }
}

export async function activateMemberPortal(_previous: MemberInvitationState, form: FormData): Promise<MemberInvitationState> {
  const token = String(form.get('token') ?? '');
  const password = String(form.get('password') ?? '');
  if (!/^[a-f0-9]{64}$/.test(token) || password.length < 12 || password.length > 256 || password !== form.get('confirmation'))
    return { ok: false, message: 'Link tidak valid atau kata sandi belum sesuai. Gunakan 12–256 karakter dan ulangi dengan sama.' };
  const tokenHash = createHash('sha256').update(token).digest('hex');
  try {
    const sql = getV9Sql();
    // Reject invalid capabilities before doing expensive password hashing.
    const valid = rowsFromResult(await sql`SELECT id FROM v9.member_portal_invitations
      WHERE token_hash = ${tokenHash} AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at > now()
        AND (delivery_method = 'manual' OR smtp_accepted_at IS NOT NULL) LIMIT 1`);
    if (!valid.length) return { ok: false, message: 'Undangan tidak berlaku, sudah dipakai, atau kedaluwarsa. Minta undangan baru kepada Sekretariat.' };
    const passwordHash = await hashPassword(password);
    const result = await sql`
      WITH invitation AS MATERIALIZED (
        SELECT invite.id,invite.email,invite.organization_id,invite.delivery_method,invite.pending_assignment,member.person_id
        FROM v9.member_portal_invitations AS invite
        JOIN v9.memberships AS member ON member.id = invite.membership_id AND member.organization_id = invite.organization_id
        JOIN v9.people AS person ON person.id = member.person_id
        JOIN v9.organizations AS organization ON organization.id = invite.organization_id
        WHERE invite.token_hash = ${tokenHash} AND invite.consumed_at IS NULL AND invite.revoked_at IS NULL AND invite.expires_at > now()
          AND (invite.delivery_method = 'manual' OR invite.smtp_accepted_at IS NOT NULL)
          AND member.status = 'active'
          AND (member.valid_from IS NULL OR member.valid_from <= current_date)
          AND (member.valid_until IS NULL OR member.valid_until >= current_date)
          AND person.status = 'active' AND organization.status = 'active'
          AND NOT EXISTS (SELECT 1 FROM v9.user_accounts WHERE person_id = member.person_id OR lower(email) = invite.email)
        FOR UPDATE OF invite,member
      ), account AS (
        INSERT INTO v9.user_accounts(person_id,email,password_hash,status,email_verified_at,must_change_password,password_changed_at)
        SELECT person_id,email,${passwordHash},'active',now(),false,now() FROM invitation
        RETURNING id
      ), assignment AS (
        INSERT INTO v9.role_assignments(organization_id,user_id,role_key,scope_kind)
        SELECT invitation.organization_id,account.id,'member','self' FROM invitation CROSS JOIN account RETURNING id
      ), officer_assignment AS (
        INSERT INTO v9.role_assignments (
          organization_id, user_id, role_key, scope_kind, scope_unit_id,
          conditions, is_active, valid_from, valid_until
        )
        SELECT
          invitation.organization_id, account.id,
          invitation.pending_assignment->>'role_key',
          invitation.pending_assignment->>'scope_kind',
          NULLIF(invitation.pending_assignment->>'scope_unit_id','')::uuid,
          jsonb_build_object(
            'sk_nomor', invitation.pending_assignment->>'sk_nomor',
            'sk_tanggal', invitation.pending_assignment->>'sk_tanggal',
            'catatan', invitation.pending_assignment->>'catatan',
            'appointed_via', 'officer_invitation'
          ),
          true,
          (invitation.pending_assignment->>'valid_from')::date,
          NULLIF(invitation.pending_assignment->>'valid_until','')::date
        FROM invitation CROSS JOIN account
        WHERE invitation.pending_assignment IS NOT NULL
          AND invitation.pending_assignment ? 'role_key'
          AND invitation.pending_assignment->>'valid_from' IS NOT NULL
          AND invitation.pending_assignment->>'sk_nomor' IS NOT NULL
        RETURNING id
      ), officer_audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT invitation.organization_id,account.id,'role_assignment.created','role_assignment',officer_assignment.id::text,
          jsonb_build_object(
            'user_id',account.id,
            'role_key',invitation.pending_assignment->>'role_key',
            'sk_nomor',invitation.pending_assignment->>'sk_nomor',
            'sk_tanggal',invitation.pending_assignment->>'sk_tanggal',
            'appointed_via','officer_invitation',
            'invitation_id',invitation.id
          )
        FROM invitation CROSS JOIN account CROSS JOIN officer_assignment
        RETURNING id
      ), consumed AS (
        UPDATE v9.member_portal_invitations AS invite SET consumed_at = now()
        FROM invitation,assignment WHERE invite.id = invitation.id RETURNING invite.id
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT invitation.organization_id,account.id,'member.portal.activated','user_account',account.id::text,
          jsonb_build_object('invitation_id',consumed.id,'role','member','verification_method',CASE WHEN invitation.delivery_method = 'email' THEN 'email_link' ELSE 'staff_verified_contact_invitation' END)
        FROM invitation CROSS JOIN account CROSS JOIN consumed RETURNING id
      ) SELECT account.id FROM account JOIN audit ON true
    `;
    if (!rowsFromResult(result).length) return { ok: false, message: 'Aktivasi tidak dapat dilanjutkan. Undangan/status anggota mungkin berubah atau akun sudah tersedia. Hubungi Sekretariat.' };
    revalidatePath('/app/sekretariat/anggota');
    return { ok: true, message: 'Akun berhasil diaktifkan. Masuk menggunakan email undangan dan kata sandi yang baru Anda buat.' };
  } catch {
    console.warn('[member-onboarding] Activation not persisted');
    return { ok: false, message: 'Akun belum berhasil dibuat. Coba kembali atau minta Sekretariat memeriksa undangan; jangan menganggap aktivasi berhasil.' };
  }
}
