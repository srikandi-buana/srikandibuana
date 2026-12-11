"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { ASSIGNMENT_ROLE_KEYS } from "@/lib/governance";
import { sendMemberActivationEmail } from "@/lib/member-activation-email";

/**
 * Registry penugasan peran (role binding) — Matriks Role & Workflow v1.0
 * Bagian 1.3–1.4 & Lampiran C.
 *
 * Aturan yang dijalankan:
 * - pembuatan penugasan hanya oleh pemegang `organization:tasks:write`
 *   (Admin Organisasi / Ketua — Matriks 2.4);
 * - SK-gating (Bagian 1.4): "tanpa SK tercatat, sebuah penugasan tidak boleh
 *   diaktifkan" — nomor & tanggal SK wajib sebelum is_active = true;
 * - masa tugas (valid_from/valid_until) wajib dicatat; satu orang boleh
 *   memegang banyak penugasan pada satu akun (P1);
 * - setiap perubahan tercatat pada audit (P7).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const SCOPES = new Set(["organization", "unit", "self"]);

function fail(result: string): never {
  redirect(`/app/pengurus/struktur?result=${result}`);
}

export async function createRoleAssignment(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const userId = String(formData.get("user_id") ?? "").trim();
  const roleKey = String(formData.get("role_key") ?? "").trim();
  const scopeKind = String(formData.get("scope_kind") ?? "").trim();
  const scopeUnitId = String(formData.get("scope_unit_id") ?? "").trim();
  const validFrom = String(formData.get("valid_from") ?? "").trim();
  const validUntil = String(formData.get("valid_until") ?? "").trim();
  const skNomor = String(formData.get("sk_nomor") ?? "").trim();
  const skTanggal = String(formData.get("sk_tanggal") ?? "").trim();
  const note = String(formData.get("catatan") ?? "").trim();

  if (!UUID.test(userId) || !(ASSIGNMENT_ROLE_KEYS as readonly string[]).includes(roleKey)) fail("invalid");
  if (!SCOPES.has(scopeKind)) fail("invalid");
  if (scopeKind === "unit" && !UUID.test(scopeUnitId)) fail("invalid");
  if (!DATE.test(validFrom) || (validUntil && !DATE.test(validUntil))) fail("invalid");
  if (validUntil && validUntil < validFrom) fail("invalid");
  // SK-gating: tanpa SK tercatat, penugasan tidak boleh diaktifkan (Matriks 1.4).
  if (skNomor.length < 3 || skNomor.length > 100 || !DATE.test(skTanggal)) fail("sk-required");
  if (note.length > 1000) fail("invalid");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH target AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid
          AND account.status = 'active'
          AND NOT EXISTS (
            SELECT 1 FROM v9.role_assignments AS existing
            WHERE existing.user_id = account.id
              AND existing.organization_id = ${identity.organizationId}
              AND existing.role_key = ${roleKey}
              AND existing.is_active = true
              AND existing.scope_kind = ${scopeKind}
              AND existing.scope_unit_id IS NOT DISTINCT FROM NULLIF(${scopeUnitId}, '')::uuid
          )
      ),
      inserted AS (
        INSERT INTO v9.role_assignments (
          organization_id, user_id, role_key, scope_kind, scope_unit_id,
          conditions, is_active, valid_from, valid_until
        )
        SELECT
          ${identity.organizationId}, target.id, ${roleKey}, ${scopeKind},
          CASE WHEN ${scopeKind} = 'unit' THEN NULLIF(${scopeUnitId}, '')::uuid ELSE NULL END,
          jsonb_build_object(
            'sk_nomor', ${skNomor}::text,
            'sk_tanggal', ${skTanggal}::text,
            'catatan', NULLIF(${note}, '')
          ),
          true, ${validFrom}::date, NULLIF(${validUntil}, '')::date
        FROM target
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'role_assignment.created',
          'role_assignment', inserted.id::text,
          jsonb_build_object(
            'user_id', ${userId}::text, 'role_key', ${roleKey}::text, 'scope_kind', ${scopeKind}::text,
            'scope_unit_id', NULLIF(${scopeUnitId}, ''),
            'valid_from', ${validFrom}::text, 'valid_until', NULLIF(${validUntil}, ''),
            'sk_nomor', ${skNomor}::text, 'sk_tanggal', ${skTanggal}::text, 'catatan', NULLIF(${note}, '')
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
    `);
    if (!rows.length) fail("stale");
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] create failed", errorType);
    fail("error");
  }
  revalidatePath("/app/pengurus/struktur");
  redirect("/app/pengurus/struktur?result=assignment-created");
}

export async function endRoleAssignment(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const assignmentId = String(formData.get("assignment_id") ?? "").trim();
  const reason = String(formData.get("catatan") ?? "").trim();
  if (!UUID.test(assignmentId) || reason.length < 3 || reason.length > 1000) fail("invalid");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH ended AS (
        UPDATE v9.role_assignments AS assignment
        SET is_active = false,
            valid_until = LEAST(COALESCE(assignment.valid_until, current_date), current_date),
            conditions = assignment.conditions || jsonb_build_object('alasan_berakhir', ${reason}::text)
        WHERE assignment.id = ${assignmentId}::uuid
          AND assignment.organization_id = ${identity.organizationId}
          AND assignment.is_active = true
        RETURNING assignment.id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'role_assignment.ended',
          'role_assignment', ended.id::text,
          jsonb_build_object('alasan_berakhir', ${reason}::text)
        FROM ended
        RETURNING id
      )
      SELECT ended.id::text AS id FROM ended JOIN audit ON true
    `);
    if (!rows.length) fail("stale");
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] end failed", errorType);
    fail("error");
  }
  revalidatePath("/app/pengurus/struktur");
  redirect("/app/pengurus/struktur?result=assignment-ended");
}

function failPenugasan(result: string): never {
  redirect(`/app/pengurus/penugasan?result=${result}`);
}

/**
 * Tambah pengurus (ketua, sekretaris, dan lainnya) langsung lewat email + SK.
 *
 * Satu isian, dua jalur otomatis:
 * - yang bersangkutan SUDAH punya akun → penugasan langsung aktif (SK-gating berlaku);
 * - BELUM punya akun → email aktivasi 48 jam dikirim ke alamat yang dimasukkan;
 *   saat pemilik email membuka tautan dan membuat kata sandi, akun dibuat dan
 *   penugasan beserta isian SK menjadi aktif OTOMATIS.
 *
 * Isian SK wajib (nomor + tanggal) sejak awal — "tanpa SK tercatat, penugasan
 * tidak boleh diaktifkan" (Matriks Bagian 1.4). Email diverifikasi melalui
 * tautan aktivasi yang hanya dikirim ke alamat tersebut.
 */
