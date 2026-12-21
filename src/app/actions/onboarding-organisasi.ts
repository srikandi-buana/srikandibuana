"use server";

import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { hashPassword } from "@/lib/password";
import {
  BIDANG_DASAR_ORGANISASI,
  CONSENT_VERSION_ONBOARDING,
  UNIT_DASAR_ORGANISASI,
  validasiPengajuanOrganisasi,
  type IsiPengajuanOrganisasi,
} from "@/lib/onboarding-organisasi";

export interface OnboardingOrganisasiState {
  ok: boolean;
  message: string;
  referenceNo?: string;
  errors?: string[];
}

export interface KeputusanPengajuanHasil {
  ok: boolean;
  message: string;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Pengajuan organisasi baru dari publik (self-serve, tanpa sesi).
 * Kata sandi disimpan TER-HASH hanya selama status menunggu; ikut terhapus
 * saat keputusan (lihat CHECK di 0121). Keputusan tetap di tangan manusia
 * (super admin platform) — tidak ada akun organisasi yang terbuka otomatis.
 */
export async function ajukanOrganisasiBaru(
  _prev: OnboardingOrganisasiState,
  formData: FormData,
): Promise<OnboardingOrganisasiState> {
  const website = String(formData.get("website") ?? "").trim();
  if (website.length > 0) {
    return { ok: false, message: "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali." };
  }

  const isi: IsiPengajuanOrganisasi = {
    legalName: String(formData.get("legal_name") ?? "").trim().replace(/\s+/g, " "),
    shortName: String(formData.get("short_name") ?? "").trim().replace(/\s+/g, " "),
    slug: String(formData.get("slug") ?? "").trim().toLowerCase(),
    address: String(formData.get("address") ?? "").trim(),
    adminNama: String(formData.get("admin_nama") ?? "").trim().replace(/\s+/g, " "),
    adminEmail: String(formData.get("admin_email") ?? "").trim().toLowerCase(),
    adminTelepon: String(formData.get("admin_telepon") ?? "").trim(),
    kataSandi: String(formData.get("kata_sandi") ?? ""),
    kataSandiUlang: String(formData.get("kata_sandi_ulang") ?? ""),
    setuju: formData.get("setuju") === "on" || formData.get("setuju") === "true",
  };

  const kesalahan = validasiPengajuanOrganisasi(isi);
  if (kesalahan.length > 0) {
    return { ok: false, message: "Periksa kembali isian formulir.", errors: kesalahan };
  }

  let stage = "init";
  try {
    // Hash dilakukan setelah validasi murah lolos (scrypt mahal).
    stage = "hash";
    const passwordHash = await hashPassword(isi.kataSandi);
    const sql = getV9Sql();
    stage = "sql";
    const result = await sql`
      WITH lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended('org-app:' || ${isi.adminEmail}, 0)) AS acquired
      ),
      existing_account AS MATERIALIZED (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE lower(account.email) = ${isi.adminEmail}
        LIMIT 1
      ),
      existing_org AS MATERIALIZED (
        SELECT org.id
        FROM v9.organizations AS org
        WHERE org.slug = ${isi.slug}
        LIMIT 1
      ),
      pending_application AS MATERIALIZED (
        SELECT app.id
        FROM v9.organization_applications AS app
        WHERE app.status = 'menunggu'
          AND (app.admin_email = ${isi.adminEmail} OR app.requested_slug = ${isi.slug})
        LIMIT 1
      ),
      application AS (
        INSERT INTO v9.organization_applications (
          legal_name, short_name, requested_slug, address,
          admin_full_name, admin_email, admin_phone, admin_password_hash,
          consent_version, consented_at
        )
        SELECT ${isi.legalName}, ${isi.shortName}, ${isi.slug}, NULLIF(${isi.address}, ''),
          ${isi.adminNama}, ${isi.adminEmail}, NULLIF(${isi.adminTelepon}, ''), ${passwordHash},
          ${CONSENT_VERSION_ONBOARDING}, now()
        WHERE (SELECT count(*) FROM existing_account) = 0
          AND (SELECT count(*) FROM existing_org) = 0
          AND (SELECT count(*) FROM pending_application) = 0
        RETURNING id, reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT NULL, NULL, 'organization_application.submitted', 'organization_application', application.id::text,
          jsonb_build_object(
            'reference_no', application.reference_no,
            'legal_name', ${isi.legalName}::text,
            'requested_slug', ${isi.slug}::text,
            'admin_email', ${isi.adminEmail}::text,
            'admin_full_name', ${isi.adminNama}::text,
            'consent_version', ${CONSENT_VERSION_ONBOARDING}::text,
            'password_stored_hashed', true
          )
        FROM application
        RETURNING id
      )
      SELECT
        (SELECT id FROM application) AS application_id,
        (SELECT reference_no FROM application) AS reference_no,
        (SELECT count(*) FROM existing_account) AS n_akun,
        (SELECT count(*) FROM existing_org) AS n_organisasi,
        (SELECT count(*) FROM pending_application) AS n_menunggu
    `;
    stage = "rows";
    const rows = rowsFromResult<{
      application_id: string | null;
      reference_no: string | null;
      n_akun: string | number;
      n_organisasi: string | number;
      n_menunggu: string | number;
    }>(result);

    if (!rows[0]?.application_id) {
      const nAkun = Number(rows[0]?.n_akun ?? 0);
      const nMenunggu = Number(rows[0]?.n_menunggu ?? 0);
      const nOrganisasi = Number(rows[0]?.n_organisasi ?? 0);
      if (nAkun > 0) {
        return { ok: false, message: "Email administrator sudah terdaftar di platform. Gunakan email lain atau masuk dengan akun yang ada." };
      }
      if (nOrganisasi > 0 || nMenunggu > 0) {
        return { ok: false, message: "Tautan organisasi (slug) atau email sudah dipakai pengajuan lain. Pilih tautan lain atau tunggu keputusan pengajuan sebelumnya." };
      }
      return { ok: false, message: "Pengajuan sedang tidak dapat diproses. Coba kembali beberapa saat lagi." };
    }

    return {
      ok: true,
      referenceNo: rows[0].reference_no ?? undefined,
      message:
        `Pengajuan tercatat dengan nomor ${rows[0].reference_no}. Keputusan diambil pengelola platform ` +
        "(bukan otomatis). Setelah disetujui, Anda dapat langsung masuk memakai email + kata sandi ini; " +
        "organisasi memperoleh paket Dasar. Kata sandi disimpan ter-hash dan dihapus bila pengajuan ditolak.",
    };
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    console.error("[onboarding-organisasi] Submission failed", errorType, "stage:", stage);
    return { ok: false, message: "Layanan pengajuan sedang tidak tersedia. Coba kembali beberapa saat lagi." };
  }
}

/**
 * Persetujuan pengajuan → provision organisasi LENGKAP dalam satu pernyataan:
 * organisasi + orang + akun aktif + peran administrator + 7 unit + 4 registri
 * aplikasi bidang + langganan Dasar (langkah 52) + audit berantai.
 * Hanya super admin platform (peran super_admin).
 */
export async function setujuiPengajuanOrganisasi(input: {
  applicationId: string;
  catatan: string;
}): Promise<KeputusanPengajuanHasil> {
  const identity = await requireIdentity();
  if (identity.roleKey !== "super_admin") {
    return { ok: false, message: "Hanya Super User (Pendiri) yang dapat memutuskan pengajuan organisasi." };
  }
  const applicationId = String(input.applicationId ?? "");
  if (!uuid.test(applicationId)) {
    return { ok: false, message: "Permintaan tidak valid." };
  }
  const catatan = String(input.catatan ?? "").trim();
  if (catatan.length > 0 && (catatan.length < 3 || catatan.length > 500)) {
    return { ok: false, message: "Catatan keputusan harus 3–500 karakter bila diisi." };
  }

  const jsonUnits = JSON.stringify(UNIT_DASAR_ORGANISASI);
  const jsonBidang = JSON.stringify(BIDANG_DASAR_ORGANISASI);

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH application AS MATERIALIZED (
        SELECT app.*
        FROM v9.organization_applications AS app
        WHERE app.id = ${applicationId}::uuid AND app.status = 'menunggu'
        FOR UPDATE OF app
      ),
      provisioned_org AS (
        INSERT INTO v9.organizations (slug, legal_name, short_name, address)
        SELECT app.requested_slug, app.legal_name, app.short_name, app.address
        FROM application AS app
        RETURNING id
      ),
      admin_person AS (
        INSERT INTO v9.people (full_name, email, phone)
        SELECT app.admin_full_name, app.admin_email, app.admin_phone
        FROM application AS app
        RETURNING id
      ),
      admin_account AS (
        INSERT INTO v9.user_accounts (person_id, email, password_hash, status, email_verified_at, must_change_password, password_changed_at)
        SELECT person.id, app.admin_email, app.admin_password_hash, 'active', now(), false, now()
        FROM application AS app JOIN admin_person AS person ON true
        RETURNING id
      ),
      admin_role AS (
        INSERT INTO v9.role_assignments (organization_id, user_id, role_key, scope_kind)
        SELECT org.id, account.id, 'organization_admin', 'organization'
        FROM provisioned_org AS org JOIN admin_account AS account ON true
        RETURNING id
      ),
      units AS (
        INSERT INTO v9.organization_units (organization_id, unit_key, name, unit_type, sort_order)
        SELECT org.id, u."unitKey", u.nama, u.tipe, u.urut
        FROM provisioned_org AS org
        CROSS JOIN jsonb_to_recordset(${jsonUnits}::jsonb) AS u("unitKey" text, nama text, tipe text, urut int)
        ON CONFLICT (organization_id, unit_key) DO NOTHING
        RETURNING id, unit_key
      ),
      bidang AS (
        INSERT INTO v9.field_applications (field_key, organization_id, unit_id, name, short_name, route, mandate, display_order)
        SELECT b."fieldKey", org.id, unit.id, b.nama, b.singkat, b.route, b.mandat, b.urut
        FROM provisioned_org AS org
        CROSS JOIN jsonb_to_recordset(${jsonBidang}::jsonb) AS b("fieldKey" text, nama text, singkat text, route text, mandat text, urut int)
        JOIN units AS unit
          ON unit.unit_key = b."fieldKey"
        ON CONFLICT (field_key, organization_id) DO NOTHING
        RETURNING field_key
      ),
      subscription AS (
        INSERT INTO v9.organization_subscriptions (organization_id, tier, status, valid_from, granted_by, grant_reason)
        SELECT org.id, 'dasar', 'aktif', current_date, ${identity.userId},
          'Onboarding mandiri disetujui — paket Dasar otomatis untuk organisasi baru (langkah 53).'
        FROM provisioned_org AS org
        RETURNING organization_id
      ),
      approval AS (
        UPDATE v9.organization_applications AS app
        SET status = 'disetujui',
            reviewed_by = ${identity.userId}::uuid,
            reviewed_at = now(),
            review_note = NULLIF(${catatan}, ''),
            organization_id = (SELECT id FROM provisioned_org),
            admin_account_id = (SELECT id FROM admin_account),
            admin_password_hash = NULL
        WHERE app.id = ${applicationId}::uuid AND app.status = 'menunggu'
        RETURNING id, reference_no, requested_slug, admin_email
      ),
      audit_org AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT org.id, ${identity.userId}::uuid, 'organization.provisioned', 'organization', org.id::text,
          jsonb_build_object(
            'application_id', ${applicationId}::text,
            'reference_no', (SELECT reference_no FROM approval),
            'slug', (SELECT requested_slug FROM approval),
            'admin_email', (SELECT admin_email FROM approval),
            'unit_count', (SELECT count(*) FROM units),
            'bidang_count', (SELECT count(*) FROM bidang),
            'subscription_tier', 'dasar',
            'provisioned_via', 'onboarding_mandiri'
          )
        FROM provisioned_org AS org
        RETURNING id
      ),
      audit_app AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT (SELECT id FROM provisioned_org), ${identity.userId}::uuid,
          'organization_application.approved', 'organization_application', ${applicationId}::text,
          jsonb_build_object('status', 'menunggu'),
          jsonb_build_object('status', 'disetujui', 'reference_no', (SELECT reference_no FROM approval),
            'review_note', NULLIF(${catatan}::text, ''), 'organization_id', (SELECT id FROM provisioned_org))
        RETURNING id
      )
      SELECT
        (SELECT id FROM approval) AS approval_id,
        (SELECT reference_no FROM approval) AS reference_no,
        (SELECT id FROM provisioned_org) AS organization_id,
        (SELECT id FROM admin_account) AS admin_account_id,
        (SELECT count(*) FROM units) AS n_unit,
        (SELECT count(*) FROM bidang) AS n_bidang
    `;
    const rows = rowsFromResult<{
      approval_id: string | null;
      reference_no: string | null;
      organization_id: string | null;
      admin_account_id: string | null;
      n_unit: string | number;
      n_bidang: string | number;
    }>(result);
    if (!rows[0]?.approval_id) {
      return { ok: false, message: "Pengajuan tidak ditemukan atau sudah diputuskan." };
    }
    return {
      ok: true,
      message:
        `Pengajuan ${rows[0].reference_no} disetujui. Organisasi aktif dengan paket Dasar — ` +
        `${Number(rows[0].n_unit)} unit dan ${Number(rows[0].n_bidang)} bidang siap; administrator ` +
        "dapat langsung masuk dengan email + kata sandi pendaftarannya.",
    };
  } catch (error) {
    console.error("[onboarding-organisasi] Approval processing failed:", error instanceof Error ? error.message : error);
    return { ok: false, message: "Persetujuan belum tuntas. Periksa koneksi dan coba lagi; keputusan sebelumnya tidak berubah." };
  }
}

/**
 * Penolakan pengajuan (alasan 3–500 wajib). Hash kata sandi ikut terhapus.
 * Hanya super admin platform (peran super_admin).
 */
export async function tolakPengajuanOrganisasi(input: {
  applicationId: string;
  alasan: string;
}): Promise<KeputusanPengajuanHasil> {
  const identity = await requireIdentity();
  if (identity.roleKey !== "super_admin") {
    return { ok: false, message: "Hanya Super User (Pendiri) yang dapat memutuskan pengajuan organisasi." };
  }
  const applicationId = String(input.applicationId ?? "");
  if (!uuid.test(applicationId)) {
    return { ok: false, message: "Permintaan tidak valid." };
  }
  const alasan = String(input.alasan ?? "").trim();
  if (alasan.length < 3 || alasan.length > 500) {
    return { ok: false, message: "Alasan penolakan wajib 3–500 karakter." };
  }

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH rejection AS (
        UPDATE v9.organization_applications AS app
        SET status = 'ditolak',
            reviewed_by = ${identity.userId}::uuid,
            reviewed_at = now(),
            review_note = ${alasan},
            admin_password_hash = NULL
        WHERE app.id = ${applicationId}::uuid AND app.status = 'menunggu'
        RETURNING id, reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT NULL, ${identity.userId}::uuid, 'organization_application.rejected', 'organization_application', ${applicationId}::text,
          jsonb_build_object('status', 'menunggu'),
          jsonb_build_object('status', 'ditolak', 'reference_no', (SELECT reference_no FROM rejection), 'review_note', ${alasan}::text)
        FROM rejection
        RETURNING id
      )
      SELECT (SELECT id FROM rejection) AS rejection_id, (SELECT reference_no FROM rejection) AS reference_no
    `;
    const rows = rowsFromResult<{ rejection_id: string | null; reference_no: string | null }>(result);
    if (!rows[0]?.rejection_id) {
      return { ok: false, message: "Pengajuan tidak ditemukan atau sudah diputuskan." };
    }
    return {
      ok: true,
      message: `Pengajuan ${rows[0].reference_no} ditolak dengan alasan tercatat. Hash kata sandi pendaftar ikut dihapus.`,
    };
  } catch (error) {
    console.error("[onboarding-organisasi] Rejection processing failed:", error instanceof Error ? error.message : error);
    return { ok: false, message: "Penolakan belum tuntas. Periksa koneksi dan coba lagi." };
  }
}
