"use server";

import { randomBytes, createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { sendPartnershipInquiryVerificationEmail } from "@/lib/partnership-inquiry-email";

export interface PartnershipInquiryState {
  ok: boolean;
  message: string;
  institutionName?: string;
  referenceNo?: string;
  assignedUnit?: string;
  email?: string;
  verificationEmailSent?: boolean;
}

export interface PartnershipVerificationResendState {
  ok: boolean;
  message: string;
}

const CONSENT_VERSION = "v9.2-institutional-partnership-2026-12-05";
const INSTITUTION_TYPES = new Set([
  "government", "ngo_foundation", "company", "buyer",
  "academic", "cooperative", "community", "individual", "other",
]);
const GOVERNMENT_LEVELS = new Set(["national", "province", "regency_city", "district", "village"]);
const COVERAGE_SCOPES = new Set([
  "international", "national", "province", "regency_city", "district", "village", "multi_region",
]);
const COOPERATION_AREAS = new Set([
  "program_support", "funding", "technical_assistance", "market_access",
  "product_purchase", "training", "research", "certification",
  "policy_coordination", "other",
]);
const INTERNAL_UNITS = new Set(["secretariat", "organisasi", "pertanian", "pelatihan", "usaha"]);

function clean(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

function recommendedUnit(
  institutionType: string,
  governmentLevel: string,
  cooperationArea: string,
): string {
  if (institutionType === "government" && governmentLevel === "national") return "secretariat";
  if (cooperationArea === "market_access" || cooperationArea === "product_purchase" || cooperationArea === "certification") return "usaha";
  if (cooperationArea === "technical_assistance") return "pertanian";
  if (cooperationArea === "training" || cooperationArea === "research") return "pelatihan";
  if (institutionType === "government") return "organisasi";
  if (cooperationArea === "program_support" || cooperationArea === "funding" || cooperationArea === "policy_coordination") return "secretariat";
  return "organisasi";
}

function internalPath(result: string): string {
  return `/app/kemitraan?result=${encodeURIComponent(result)}`;
}

export async function submitPartnershipInquiry(
  _previous: PartnershipInquiryState,
  formData: FormData,
): Promise<PartnershipInquiryState> {
  const institutionName = clean(formData.get("institution_name"));
  const institutionType = clean(formData.get("institution_type"));
  const governmentLevel = clean(formData.get("government_level"));
  const country = clean(formData.get("country")) || "Indonesia";
  const coverageScope = clean(formData.get("coverage_scope"));
  const coverageDescription = String(formData.get("coverage_description") ?? "").trim();
  const contactName = clean(formData.get("contact_name"));
  const contactRole = clean(formData.get("contact_role"));
  const email = clean(formData.get("email")).toLowerCase();
  const phone = clean(formData.get("phone"));
  const website = clean(formData.get("website"));
  const cooperationArea = clean(formData.get("cooperation_area"));
  const cooperationTitle = clean(formData.get("cooperation_title"));
  const cooperationSummary = String(formData.get("cooperation_summary") ?? "").trim();
  const contributionOffer = String(formData.get("contribution_offer") ?? "").trim();
  const requestedSupport = String(formData.get("requested_support") ?? "").trim();
  const expectedBeneficiaries = String(formData.get("expected_beneficiaries") ?? "").trim();
  const consent = formData.get("consent") === "on" || formData.get("consent") === "true";
  const honeypot = String(formData.get("website_url_confirm") ?? "").trim();

  if (honeypot) {
    return { ok: false, message: "Pengajuan tidak dapat diproses. Muat ulang formulir dan coba kembali." };
  }
  if (institutionName.length < 2 || institutionName.length > 240) {
    return { ok: false, message: "Nama resmi lembaga harus terdiri dari 2–240 karakter." };
  }
  if (!INSTITUTION_TYPES.has(institutionType)) {
    return { ok: false, message: "Jenis lembaga belum dipilih atau tidak dikenali." };
  }
  if (institutionType === "government" ? !GOVERNMENT_LEVELS.has(governmentLevel) : governmentLevel !== "") {
    return { ok: false, message: "Tingkat kewenangan pemerintah harus dipilih untuk lembaga pemerintah saja." };
  }
  if (country.length < 2 || country.length > 120 || !COVERAGE_SCOPES.has(coverageScope)) {
    return { ok: false, message: "Negara atau cakupan wilayah belum valid." };
  }
  if (coverageDescription.length < 5 || coverageDescription.length > 1500) {
    return { ok: false, message: "Jelaskan wilayah kewenangan atau cakupan program (5–1.500 karakter)." };
  }
  if (contactName.length < 3 || contactName.length > 160 || contactRole.length < 2 || contactRole.length > 160) {
    return { ok: false, message: "Nama dan jabatan kontak yang berwenang wajib diisi." };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254) {
    return { ok: false, message: "Alamat email kontak tidak valid." };
  }
  if (phone && !/^[0-9+\-\s()]{8,40}$/.test(phone)) {
    return { ok: false, message: "Nomor telepon tidak valid." };
  }
  if (website) {
    try {
      const parsed = new URL(website);
      if (!["https:", "http:"].includes(parsed.protocol) || website.length > 500) throw new Error("invalid");
    } catch {
      return { ok: false, message: "Alamat situs lembaga harus berupa URL http atau https yang valid." };
    }
  }
  if (!COOPERATION_AREAS.has(cooperationArea)) {
    return { ok: false, message: "Bidang kerja sama belum dipilih." };
  }
  if (cooperationTitle.length < 3 || cooperationTitle.length > 240 || cooperationSummary.length < 10 || cooperationSummary.length > 5000) {
    return { ok: false, message: "Judul dan ringkasan usulan kerja sama wajib dilengkapi." };
  }
  if (contributionOffer.length > 3000 || requestedSupport.length > 3000 || expectedBeneficiaries.length > 1500) {
    return { ok: false, message: "Uraian kontribusi, dukungan, atau penerima manfaat melebihi batas karakter." };
  }
  if (!consent) {
    return { ok: false, message: "Persetujuan pemrosesan data wajib diberikan." };
  }

  const assignedUnit = recommendedUnit(institutionType, governmentLevel, cooperationArea);
  const verificationToken = randomBytes(32).toString("hex");
  const verificationHash = createHash("sha256").update(verificationToken).digest("hex");
  const rateKey = `${institutionName.toLowerCase()}:${email}`;

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH organization AS MATERIALIZED (
        SELECT org.id
        FROM v9.organizations AS org
        WHERE org.slug = 'srikandi-buana'
          AND org.status = 'active'
          AND NOT EXISTS (
            SELECT 1 FROM v9.system_settings AS setting
            WHERE setting.organization_id = org.id
              AND setting.setting_key = 'public_site'
              AND setting.visibility = 'public'
              AND setting.setting_value #> '{features,partnerships}' = 'false'::jsonb
          )
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':partnership-inquiry:' || ${rateKey}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.partnership_inquiries AS previous
          INNER JOIN organization ON organization.id = previous.organization_id
          WHERE lower(previous.email) = ${email}
            AND lower(previous.institution_name) = lower(${institutionName})
            AND previous.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      inserted AS (
        INSERT INTO v9.partnership_inquiries (
          organization_id, institution_name, institution_type, government_level,
          country, coverage_scope, coverage_description, contact_name, contact_role,
          email, email_token_hash, email_token_expires_at, email_verification_sent_at,
          phone, website, cooperation_area, cooperation_title,
          cooperation_summary, contribution_offer, requested_support,
          expected_beneficiaries, assigned_unit, status, consent_version,
          consented_at, source_label
        )
        SELECT
          organization.id, ${institutionName}, ${institutionType},
          NULLIF(${governmentLevel}, ''),
          ${country}, ${coverageScope}, ${coverageDescription},
          ${contactName}, ${contactRole}, ${email},
          ${verificationHash}, now() + interval '48 hours', now(),
          NULLIF(${phone}, ''), NULLIF(${website}, ''),
          ${cooperationArea}, ${cooperationTitle}, ${cooperationSummary},
          NULLIF(${contributionOffer}, ''), NULLIF(${requestedSupport}, ''),
          NULLIF(${expectedBeneficiaries}, ''), ${assignedUnit}, 'submitted',
          ${CONSENT_VERSION}, now(), 'website'
        FROM organization
        CROSS JOIN recent_submission
        WHERE recent_submission.rate_limited = false
        RETURNING reference_no
      )
      SELECT inserted.reference_no, recent_submission.rate_limited
      FROM recent_submission
      LEFT JOIN inserted ON true
    `;
    const rows = rowsFromResult<{ reference_no: string | null; rate_limited: boolean }>(result);
    const submission = rows[0];
    if (!submission) {
      return { ok: false, message: "Layanan pengajuan kemitraan belum tersedia. Silakan hubungi Sekretariat." };
    }
    if (submission.rate_limited) {
      return { ok: false, message: "Pengajuan serupa dari lembaga dan alamat email ini baru diterima. Silakan tunggu 15 menit sebelum mengirim kembali." };
    }
    if (!submission.reference_no) {
      return { ok: false, message: "Pengajuan belum dapat dicatat. Silakan coba kembali." };
    }

    let emailSent = false;
    try {
      emailSent = await sendPartnershipInquiryVerificationEmail(email, verificationToken, submission.reference_no);
    } catch {
      emailSent = false;
    }

    return {
      ok: true,
      institutionName,
      referenceNo: submission.reference_no,
      assignedUnit,
      email,
      verificationEmailSent: emailSent,
      message: emailSent
        ? "Pengajuan telah dicatat. Buka tautan verifikasi yang dikirim ke email kontak untuk memastikan akses atas alamat tersebut. Verifikasi email bukan bukti jabatan atau mandat lembaga; pemeriksaan Sekretariat tetap diperlukan."
        : "Pengajuan telah dicatat, tetapi email verifikasi belum mendapat konfirmasi pengiriman. Gunakan tombol kirim ulang di bawah. Data lembaga dan kewenangan kontak tetap menunggu pemeriksaan Sekretariat.",
    };
  } catch (error) {
    console.error(
      "[partnership-inquiry] Persistence failed:",
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError",
    );
    return { ok: false, message: "Pengajuan belum dapat disimpan karena layanan sedang tidak tersedia. Tidak ada status kemitraan yang dibuat; silakan coba kembali." };
  }
}

export async function resendPartnershipInquiryVerification(
  _previous: PartnershipVerificationResendState,
  formData: FormData,
): Promise<PartnershipVerificationResendState> {
  const referenceNo = clean(formData.get("reference_no"));
  const email = clean(formData.get("email")).toLowerCase();
  if (!/^KMI-\d{4}-\d{6}$/.test(referenceNo) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
    return { ok: false, message: "Nomor referensi atau alamat email tidak valid." };
  }

  const verificationToken = randomBytes(32).toString("hex");
  const verificationHash = createHash("sha256").update(verificationToken).digest("hex");
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.partnership_inquiries
        SET email_token_hash = \${verificationHash},
            email_token_expires_at = now() + interval '48 hours',
            email_verification_sent_at = now(),
            updated_at = now()
        WHERE reference_no = \${referenceNo}
          AND lower(email) = \${email}
          AND email_verified_at IS NULL
          AND email_token_hash IS NOT NULL
          AND email_verification_sent_at <= now() - interval '2 minutes'
        RETURNING reference_no
      )
      SELECT reference_no FROM updated
    `;
    const row = rowsFromResult<{ reference_no: string }>(result)[0];
    if (!row) {
      return {
        ok: false,
        message: "Tautan baru hanya dapat dikirim untuk nomor referensi dan email yang cocok, selama alamat belum terverifikasi dan jeda pengiriman ulang 2 menit telah lewat. Periksa data lalu coba kembali.",
      };
    }

    let sent = false;
    try {
      sent = await sendPartnershipInquiryVerificationEmail(email, verificationToken, referenceNo);
    } catch {
      sent = false;
    }
    return sent
      ? { ok: true, message: "Tautan verifikasi baru telah diterima oleh server email untuk dikirim. Periksa kotak masuk dan folder spam." }
      : { ok: false, message: "Pengajuan tetap tersimpan, tetapi server email belum mengonfirmasi pengiriman. Coba kembali setelah 2 menit." };
  } catch {
    return { ok: false, message: "Pengiriman ulang belum dapat diproses. Pengajuan awal tetap tersimpan." };
  }
}

export async function resendPartnershipInquiryVerificationByToken(formData: FormData): Promise<void> {
  const token = clean(formData.get("token"));
  if (!/^[a-f0-9]{64}$/.test(token)) redirect("/kemitraan/verifikasi/tidak-valid");

  const oldTokenHash = createHash("sha256").update(token).digest("hex");
  const newToken = randomBytes(32).toString("hex");
  const newTokenHash = createHash("sha256").update(newToken).digest("hex");
  let target: { email: string; reference_no: string } | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.partnership_inquiries
        SET email_token_hash = \${newTokenHash},
            email_token_expires_at = now() + interval '48 hours',
            email_verification_sent_at = now(),
            updated_at = now()
        WHERE email_token_hash = \${oldTokenHash}
          AND email_verified_at IS NULL
          AND email_verification_sent_at <= now() - interval '2 minutes'
        RETURNING email, reference_no
      )
      SELECT email, reference_no FROM updated
    `;
    target = rowsFromResult<{ email: string; reference_no: string }>(result)[0];
  } catch {
    redirect("/kemitraan/verifikasi/pengiriman");
  }
  if (!target) redirect("/kemitraan/verifikasi/tidak-valid");

  try {
    await sendPartnershipInquiryVerificationEmail(target.email, newToken, target.reference_no);
  } catch {
    // The token remains stored and can be resent after the two-minute cooldown.
  }
  redirect("/kemitraan/verifikasi/pengiriman");
}

export async function verifyPartnershipInquiryEmail(formData: FormData): Promise<void> {
  const token = clean(formData.get("token"));
  if (!/^[a-f0-9]{64}$/.test(token)) redirect("/kemitraan/verifikasi/tidak-valid");

  const tokenHash = createHash("sha256").update(token).digest("hex");
  let verified = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH consumed AS (
        UPDATE v9.partnership_inquiries
        SET email_verified_at = now(),
            email_token_hash = NULL,
            email_token_expires_at = NULL,
            updated_at = now()
        WHERE email_token_hash = \${tokenHash}
          AND email_verified_at IS NULL
          AND email_token_expires_at > now()
        RETURNING id, organization_id, reference_no, institution_name
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, NULL, 'partnership_inquiry.email_verified',
          'partnership_inquiry', id::text,
          jsonb_build_object(
            'reference_no', reference_no,
            'institution_name', institution_name,
            'contact_email_verified', true
          )
        FROM consumed
        RETURNING id
      )
      SELECT consumed.reference_no
      FROM consumed
      INNER JOIN audit ON true
    `;
    verified = rowsFromResult<{ reference_no: string }>(result).length > 0;
  } catch {
    redirect("/kemitraan/verifikasi/gagal");
  }
  redirect(verified ? "/kemitraan/verifikasi/berhasil" : "/kemitraan/verifikasi/tidak-valid");
}

const STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  submitted: ["under_review", "needs_information", "declined", "closed"],
  under_review: ["needs_information", "qualified", "declined", "closed"],
  needs_information: ["under_review", "qualified", "declined", "closed"],
  qualified: ["proposal", "negotiation", "declined", "closed"],
  proposal: ["negotiation", "declined", "closed"],
  negotiation: ["proposal", "declined", "closed"],
};

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function updatePartnershipInquiry(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const inquiryId = clean(formData.get("inquiry_id"));
  const nextStatus = clean(formData.get("status"));
  const nextAssignedUnit = clean(formData.get("assigned_unit"));
  const reviewNote = String(formData.get("review_note") ?? "").trim();
  const dueDiligenceBasis = String(formData.get("due_diligence_basis") ?? "").trim();
  const nextAction = String(formData.get("next_action") ?? "").trim();
  const nextActionDate = clean(formData.get("next_action_date"));
  const confirmedDueDiligence = formData.get("confirm_due_diligence") === "yes";

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(inquiryId)) {
    redirect(internalPath("invalid"));
  }
  if (!INTERNAL_UNITS.has(nextAssignedUnit) || reviewNote.length > 3000 || dueDiligenceBasis.length > 3000 || nextAction.length > 1000 || (nextActionDate && !validDate(nextActionDate))) {
    redirect(internalPath("invalid"));
  }

  const canSecretariatManage = can(identity, "secretariat:letters:write");
  const editableUnits = ["organisasi", "pertanian", "pelatihan", "usaha"].filter((unit) =>
    can(identity, `field:${unit}:*`),
  );
  if (!canSecretariatManage && !editableUnits.length) redirect("/app");

  const sql = getV9Sql();
  const currentResult = await sql`
    SELECT id::text AS id, assigned_unit, status, email_verified_at, due_diligence_verified_at
    FROM v9.partnership_inquiries
    WHERE id = ${inquiryId}
      AND organization_id = ${identity.organizationId}
    LIMIT 1
  `;
  const current = rowsFromResult<{
    id: string;
    assigned_unit: string;
    status: string;
    email_verified_at: string | null;
    due_diligence_verified_at: string | null;
  }>(currentResult)[0];
  if (!current) redirect(internalPath("stale"));
  if (!canSecretariatManage && !editableUnits.includes(current.assigned_unit)) redirect("/app");

  const allowedNext = STATUS_TRANSITIONS[current.status] ?? [];
  if (!allowedNext.includes(nextStatus) && !(canSecretariatManage && nextStatus === current.status)) {
    redirect(internalPath("transition-blocked"));
  }
  if (!canSecretariatManage && nextAssignedUnit !== current.assigned_unit) redirect("/app");
  if (nextStatus === "qualified" && !current.email_verified_at) {
    redirect(internalPath("email-unverified"));
  }
  if (nextStatus === "qualified" && !current.due_diligence_verified_at && !confirmedDueDiligence) {
    redirect(internalPath("verification-required"));
  }
  if (nextStatus === "qualified" && reviewNote.length < 12) {
    redirect(internalPath("verification-note-required"));
  }
  if (nextStatus === "qualified" && !current.due_diligence_verified_at && dueDiligenceBasis.length < 12) {
    redirect(internalPath("verification-basis-required"));
  }

  const newAssignedUnit = canSecretariatManage ? nextAssignedUnit : current.assigned_unit;
  const verifiedNow = nextStatus === "qualified" && !current.due_diligence_verified_at;
  const updateResult = await sql`
    WITH changed AS (
      UPDATE v9.partnership_inquiries
      SET
        status = ${nextStatus},
        assigned_unit = ${newAssignedUnit},
        review_note = NULLIF(${reviewNote}, ''),
        next_action = NULLIF(${nextAction}, ''),
        next_action_date = NULLIF(${nextActionDate}, '')::date,
        due_diligence_basis = CASE WHEN ${verifiedNow} THEN ${dueDiligenceBasis} ELSE due_diligence_basis END,
        due_diligence_verified_by = CASE WHEN ${verifiedNow} THEN ${identity.userId} ELSE due_diligence_verified_by END,
        due_diligence_verified_at = CASE WHEN ${verifiedNow} THEN now() ELSE due_diligence_verified_at END,
        updated_by = ${identity.userId},
        updated_at = now()
      WHERE id = ${inquiryId}
        AND organization_id = ${identity.organizationId}
        AND assigned_unit = ${current.assigned_unit}
        AND status = ${current.status}
        AND (${nextStatus} <> 'qualified' OR email_verified_at IS NOT NULL)
        AND (
          ${canSecretariatManage}
          OR assigned_unit = ANY(${editableUnits}::text[])
        )
      RETURNING id, organization_id, reference_no, institution_name,
        assigned_unit, status, due_diligence_verified_at
    ),
    audit AS (
      INSERT INTO v9.audit_events (
        organization_id, actor_user_id, action, entity_type, entity_id, after_state
      )
      SELECT organization_id, ${identity.userId},
        'partnership_inquiry.status.' || status,
        'partnership_inquiry', id::text,
        jsonb_build_object(
          'reference_no', reference_no,
          'institution_name', institution_name,
          'assigned_unit', assigned_unit,
          'status', status,
          'due_diligence_verified', due_diligence_verified_at IS NOT NULL
        )
      FROM changed
      RETURNING id
    )
    SELECT changed.id::text AS id
    FROM changed
    INNER JOIN audit ON true
  `;
  if (!rowsFromResult<{ id: string }>(updateResult).length) redirect(internalPath("stale"));
  redirect(internalPath("updated"));
}