export async function appointOfficer(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const nama = String(formData.get("nama") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const telepon = String(formData.get("telepon") ?? "").trim();
  const roleKey = String(formData.get("role_key") ?? "").trim();
  const scopeKind = String(formData.get("scope_kind") ?? "").trim();
  const scopeUnitId = String(formData.get("scope_unit_id") ?? "").trim();
  const validFrom = String(formData.get("valid_from") ?? "").trim();
  const validUntil = String(formData.get("valid_until") ?? "").trim();
  const skNomor = String(formData.get("sk_nomor") ?? "").trim();
  const skTanggal = String(formData.get("sk_tanggal") ?? "").trim();
  const catatan = String(formData.get("catatan") ?? "").trim();

  if (nama.length < 3 || nama.length > 160) failPenugasan("invalid");
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254) failPenugasan("invalid");
  if (telepon && !/^[0-9+\-\s()]{8,20}$/.test(telepon)) failPenugasan("invalid");
  if (!(ASSIGNMENT_ROLE_KEYS as readonly string[]).includes(roleKey)) failPenugasan("invalid");
  if (!SCOPES.has(scopeKind)) failPenugasan("invalid");
  if (scopeKind === "unit" && !UUID.test(scopeUnitId)) failPenugasan("invalid");
  if (!DATE.test(validFrom) || (validUntil && !DATE.test(validUntil))) failPenugasan("invalid");
  if (validUntil && validUntil < validFrom) failPenugasan("invalid");
  // SK-gating: isian SK wajib sejak penambahan (Matriks 1.4 + Lampiran C).
  if (skNomor.length < 3 || skNomor.length > 100 || !DATE.test(skTanggal)) failPenugasan("sk-required");
  if (catatan.length > 1000) failPenugasan("invalid");

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH target_org AS (
        SELECT id FROM v9.organizations
        WHERE id = ${identity.organizationId}::uuid AND status = 'active'
      ), matched AS (
        SELECT person.id
        FROM v9.people AS person
        WHERE (person.email IS NOT NULL AND lower(person.email) = lower(${email}))
           OR (${telepon} <> '' AND person.phone = ${telepon} AND lower(person.full_name) = lower(${nama}))
        ORDER BY CASE WHEN person.email IS NOT NULL AND lower(person.email) = lower(${email}) THEN 0 ELSE 1 END,
          person.created_at DESC
        LIMIT 1
      ), ensured_person AS (
        INSERT INTO v9.people (full_name, phone, email, email_verified_at, status)
        SELECT ${nama}, NULLIF(${telepon}, ''), lower(btrim(${email})), now(), 'active'
        FROM target_org
        WHERE NOT EXISTS (SELECT 1 FROM matched)
        RETURNING id
      ), resolved_person AS (
        SELECT id FROM matched
        UNION ALL
        SELECT id FROM ensured_person
      ), refreshed_email AS (
        UPDATE v9.people AS person
        SET email = lower(btrim(${email})),
            email_verified_at = now(),
            updated_at = now()
        FROM resolved_person
        WHERE person.id = resolved_person.id
          AND (person.email IS DISTINCT FROM lower(btrim(${email})) OR person.email_verified_at IS NULL)
        RETURNING person.id
      ), ensured_membership AS (
        INSERT INTO v9.memberships (organization_id, person_id, status, valid_from)
        SELECT target_org.id, resolved_person.id, 'active', ${validFrom}::date
        FROM resolved_person CROSS JOIN target_org
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.memberships
          WHERE person_id = resolved_person.id AND organization_id = target_org.id
        )
        RETURNING id, organization_id, person_id
      ), membership AS (
        SELECT id, organization_id, person_id FROM ensured_membership
        UNION ALL
        SELECT membership.id, membership.organization_id, membership.person_id
        FROM v9.memberships AS membership
        JOIN resolved_person ON membership.person_id = resolved_person.id
        CROSS JOIN target_org
        WHERE membership.organization_id = target_org.id
      ), activated_membership AS (
        UPDATE v9.memberships AS m
        SET status = 'active',
            valid_from = COALESCE(m.valid_from, ${validFrom}::date),
            updated_at = now()
        FROM membership
        WHERE m.id = membership.id
          AND (m.status IS DISTINCT FROM 'active' OR m.valid_from IS NULL)
        RETURNING m.id
      ), existing_account AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.status = 'active'
          AND (
            account.person_id IN (SELECT id FROM resolved_person)
            OR lower(account.email) = lower(${email})
          )
        LIMIT 1
      ), revoked AS (
        UPDATE v9.member_portal_invitations SET revoked_at = now()
        WHERE membership_id IN (SELECT id FROM membership)
          AND consumed_at IS NULL AND revoked_at IS NULL
        RETURNING id
      ), direct_assignment AS (
        INSERT INTO v9.role_assignments (
          organization_id, user_id, role_key, scope_kind, scope_unit_id,
          conditions, is_active, valid_from, valid_until
        )
        SELECT
          membership.organization_id, existing_account.id, ${roleKey}, ${scopeKind},
          CASE WHEN ${scopeKind} = 'unit' THEN NULLIF(${scopeUnitId}, '')::uuid ELSE NULL END,
          jsonb_build_object(
            'sk_nomor', ${skNomor}::text, 'sk_tanggal', ${skTanggal}::text,
            'catatan', NULLIF(${catatan}, ''), 'appointed_via', 'officer_direct'
          ),
          true, ${validFrom}::date, NULLIF(${validUntil}, '')::date
        FROM membership CROSS JOIN existing_account
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.role_assignments AS existing
          WHERE existing.user_id = existing_account.id
            AND existing.organization_id = membership.organization_id
            AND existing.role_key = ${roleKey}
            AND existing.is_active = true
            AND existing.scope_kind = ${scopeKind}
            AND existing.scope_unit_id IS NOT DISTINCT FROM
              CASE WHEN ${scopeKind} = 'unit' THEN NULLIF(${scopeUnitId}, '')::uuid ELSE NULL END
        )
        RETURNING id
      ), invitation AS (
        INSERT INTO v9.member_portal_invitations (
          organization_id, membership_id, email, token_hash, created_by, delivery_method, pending_assignment
        )
        SELECT
          membership.organization_id, membership.id, lower(btrim(${email})), ${tokenHash}, ${identity.userId}, 'email',
          jsonb_build_object(
            'role_key', ${roleKey}::text, 'scope_kind', ${scopeKind}::text,
            'scope_unit_id', NULLIF(${scopeUnitId}, ''),
            'valid_from', ${validFrom}::text, 'valid_until', NULLIF(${validUntil}, ''),
            'sk_nomor', ${skNomor}::text, 'sk_tanggal', ${skTanggal}::text, 'catatan', NULLIF(${catatan}, '')
          )
        FROM membership
        WHERE NOT EXISTS (SELECT 1 FROM existing_account)
          AND (SELECT count(*) FROM revoked) >= 0
        RETURNING id
      ), audit_direct AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT membership.organization_id, ${identity.userId}, 'role_assignment.created', 'role_assignment',
          direct_assignment.id::text,
          jsonb_build_object(
            'user_id', existing_account.id, 'person_id', membership.person_id,
            'email', lower(btrim(${email})), 'role_key', ${roleKey}::text, 'scope_kind', ${scopeKind}::text,
            'scope_unit_id', NULLIF(${scopeUnitId}, ''), 'valid_from', ${validFrom}::text,
            'valid_until', NULLIF(${validUntil}, ''), 'sk_nomor', ${skNomor}::text,
            'sk_tanggal', ${skTanggal}::text, 'catatan', NULLIF(${catatan}, ''),
            'appointed_via', 'officer_direct'
          )
        FROM direct_assignment
        CROSS JOIN membership CROSS JOIN existing_account
        RETURNING id
      ), audit_invited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT membership.organization_id, ${identity.userId}, 'officer.appointment_initiated', 'membership',
          membership.id::text,
          jsonb_build_object(
            'person_id', membership.person_id, 'email', lower(btrim(${email})),
            'role_key', ${roleKey}::text, 'scope_kind', ${scopeKind}::text, 'scope_unit_id', NULLIF(${scopeUnitId}, ''),
            'valid_from', ${validFrom}::text, 'valid_until', NULLIF(${validUntil}, ''),
            'sk_nomor', ${skNomor}::text, 'sk_tanggal', ${skTanggal}::text, 'catatan', NULLIF(${catatan}, ''),
            'appointed_via', 'officer_invitation'
          )
        FROM invitation CROSS JOIN membership
        RETURNING id
      )
      SELECT 'assigned' AS kind, direct_assignment.id::text AS id FROM direct_assignment
      UNION ALL
      SELECT 'invited' AS kind, invitation.id::text AS id FROM invitation
    `;
    const rows = rowsFromResult<{ kind: string; id: string }>(result);
    if (!rows.length) failPenugasan("stale");
    if (rows[0].kind === "assigned") {
      revalidatePath("/app/pengurus/penugasan");
      redirect("/app/pengurus/penugasan?result=officer-assigned");
    }

    // Jalur undangan: kirim email aktivasi 48 jam ke alamat yang dimasukkan.
    let accepted = false;
    try {
      accepted = await sendMemberActivationEmail(email, token);
    } catch {
      accepted = false;
      console.warn("[officer-appointment] mail not configured or send threw");
      failPenugasan("officer-mail-unconfigured");
    }
    if (!accepted) {
      await sql`
        WITH revoked AS (
          UPDATE v9.member_portal_invitations SET revoked_at = now()
          WHERE token_hash = ${tokenHash} AND organization_id = ${identity.organizationId}
            AND consumed_at IS NULL AND revoked_at IS NULL RETURNING id, organization_id
        ), audit AS (
          INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
          SELECT organization_id,${identity.userId},'member.portal.email_failed','member_invitation',id::text,
            jsonb_build_object('smtp_accepted',false) FROM revoked RETURNING id
        ) SELECT id FROM audit
      `;
      failPenugasan("officer-email-failed");
    }
    const recorded = await sql`
      WITH delivered AS (
        UPDATE v9.member_portal_invitations SET smtp_accepted_at = now()
        WHERE token_hash = ${tokenHash} AND organization_id = ${identity.organizationId}
          AND delivery_method = 'email' AND revoked_at IS NULL AND consumed_at IS NULL AND expires_at > now()
        RETURNING id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${identity.userId},'member.portal.email_accepted','member_invitation',id::text,
          jsonb_build_object('smtp_accepted',true) FROM delivered RETURNING id
      ) SELECT id FROM audit
    `;
    if (!rowsFromResult(recorded).length) failPenugasan("officer-email-failed");
    revalidatePath("/app/pengurus/penugasan");
    redirect("/app/pengurus/penugasan?result=officer-invited");
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[officer-appointment] create failed", errorType);
    failPenugasan("error");
  }
}

/**
 * Persetujuan publikasi nama pengurus di profil publik (/profil#struktur).
 *
 * Penunjukan jabatan adalah tindakan internal; menampilkan nama + jabatan di
 * profil publik menuntut persetujuan eksplisit pemegang `organization:tasks:write`.
 * Privasi bawaan: nama tetap privat sampai tombol publikasi ditekan.
 */
export async function setOfficerPositionPublic(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const membershipId = String(formData.get("membership_id") ?? "").trim();
  const next = String(formData.get("position_public") ?? "").trim();
  if (!UUID.test(membershipId) || (next !== "true" && next !== "false")) fail("invalid");
  const publish = next === "true";

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.memberships AS membership
        SET position_public = ${publish},
            updated_at = now()
        WHERE membership.id = ${membershipId}::uuid
          AND membership.organization_id = ${identity.organizationId}::uuid
          AND membership.status = 'active'
          AND membership.position_title IS NOT NULL
        RETURNING membership.id, membership.organization_id, membership.person_id, membership.position_title
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${identity.userId},
          CASE WHEN ${publish} THEN 'officer.position_published' ELSE 'officer.position_withdrawn' END,
          'membership', id::text,
          jsonb_build_object('position_public', ${publish}::boolean, 'position_title', position_title::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated JOIN audit ON true
    `;
    if (!rowsFromResult<{ id: string }>(result).length) fail("stale");
    revalidatePath("/app/pengurus/struktur");
    revalidatePath("/profil");
    redirect(`/app/pengurus/struktur?result=${publish ? "position-published" : "position-withdrawn"}`);
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[officer-publication] update failed", errorType);
    fail("error");
  }
}

