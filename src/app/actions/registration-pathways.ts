"use server";

import { createHash, randomBytes } from "node:crypto";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { sendCommunityRegistrationEmail, sendRegistrationDiagnosticEmail } from "@/lib/community-registration-email";

/**
 * Pendaftaran berjenjang — langkah 1 (daftar komunitas + S&K + verifikasi email
 * otomatis) dan langkah lanjutan (mitra). Keputusan pengguna 2026-11-30:
 * pendaftar yang email-nya terverifikasi LANGSUNG menjadi anggota dengan No ID
 * (KWT-YYYY-NNNN) otomatis — individu tidak memerlukan pengajuan/pengesahan.
 * Pengajuan hanya untuk institusi/mitra (NGO, pemerintah, yayasan, dsb.);
 * peran pengurus teknis ditetapkan Admin Organisasi (Penugasan Peran).
 * Pemisahan catatan komunitas/keanggotaan/mitra HANYA untuk sistem
 * (administrasi terpisah).
 */

export interface PathwayState {
  ok: boolean;
  message: string;
  name?: string;
  ref?: string;
  email?: string;
}

const CONSENT_VERSION = "v1-syarat-ketentuan-2026-12-06";

const ALLOWED_PARTICIPATION = new Set([
  "kegiatan",
  "belajar",
  "kontribusi",
  "relawan",
  "komunitas",
  "lainnya",
]);

const ALLOWED_INSTITUTION_TYPES = new Set([
  "ngo",
  "yayasan-internasional",
  "perusahaan",
  "kementerian",
  "pemerintah-daerah",
  "lembaga",
  "pendukung",
]);

const ALLOWED_WORKING_AREAS = new Set(["nasional", "daerah", "internasional"]);

