"use server";

import { randomBytes, createHash } from "node:crypto";
import { getV9Sql } from "@/lib/db";
import { sendMemberRegistrationEmail } from "@/lib/member-registration-email";

export interface JoinState {
  ok: boolean;
  message: string;
  name?: string;
  ref?: string;
}

const CONSENT_VERSION = "v9.1-membership-interest-2026-11-23";

const ALLOWED_INTEREST_AREAS = new Set([
  "pertanian",
  "pelatihan",
  "usaha",
  "organisasi",
]);

const ALLOWED_EXPERIENCE_LEVELS = new Set([
  "baru",
  "1-3",
  "4-10",
  "10+",
]);

function phoneRateKey(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}


export async function submitJoinInterest(
  _prev: JoinState,
  formData: FormData,
): Promise<JoinState> {
  const nama = String(formData.get("nama") ?? "").trim().replace(/\s+/g, " ");
  const telepon = String(formData.get("telepon") ?? "").trim();
  const alamat = String(formData.get("alamat") ?? "").trim();
  const kegiatan = String(formData.get("kegiatan") ?? "").trim();
  const pengalaman = String(formData.get("pengalaman") ?? "").trim();
  const catatan = String(formData.get("catatan") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const setuju = formData.get("setuju") === "on" || formData.get("setuju") === "true";
  const website = String(formData.get("website") ?? "").trim();
  const ratePhone = phoneRateKey(telepon);
  const rateName = nama.toLowerCase();

  if (website.length > 0) {
    return { ok: false, message: "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali." };
  }
  if (nama.length < 3 || nama.length > 160) {
    return { ok: false, message: "Nama lengkap harus terdiri dari 3–160 karakter." };
  }
  if (!/^[0-9+\-\s()]{8,20}$/.test(telepon) || ratePhone.length < 8) {
    return { ok: false, message: "Nomor WhatsApp tidak valid." };
  }
  if (alamat.length < 5 || alamat.length > 500) {
    return { ok: false, message: "Alamat harus terdiri dari 5–500 karakter." };
  }
  if (!ALLOWED_INTEREST_AREAS.has(kegiatan)) {
    return { ok: false, message: "Pilihan kegiatan tidak dikenali." };
  }
  if (!ALLOWED_EXPERIENCE_LEVELS.has(pengalaman)) {
    return { ok: false, message: "Pilihan pengalaman tani tidak dikenali." };
  }
  if (catatan.length > 1000) {
    return { ok: false, message: "Catatan maksimal 1.000 karakter." };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254) {
    return { ok: false, message: "Alamat email tidak valid." };
  }
  if (!setuju) {
    return { ok: false, message: "Persetujuan pemrosesan data wajib dicentang." };
  }

  try {
    // Tautan verifikasi email: sekali pakai, 48 jam, hash disimpan (token mentah tidak pernah dicatat).
    const verificationToken = randomBytes(32).toString("hex");
    const verificationHash = createHash("sha256").update(verificationToken).digest("hex");
    const sql = getV9Sql();
    const queryResult = await sql`
      WITH organization AS MATERIALIZED (
        SELECT id
        FROM v9.organizations
        WHERE slug = 'srikandi-buana'
          AND status = 'active'
          AND NOT EXISTS (SELECT 1 FROM v9.system_settings
            WHERE organization_id = v9.organizations.id AND setting_key = 'public_site' AND visibility = 'public'
              AND setting_value #> '{features,membershipInterest}' = 'false'::jsonb)
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':membership-interest:' || ${ratePhone} || ':' || ${rateName}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.membership_interests AS existing
          INNER JOIN organization
            ON organization.id = existing.organization_id
          CROSS JOIN LATERAL (
            SELECT regexp_replace(existing.phone, '[^0-9]', '', 'g') AS digits
          ) AS phone_digits
          WHERE lower(btrim(existing.applicant_name)) = ${rateName}
            AND (
            CASE
              WHEN phone_digits.digits LIKE '0%' THEN '62' || substring(phone_digits.digits FROM 2)
              WHEN phone_digits.digits LIKE '8%' THEN '62' || phone_digits.digits
              ELSE phone_digits.digits
            END
          ) = ${ratePhone}
            AND existing.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      submitted AS (
        INSERT INTO v9.membership_interests (
          organization_id,
          applicant_name,
          phone,
          address,
          interest_area,
          experience_level,
          message,
          status,
          consent_version,
          consented_at,
          source,
          email,
          email_token_hash,
          email_token_expires_at
        )
        SELECT
          organization.id,
          ${nama},
          ${telepon},
          ${alamat},
          ${kegiatan},
          ${pengalaman},
          NULLIF(${catatan}, ''),
          'submitted',
          ${CONSENT_VERSION},
          now(),
          'website',
          ${email},
          ${verificationHash},
          now() + interval '48 hours'
        FROM organization
        CROSS JOIN recent_submission
        WHERE recent_submission.rate_limited = false
        RETURNING id, reference_no, organization_id
      ),
      queued AS (
        INSERT INTO v9.outbox_events (
          organization_id,
          event_type,
          dedupe_key,
          payload
        )
        SELECT
          submitted.organization_id,
          'membership.interest.submitted',
          'membership-interest:' || submitted.id::text,
          jsonb_build_object(
            'membership_interest_id', submitted.id,
            'reference_no', submitted.reference_no
          )
        FROM submitted
        RETURNING id
      )
      SELECT
        submitted.reference_no,
        recent_submission.rate_limited
      FROM recent_submission
      LEFT JOIN submitted ON true
      LEFT JOIN queued ON true
    `;

    const resultRows = Array.isArray(queryResult)
      ? (queryResult as Array<{ reference_no: string | null; rate_limited: boolean }>)
      : (queryResult as unknown as { rows: Array<{ reference_no: string | null; rate_limited: boolean }> }).rows;
    const submission = resultRows[0];

    if (submission?.rate_limited) {
      return {
        ok: false,
        message: "Pengajuan dengan nomor WhatsApp ini baru saja diterima. Silakan tunggu 15 menit sebelum mengirim kembali.",
      };
    }

    if (!submission?.reference_no) {
      throw new Error("Membership interest insert returned no reference.");
    }

    // Kirim tautan verifikasi email. Kegagalan SMTP TIDAK menghapus pengajuan —
    // pesan disesuaikan secara jujur, petugas dapat memverifikasi manual.
    let emailSent = false;
    try {
      emailSent = await sendMemberRegistrationEmail(email, verificationToken);
    } catch {
      emailSent = false;
    }

    return {
      ok: true,
      name: nama.split(" ")[0],
      ref: submission.reference_no,
      message: emailSent
        ? `Permohonan keanggotaan resmi Anda tersimpan (ref ${submission.reference_no}). Buka tautan verifikasi yang kami kirim ke ${email} — email harus diverifikasi sebelum pengajuan ditindaklanjuti. Verifikasi email bukan persetujuan atau pengesahan keanggotaan resmi.`
        : `Permohonan keanggotaan resmi Anda tersimpan (ref ${submission.reference_no}), tetapi email verifikasi belum dapat dikirim otomatis. Hubungi Sekretariat untuk verifikasi email. Verifikasi email tidak menjadikan Anda anggota aktif.`,
    };
  } catch (error) {
    console.error(
      "[membership-interest] Persistence failed:",
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError",
    );
    return {
      ok: false,
      message:
        "Pengajuan belum dapat disimpan karena layanan sedang tidak tersedia. Data Anda belum tercatat; silakan coba kembali.",
    };
  }
}