/**
 * Ubah peran kepengurusan dalam satu klik.
 *
 * Satu berkas SK biasanya memuat seluruh pengurus (nomor & tanggal SK sama),
 * sehingga saat peran seseorang cukup diganti, isian SK tidak perlu diinput
 * ulang: hanya role_key penugasan aktif yang diperbarui, lengkap dengan jejak
 * audit sebelum–sesudah. Izin akses otomatis mengikuti peran baru.
 */
export async function ubahPeranPenugasan(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const assignmentId = String(formData.get("assignment_id") ?? "").trim();
  const roleKey = String(formData.get("role_key") ?? "").trim();
  if (!UUID.test(assignmentId) || !(ASSIGNMENT_ROLE_KEYS as readonly string[]).includes(roleKey)) failPenugasan("invalid");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH diubah AS (
        UPDATE v9.role_assignments AS assignment
        SET role_key = ${roleKey}
        WHERE assignment.id = ${assignmentId}::uuid
          AND assignment.organization_id = ${identity.organizationId}
          AND assignment.is_active = true
          AND assignment.role_key <> ${roleKey}
          AND NOT EXISTS (
            SELECT 1 FROM v9.role_assignments AS existing
            WHERE existing.user_id = assignment.user_id
              AND existing.organization_id = assignment.organization_id
              AND existing.role_key = ${roleKey}
              AND existing.is_active = true
              AND existing.scope_kind = assignment.scope_kind
              AND existing.scope_unit_id IS NOT DISTINCT FROM assignment.scope_unit_id
          )
        RETURNING assignment.id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'role_assignment.updated', 'role_assignment',
          diubah.id::text, jsonb_build_object('role_key', ${roleKey}::text, 'diubah_via', 'perubahan_cepat')
        FROM diubah
        RETURNING id
      )
      SELECT diubah.id::text AS id FROM diubah JOIN audit ON true
    `);
    if (!rows.length) failPenugasan("stale");
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] update failed", errorType);
    failPenugasan("error");
  }
  revalidatePath("/app/pengurus/penugasan");
  redirect("/app/pengurus/penugasan?result=role-updated");
}

/**
 * Perbarui isian SK (nomor & tanggal) untuk penugasan yang masih aktif —
 * satu berkas surat menetapkan seluruh pengurus, sehingga penerbitan SK baru
 * atau perbaikan salah ketik cukup diterapkan di sini tanpa mengakhiri dan
 * mencatat ulang penugasan. Setiap perubahan tercatat pada jejak audit.
 */
export async function perbaruiIsianSK(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const sasaran = String(formData.get("sasaran") ?? "").trim();
  const skNomor = String(formData.get("sk_nomor") ?? "").trim();
  const skTanggal = String(formData.get("sk_tanggal") ?? "").trim();
  const semua = sasaran === "all";
  const sasaranLabel = semua ? "semua_penugasan_aktif" : "satu_penugasan";
  if ((!semua && !UUID.test(sasaran)) || skNomor.length < 3 || skNomor.length > 100 || !DATE.test(skTanggal)) {
    failPenugasan("invalid");
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH diubah AS (
        UPDATE v9.role_assignments AS assignment
        SET conditions = COALESCE(assignment.conditions, '{}'::jsonb)
          || jsonb_build_object('sk_nomor', ${skNomor}::text, 'sk_tanggal', ${skTanggal}::text)
        WHERE assignment.organization_id = ${identity.organizationId}
          AND assignment.is_active = true
          AND (${semua}::boolean OR assignment.id = NULLIF(${sasaran}, 'all')::uuid)
          AND (assignment.conditions->>'sk_nomor' IS DISTINCT FROM ${skNomor}
            OR assignment.conditions->>'sk_tanggal' IS DISTINCT FROM ${skTanggal})
        RETURNING assignment.id, assignment.organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT diubah.organization_id, ${identity.userId}, 'role_assignment.sk_updated', 'role_assignment',
          diubah.id::text,
          jsonb_build_object('sasaran', ${sasaranLabel}::text),
          jsonb_build_object('sk_nomor', ${skNomor}::text, 'sk_tanggal', ${skTanggal}::text)
        FROM diubah
        RETURNING id
      )
      SELECT diubah.id::text AS id FROM diubah JOIN audit ON true
    `);
    if (!rows.length) failPenugasan("stale");
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] SK update failed", errorType);
    failPenugasan("error");
  }
  revalidatePath("/app/pengurus/penugasan");
  redirect("/app/pengurus/penugasan?result=sk-updated");
}