function phoneRateKey(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export async function submitCommunityInterest(
  _prev: PathwayState,
  formData: FormData,
): Promise<PathwayState> {
  const nama = String(formData.get("nama") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const telepon = String(formData.get("telepon") ?? "").trim();
  const minat = String(formData.get("minat") ?? "").trim();
  const catatan = String(formData.get("catatan") ?? "").trim();
  const setuju = formData.get("setuju_syarat") === "on" || formData.get("setuju_syarat") === "true";
  const website = String(formData.get("website") ?? "").trim();
  const rateName = nama.toLowerCase();
  const ratePhone = phoneRateKey(telepon || email);

  if (website.length > 0) {
    return { ok: false, message: "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali." };
  }
  if (nama.length < 2 || nama.length > 160) {
    return { ok: false, message: "Nama harus terdiri dari 2–160 karakter." };
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { ok: false, message: "Alamat email tidak valid." };
  }
  if (telepon && (telepon.length < 8 || telepon.length > 20)) {
    return { ok: false, message: "Nomor telepon tidak valid." };
  }
  if (!ALLOWED_PARTICIPATION.has(minat)) {
    return { ok: false, message: "Pilihan minat partisipasi tidak dikenali." };
  }
  if (catatan.length > 1000) {
    return { ok: false, message: "Catatan maksimal 1.000 karakter." };
  }
  if (!setuju) {
    return { ok: false, message: "Persetujuan Syarat & Ketentuan wajib dicentang." };
  }

  // Tautan verifikasi email: sekali pakai, 48 jam; hash disimpan — token mentah
  // hanya dikirim ke email pendaftar dan tidak pernah dicatat.
  const verificationToken = randomBytes(32).toString("hex");
  const verificationHash = createHash("sha256").update(verificationToken).digest("hex");

  try {
    const sql = getV9Sql();
    const queryResult = await sql`
      WITH organization AS MATERIALIZED (
        SELECT id FROM v9.organizations
        WHERE slug = 'srikandi-buana' AND status = 'active'
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':community-interest:' || ${rateName} || ':' || ${ratePhone}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.community_interests AS existing
          INNER JOIN organization ON organization.id = existing.organization_id
          WHERE lower(btrim(existing.full_name)) = ${rateName}
            AND existing.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      submitted AS (
        INSERT INTO v9.community_interests (
          organization_id, full_name, email, phone, participation_area, message,
          consent_version, consented_at, email_token_hash, email_token_expires_at
        )
        SELECT organization.id, ${nama}, ${email}, ${telepon || null}, ${minat}, ${catatan || null},
          ${CONSENT_VERSION}, now(), ${verificationHash}, now() + interval '48 hours'
        FROM organization
        CROSS JOIN lock_key
        WHERE NOT (SELECT rate_limited FROM recent_submission)
        RETURNING id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, NULL, 'community_interest.submitted', 'community_interest',
          'community-interest:' || submitted.id::text,
          jsonb_build_object('reference_no', submitted.reference_no, 'participation_area', ${minat}::text,
            'note', 'jalur komunitas & partisipasi — verifikasi email = keanggotaan otomatis dengan No ID')
        FROM submitted
        INNER JOIN organization ON true
        RETURNING 1
      )
      SELECT
        (SELECT rate_limited FROM recent_submission) AS rate_limited,
        (SELECT reference_no FROM submitted) AS reference_no
    `;
    const rows = Array.isArray(queryResult)
      ? (queryResult as Array<{ rate_limited: boolean; reference_no: string | null }>)
      : (queryResult as unknown as { rows: Array<{ rate_limited: boolean; reference_no: string | null }> }).rows;
    const submission = rows?.[0];
    if (submission?.rate_limited) {
      return { ok: false, message: "Pengiriman terlalu cepat. Tunggu beberapa menit lalu coba kembali." };
    }
    if (!submission?.reference_no) {
      return { ok: false, message: "Pencatatan belum tersimpan. Silakan coba lagi." };
    }
    // Kirim tautan verifikasi email (otomatis). Kegagalan SMTP TIDAK menghapus
    // pencatatan — pesan disesuaikan jujur; petugas dapat memverifikasi manual.
    let emailSent = false;
    try {
      emailSent = await sendCommunityRegistrationEmail(email, verificationToken);
    } catch {
      emailSent = false;
    }
    return {
      ok: true,
      name: nama,
      ref: submission.reference_no,
      email,
      message: emailSent
        ? `Pendaftaran Anda tersimpan (ref ${submission.reference_no}). Buka tautan verifikasi yang kami kirim ke ${email} — berlaku 48 jam, sekali pakai. Setelah diverifikasi, Anda menjadi anggota Srikandi Buana dengan No ID otomatis.`
        : `Pendaftaran Anda tersimpan (ref ${submission.reference_no}), tetapi email verifikasi belum dapat dikirim saat ini. Tunggu beberapa saat lalu daftar kembali, atau hubungi Sekretariat untuk verifikasi manual. Setelah verifikasi, Anda menjadi anggota dengan No ID otomatis.`,
    };
  } catch (error) {
    console.error("[community-interest] Persistence failed:", error);
    // Penjejak diagnosis (bukan untuk UI): simpan ringkas galat ke audit DAN
    // kirim ke akun organisasi lewat SMTP (jalur terpisah dari database) agar
    // tetap terlacak bila galatnya justru melumpuhkan koneksi database.
    const err = error as { message?: string; code?: string; detail?: string };
    const jejak = [err?.code, err?.message, err?.detail]
      .filter(Boolean)
      .join(" | ")
      .slice(0, 500);
    const kode =
      (err?.code || err?.message || "unknown")
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 8)
        .toUpperCase() || "UNKNOWN";
    try {
      const sql = getV9Sql();
      await sql`
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT id, NULL, 'community_interest.persistence_error', 'community_interest',
          ${"trace:" + Date.now().toString(36)},
          jsonb_build_object('trace', ${jejak}::text)
        FROM v9.organizations WHERE slug = 'srikandi-buana' LIMIT 1
      `;
    } catch {
      // jejak DB gagal pun diabaikan — jangan menutupi pesan asli
    }
    try {
      await sendRegistrationDiagnosticEmail(jejak || "tanpa detail");
    } catch {
      // diagnostik email gagal pun diabaikan
    }
    return { ok: false, message: `Pendaftaran belum dapat disimpan saat ini (kode ${kode}). Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat.` };
  }
}

export async function submitStakeholderInterest(
  _prev: PathwayState,
  formData: FormData,
): Promise<PathwayState> {
  const lembaga = String(formData.get("lembaga") ?? "").trim().replace(/\s+/g, " ");
  const jenis = String(formData.get("jenis") ?? "").trim();
  const kontak = String(formData.get("kontak") ?? "").trim().replace(/\s+/g, " ");
  const jabatan = String(formData.get("jabatan") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const telepon = String(formData.get("telepon") ?? "").trim();
  const keterlibatan = String(formData.get("keterlibatan") ?? "").trim().replace(/\s+/g, " ");
  const wilayah = String(formData.get("wilayah") ?? "").trim();
  const kewenangan = String(formData.get("kewenangan") ?? "").trim();
  const komitmen = String(formData.get("komitmen") ?? "").trim();
  const setuju = formData.get("setuju_syarat") === "on" || formData.get("setuju_syarat") === "true";
  const website = String(formData.get("website") ?? "").trim();
  const rateName = lembaga.toLowerCase();
  const ratePhone = phoneRateKey(telepon || email);

  if (website.length > 0) {
    return { ok: false, message: "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali." };
  }
  if (lembaga.length < 2 || lembaga.length > 240) {
    return { ok: false, message: "Nama lembaga harus terdiri dari 2–240 karakter." };
  }
  if (!ALLOWED_INSTITUTION_TYPES.has(jenis)) {
    return { ok: false, message: "Jenis lembaga tidak dikenali." };
  }
  if (kontak.length < 2 || kontak.length > 160) {
    return { ok: false, message: "Nama kontak harus terdiri dari 2–160 karakter." };
  }
  if (jabatan.length > 160) {
    return { ok: false, message: "Jabatan maksimal 160 karakter." };
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { ok: false, message: "Alamat email tidak valid." };
  }
  if (telepon && (telepon.length < 8 || telepon.length > 20)) {
    return { ok: false, message: "Nomor telepon tidak valid." };
  }
  if (keterlibatan.length < 2 || keterlibatan.length > 500) {
    return { ok: false, message: "Bentuk keterlibatan harus terdiri dari 2–500 karakter." };
  }
  if (!ALLOWED_WORKING_AREAS.has(wilayah)) {
    return { ok: false, message: "Wilayah kerja tidak dikenali." };
  }
  if (kewenangan.length > 1000 || komitmen.length > 1000) {
    return { ok: false, message: "Catatan kewenangan/komitmen maksimal 1.000 karakter." };
  }
  if (!setuju) {
    return { ok: false, message: "Persetujuan Syarat & Ketentuan wajib dicentang." };
  }

  try {
    const sql = getV9Sql();
    const queryResult = await sql`
      WITH organization AS MATERIALIZED (
        SELECT id FROM v9.organizations
        WHERE slug = 'srikandi-buana' AND status = 'active'
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':stakeholder-interest:' || ${rateName} || ':' || ${ratePhone}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.stakeholder_interests AS existing
          INNER JOIN organization ON organization.id = existing.organization_id
          WHERE lower(btrim(existing.institution_name)) = ${rateName}
            AND existing.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      submitted AS (
        INSERT INTO v9.stakeholder_interests (
          organization_id, institution_name, institution_type, contact_name, contact_role,
          email, phone, involvement_form, working_area, authority_notes, commitment_notes,
          consent_version, consented_at
        )
        SELECT organization.id, ${lembaga}, ${jenis}, ${kontak}, ${jabatan || null},
          ${email}, ${telepon || null}, ${keterlibatan}, ${wilayah}, ${kewenangan || null}, ${komitmen || null},
          ${CONSENT_VERSION}, now()
        FROM organization
        CROSS JOIN lock_key
        WHERE NOT (SELECT rate_limited FROM recent_submission)
        RETURNING id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, NULL, 'stakeholder_interest.submitted', 'stakeholder_interest',
          'stakeholder-interest:' || submitted.id::text,
          jsonb_build_object('reference_no', submitted.reference_no, 'institution_type', ${jenis}::text,
            'working_area', ${wilayah}::text, 'note', 'jalur mitra & pemangku kepentingan — dicatat terpisah')
        FROM submitted
        INNER JOIN organization ON true
        RETURNING 1
      )
      SELECT
        (SELECT rate_limited FROM recent_submission) AS rate_limited,
        (SELECT reference_no FROM submitted) AS reference_no
    `;
    const rows = Array.isArray(queryResult)
      ? (queryResult as Array<{ rate_limited: boolean; reference_no: string | null }>)
      : (queryResult as unknown as { rows: Array<{ rate_limited: boolean; reference_no: string | null }> }).rows;
    const submission = rows?.[0];
    if (submission?.rate_limited) {
      return { ok: false, message: "Pengiriman terlalu cepat. Tunggu beberapa menit lalu coba kembali." };
    }
    if (!submission?.reference_no) {
      return { ok: false, message: "Pencatatan belum tersimpan. Silakan coba lagi." };
    }
    return {
      ok: true,
      name: lembaga,
      ref: submission.reference_no,
      message: `Keterlibatan lembaga Anda tercatat (ref ${submission.reference_no}) dan dicatat secara terpisah dari keanggotaan. Tim kami akan meninjau bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen sebelum menindaklanjuti.`,
    };
  } catch (error) {
    console.error("[stakeholder-interest] Persistence failed:", error);
    return { ok: false, message: "Pendaftaran belum dapat disimpan saat ini. Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat." };
  }
}

/**
 * Kirim ulang email verifikasi untuk pencatatan pendaftaran milik akun yang
 * masuk (tautan 48 jam, sekali pakai). Bila tautan yang ada masih berlaku,
 * tidak diterbitkan tautan ganda — pengguna diarahkan memakai yang sudah ada.
 */
export async function resendCommunityVerification(): Promise<{ ok: boolean; message: string }> {
  let identity;
  try {
    identity = await requireIdentity("member:self");
  } catch {
    return { ok: false, message: "Sesi Anda sudah berakhir. Silakan masuk kembali." };
  }

  try {
    const sql = getV9Sql();
    const result = rowsFromResult<{
      id: string;
      email: string;
      verified: boolean;
      token_active: boolean;
    }>(
      await sql`
        SELECT
          ci.id::text AS id,
          ci.email,
          ci.email_verified_at IS NOT NULL AS verified,
          COALESCE(ci.email_token_expires_at > now(), false) AS token_active
        FROM v9.community_interests AS ci
        WHERE lower(ci.email) = lower(
          (SELECT account.email FROM v9.user_accounts AS account
            WHERE account.id = ${identity.userId}::uuid)
        )
        ORDER BY ci.created_at DESC
        LIMIT 1
      `,
    );
    const record = result[0];
    if (!record) {
      return { ok: false, message: "Tidak ada pencatatan pendaftaran yang menunggu verifikasi pada akun ini." };
    }
    if (record.verified) {
      return { ok: true, message: "Email Anda sudah terverifikasi — tidak perlu tindakan lanjutan." };
    }
    if (record.token_active) {
      return { ok: true, message: "Tautan verifikasi masih berlaku (48 jam). Periksa kotak masuk atau folder spam email Anda." };
    }

    const verificationToken = randomBytes(32).toString("hex");
    const verificationHash = createHash("sha256").update(verificationToken).digest("hex");
    await sql`
      UPDATE v9.community_interests
      SET email_token_hash = ${verificationHash},
          email_token_expires_at = now() + interval '48 hours',
          updated_at = now()
      WHERE id = ${record.id}::uuid
        AND email_verified_at IS NULL
    `;
    let sent = false;
    try {
      sent = await sendCommunityRegistrationEmail(record.email, verificationToken);
    } catch {
      sent = false;
    }
    return sent
      ? { ok: true, message: `Email verifikasi baru dikirim ke ${record.email}. Tautan berlaku 48 jam, sekali pakai.` }
      : { ok: false, message: "Email verifikasi belum dapat dikirim saat ini. Coba beberapa saat lagi atau hubungi Sekretariat." };
  } catch (error) {
    console.warn("[community-interest] resend failed", error instanceof Error ? error.name : "UnknownError");
    return { ok: false, message: "Permintaan belum dapat diproses. Coba kembali beberapa saat lagi." };
  }
}
