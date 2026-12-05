"use server";

import { getV9Sql } from "@/lib/db";

/**
 * Jalur pendaftaran komunitas & mitra — sengaja terpisah dari keanggotaan resmi.
 * Pencatatan di sini TIDAK menjadikan pendaftar anggota organisasi dan tidak
 * melalui proses pengesahan; keanggotaan resmi memakai alur membership_interests.
 */

export interface PathwayState {
  ok: boolean;
  message: string;
  name?: string;
  ref?: string;
}

const CONSENT_VERSION = "v9.1-registration-pathways-2026-12-05";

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
  const setuju = formData.get("setuju") === "on" || formData.get("setuju") === "true";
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
    return { ok: false, message: "Persetujuan pemrosesan data wajib dicentang." };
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
          consent_version, consented_at
        )
        SELECT organization.id, ${nama}, ${email}, ${telepon || null}, ${minat}, ${catatan || null},
          ${CONSENT_VERSION}, now()
        FROM organization
        CROSS JOIN lock_key
        WHERE NOT (SELECT rate_limited FROM recent_submission)
        RETURNING id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, NULL, 'community_interest.submitted', 'community_interest',
          'community-interest:' || submitted.id::text,
          jsonb_build_object('reference_no', submitted.reference_no, 'participation_area', ${minat},
            'note', 'jalur komunitas & partisipasi — bukan keanggotaan resmi')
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
      name: nama,
      ref: submission.reference_no,
      message: `Minat partisipasi Anda tercatat (ref ${submission.reference_no}). Pencatatan ini bukan keanggotaan organisasi — untuk menjadi anggota resmi, gunakan jalur Keanggotaan Resmi.`,
    };
  } catch (error) {
    console.error("[community-interest] Persistence failed:", error);
    return { ok: false, message: "Terjadi gangguan saat menyimpan. Silakan coba lagi." };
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
  const setuju = formData.get("setuju") === "on" || formData.get("setuju") === "true";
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
    return { ok: false, message: "Persetujuan pemrosesan data wajib dicentang." };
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
          jsonb_build_object('reference_no', submitted.reference_no, 'institution_type', ${jenis},
            'working_area', ${wilayah}, 'note', 'jalur mitra & pemangku kepentingan — dicatat terpisah')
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
    return { ok: false, message: "Terjadi gangguan saat menyimpan. Silakan coba lagi." };
  }
}