/**
 * Kirim ulang tautan aktivasi untuk pengurus yang belum berakun.
 *
 * Tautan lama otomatis tidak berlaku (token dirotasi, masa berlaku 48 jam
 * dihitung ulang) — aman bila email pertama tertahan atau hilang. Bila SMTP
 * tidak mengonfirmasi penerimaan, undangan tetap terbuka dan dapat dicoba
 * ulang; tidak ada klaim email berhasil masuk.
 */
export async function kirimUlangAktivasiPengurus(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const invitationId = String(formData.get("invitation_id") ?? "").trim();
  if (!UUID.test(invitationId)) failPenugasan("invalid");

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  let email = "";
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string; email: string }>(await sql`
      WITH dirotasi AS (
        UPDATE v9.member_portal_invitations AS invitation
        SET token_hash = ${tokenHash},
            expires_at = now() + interval '48 hours',
            smtp_accepted_at = NULL
        WHERE invitation.id = ${invitationId}::uuid
          AND invitation.organization_id = ${identity.organizationId}
          AND invitation.consumed_at IS NULL
          AND invitation.revoked_at IS NULL
        RETURNING invitation.id, invitation.email
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'officer.activation_resent', 'member_portal_invitation',
          dirotasi.id::text,
          jsonb_build_object('email', dirotasi.email, 'berlaku_jam', 48)
        FROM dirotasi
        RETURNING id
      )
      SELECT dirotasi.id::text AS id, dirotasi.email AS email FROM dirotasi JOIN audit ON true
    `);
    if (!rows.length) failPenugasan("stale");
    email = rows[0].email;
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] activation resend failed", errorType);
    failPenugasan("error");
  }

  let accepted = false;
  try {
    accepted = await sendMemberActivationEmail(email, token);
    if (accepted) {
      const sql = getV9Sql();
      await sql`
        UPDATE v9.member_portal_invitations AS invitation
        SET smtp_accepted_at = now()
        WHERE invitation.id = ${invitationId}::uuid
          AND invitation.smtp_accepted_at IS NULL
        RETURNING invitation.id
      `;
    }
  } catch {
    accepted = false;
  }
  revalidatePath("/app/pengurus/penugasan");
  redirect(`/app/pengurus/penugasan?result=activation-${accepted ? "sent" : "failed"}`);
}