export async function convertPartnershipInquiryToProspect(formData: FormData): Promise<void> {
  const identity = await requireIdentity("field:usaha:business:write");
  const inquiryId = clean(formData.get("inquiry_id"));
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(inquiryId)) {
    redirect(internalPath("invalid"));
  }

  const sql = getV9Sql();
  const result = await sql`
    WITH source AS MATERIALIZED (
      SELECT inquiry.*
      FROM v9.partnership_inquiries AS inquiry
      WHERE inquiry.id = ${inquiryId}
        AND inquiry.organization_id = ${identity.organizationId}
        AND inquiry.assigned_unit = 'usaha'
        AND inquiry.status IN ('qualified','proposal','negotiation')
        AND inquiry.email_verified_at IS NOT NULL
        AND inquiry.due_diligence_verified_at IS NOT NULL
        AND inquiry.business_partner_id IS NULL
      FOR UPDATE
    ),
    application AS MATERIALIZED (
      SELECT field_app.organization_id, field_app.field_key
      FROM v9.field_applications AS field_app
      WHERE field_app.organization_id = ${identity.organizationId}
        AND field_app.field_key = 'usaha'
        AND field_app.is_enabled = true
      LIMIT 1
    ),
    inserted_partner AS (
      INSERT INTO v9.business_partners (
        organization_id, field_key, partner_name, partner_type, status,
        contact_name, contact_role, phone, email, website, address,
        relationship_summary, source_label, owner_label, next_review_date,
        created_by, updated_by
      )
      SELECT
        application.organization_id,
        application.field_key,
        source.institution_name,
        CASE source.institution_type
          WHEN 'government' THEN 'pemerintah'
          WHEN 'ngo_foundation' THEN 'ngo'
          WHEN 'academic' THEN 'akademik'
          WHEN 'cooperative' THEN 'koperasi'
          WHEN 'community' THEN 'komunitas'
          WHEN 'individual' THEN 'perorangan'
          WHEN 'company' THEN 'swasta'
          WHEN 'buyer' THEN 'swasta'
          ELSE 'lainnya'
        END,
        'prospect',
        source.contact_name,
        source.contact_role,
        source.phone,
        source.email,
        source.website,
        concat_ws(' · ', source.country, source.coverage_description),
        concat_ws(E'\n\n',
          source.cooperation_title,
          source.cooperation_summary,
          CASE WHEN source.contribution_offer IS NOT NULL THEN 'Kontribusi yang ditawarkan: ' || source.contribution_offer END,
          CASE WHEN source.requested_support IS NOT NULL THEN 'Dukungan yang diajukan: ' || source.requested_support END,
          CASE WHEN source.expected_beneficiaries IS NOT NULL THEN 'Penerima manfaat: ' || source.expected_beneficiaries END
        ),
        'Permohonan kelembagaan ' || source.reference_no,
        source.contact_role,
        source.next_action_date,
        ${identity.userId},
        ${identity.userId}
      FROM source
      INNER JOIN application ON true
      RETURNING id, organization_id, reference_no, partner_name, partner_type, status
    ),
    promoted AS (
      UPDATE v9.partnership_inquiries AS inquiry
      SET status = 'converted',
          business_partner_id = partner.id,
          converted_by = ${identity.userId},
          converted_at = now(),
          updated_by = ${identity.userId},
          updated_at = now()
      FROM inserted_partner AS partner
      WHERE inquiry.id = ${inquiryId}
        AND inquiry.organization_id = ${identity.organizationId}
        AND inquiry.status IN ('qualified','proposal','negotiation')
        AND inquiry.email_verified_at IS NOT NULL
        AND inquiry.due_diligence_verified_at IS NOT NULL
        AND inquiry.business_partner_id IS NULL
      RETURNING inquiry.id, inquiry.organization_id, inquiry.reference_no,
        inquiry.institution_name, inquiry.assigned_unit, inquiry.status,
        inquiry.business_partner_id
    ),
    audit_partner AS (
      INSERT INTO v9.audit_events (
        organization_id, actor_user_id, action, entity_type, entity_id, after_state
      )
      SELECT organization_id, ${identity.userId}, 'business_partner.prospect_from_inquiry',
        'business_partner', id::text,
        jsonb_build_object(
          'reference_no', reference_no,
          'partner_name', partner_name,
          'partner_type', partner_type,
          'status', status
        )
      FROM inserted_partner
      RETURNING id
    ),
    audit_inquiry AS (
      INSERT INTO v9.audit_events (
        organization_id, actor_user_id, action, entity_type, entity_id, after_state
      )
      SELECT organization_id, ${identity.userId}, 'partnership_inquiry.converted',
        'partnership_inquiry', id::text,
        jsonb_build_object(
          'reference_no', reference_no,
          'institution_name', institution_name,
          'assigned_unit', assigned_unit,
          'status', status,
          'business_partner_id', business_partner_id
        )
      FROM promoted
      RETURNING id
    )
    SELECT promoted.id::text AS id
    FROM promoted
    INNER JOIN audit_inquiry ON true
    INNER JOIN audit_partner ON true
  `;
  if (!rowsFromResult<{ id: string }>(result).length) redirect(internalPath("conversion-blocked"));
  redirect(internalPath("converted"));
}
