"use server";

import { createHash, randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { requireIdentity } from '@/lib/session';
import { hashPassword } from '@/lib/password';
import { memberMailConfiguration, sendMemberActivationEmail } from '@/lib/member-activation-email';

export interface MemberInvitationState { ok: boolean; message: string; path?: string; }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function inviteMemberPortal(_previous: MemberInvitationState, form: FormData): Promise<MemberInvitationState> {
  const identity = await requireIdentity('membership:activate');
  const membershipId = String(form.get('membership_id') ?? '');
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!uuid.test(membershipId) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || form.get('verified') !== 'yes')
    return { ok: false, message: 'Periksa email dan konfirmasi pencocokan identitas anggota.' };
  const delivery = String(form.get('delivery') ?? 'email');
  if (!['email','manual'].includes(delivery) || (delivery === 'manual' && form.get('manual_email_verified') !== 'yes'))
    return { ok: false, message: 'Pilih metode pengiriman. Untuk jalur manual, petugas wajib memverifikasi kepemilikan email secara terpisah.' };
  if (delivery === 'email') {
    try { memberMailConfiguration(); }
    catch { return { ok: false, message: 'Email otomatis belum dikonfigurasi. Periksa akun pengirim, App Password, dan MEMBER_ACTIVATION_ORIGIN pada environment server. Link lama tidak diubah; tidak beralih ke manual secara diam-diam.' }; }
  }
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH member AS MATERIALIZED (
        SELECT membership.id, membership.organization_id, membership.person_id
        FROM v9.memberships AS membership JOIN v9.people AS person ON person.id = membership.person_id
        JOIN v9.organizations AS organization ON organization.id = membership.organization_id
        WHERE membership.id = ${membershipId}::uuid AND membership.organization_id = ${identity.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
          AND person.status = 'active' AND organization.status = 'active'
          AND NOT EXISTS (SELECT 1 FROM v9.user_accounts WHERE person_id = membership.person_id OR lower(email) = ${email})
        FOR UPDATE OF membership
      ), revoked AS (
        UPDATE v9.member_portal_invitations SET revoked_at = now()
        WHERE membership_id IN (SELECT id FROM member) AND consumed_at IS NULL AND revoked_at IS NULL
        RETURNING id
      ), invitation AS (
        INSERT INTO v9.member_portal_invitations(organization_id,membership_id,email,token_hash,created_by,delivery_method)
        SELECT organization_id,id,${email},${tokenHash},${identity.userId},${delivery} FROM member
        WHERE (SELECT count(*) FROM revoked) >= 0
        RETURNING id,organization_id
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${identity.userId},'member.portal.invited','membership',${membershipId},
          jsonb_build_object('invitation_id',id,'identity_checked_by_staff',true,'delivery_method',${delivery}::text) FROM invitation RETURNING id
      ) SELECT invitation.id FROM invitation JOIN audit ON true
    `;
    if (!rowsFromResult(result).length) return { ok: false, message: 'Undangan tidak dibuat. Anggota harus aktif dan belum memiliki akun. Jika akun sudah ada, gunakan proses akses akun yang sudah terdaftar, bukan membuat ulang.' };
    if (delivery === 'email') {
      const accepted = await sendMemberActivationEmail(email, token);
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
        return { ok: false, message: 'SMTP tidak mengonfirmasi penerimaan email. Undangan baru dinonaktifkan. Periksa App Password/koneksi, lalu buat undangan baru; tidak ada klaim email berhasil masuk.' };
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
      if (!rowsFromResult(recorded).length) return { ok: false, message: 'Email sempat diterima SMTP tetapi undangan sudah berubah/tidak aktif. Buat undangan baru; jangan gunakan link lama.' };
      return { ok: true, message: 'Server email menerima pesan aktivasi untuk dikirim ke alamat anggota. Minta anggota memeriksa Inbox/Spam. Ini belum membuktikan pesan masuk kotak penerima. Link berlaku 48 jam, sekali pakai; pemilik email membuat kata sandi sendiri.' };
    }
    return { ok: true, message: 'Undangan berlaku 48 jam, sekali pakai. Link lama dibatalkan. Kirim secara pribadi hanya kepada pemilik email terverifikasi; sistem tidak mengirim email/WhatsApp otomatis.', path: `/aktivasi-anggota/${token}` };
  } catch {
    console.warn('[member-onboarding] Invitation or email processing failed');
    return { ok: false, message: 'Pembuatan/pengiriman undangan belum tuntas. Periksa koneksi dan migrasi 0046/0047. Jika email sempat tiba, link mungkin belum aktif; ulangi dari petugas.' };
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
        SELECT invite.id,invite.email,invite.organization_id,invite.delivery_method,member.person_id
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