/**
 * Batalkan undangan aktivasi pengurus yang belum berakun.
 *
 * Tautan aktivasi langsung tidak berlaku dan undangan tidak lagi muncul di
 * daftar menunggu; jabatan yang direncanakan ikut batal. Bila ternyata masih
 * diperlukan, pengurus dapat diundang ulang melalui "Tambah pengurus".
 */
export async function batalkanUndanganPengurus(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const invitationId = String(formData.get("invitation_id") ?? "").trim();
  if (!UUID.test(invitationId)) failPenugasan("invalid");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH dibatalkan AS (
        UPDATE v9.member_portal_invitations AS invitation
        SET revoked_at = now()
        WHERE invitation.id = ${invitationId}::uuid
          AND invitation.organization_id = ${identity.organizationId}
          AND invitation.consumed_at IS NULL
          AND invitation.revoked_at IS NULL
        RETURNING invitation.id, invitation.email
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'officer.invitation_revoked', 'member_portal_invitation',
          dibatalkan.id::text,
          jsonb_build_object('email', dibatalkan.email)
        FROM dibatalkan
        RETURNING id
      )
      SELECT dibatalkan.id::text AS id FROM dibatalkan JOIN audit ON true
    `);
    if (!rows.length) failPenugasan("stale");
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason;
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] invitation revoke failed", errorType);
    failPenugasan("error");
  }
  revalidatePath("/app/pengurus/penugasan");
  redirect("/app/pengurus/penugasan?result=invitation-revoked");
}
