"use server";

import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { sendPartnershipInquiryVerificationEmail } from "@/lib/partnership-inquiry-email";

/**
 * Aksi verifikasi email penjajakan kemitraan kelembagaan (KMI-).
 * Modul ini melengkapi halaman /kemitraan/verifikasi/[token] yang mengimpor
 * namanya; pola mengikuti alur verifikasi lain: token sekali pakai, 48 jam,
 * hash SHA-256 disimpan (token mentah tidak pernah dicatat). Verifikasi email
 * hanya membuktikan kendali inbox — bukan mandat lembaga atau status mitra.
 */

function tokenHash(token: string): string | null {
  return /^[a-f0-9]{64}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}

export type PartnershipInquiryState = { ok: boolean; message: string; name?: string; ref?: string };

const CONSENT_VERSION = "v1-syarat-ketentuan-2026-12-06";
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/**
 * Pengajuan penjajakan kerja sama kelembagaan: tersimpan dengan nomor referensi
 * KMI-, token verifikasi dikirim ke email kontak (yang disimpan hanya hash
 * SHA-256), dan pencatatan diaudit. Verifikasi email hanya membuktikan kendali
 * inbox — bukan mandat lembaga atau status mitra aktif.
 */
export async function submitPartnershipInquiry(
  _prev: PartnershipInquiryState,
  formData: FormData,
): Promise<PartnershipInquiryState> {
  const partnerName = String(formData.get("partner_name") ?? "").trim().replace(/\s+/g, " ");
  const contactName = String(formData.get("contact_name") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const purpose = String(formData.get("purpose") ?? "").trim().replace(/\s+/g, " ");
  const consent = formData.get("setuju_syarat") === "on" || formData.get("setuju_syarat") === "true";
  const website = String(formData.get("website") ?? "").trim();

  if (website.length > 0) {
    return { ok: false, message: "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali." };
  }
  if (partnerName.length < 2 || partnerName.length > 240) {
    return { ok: false, message: "Nama lembaga harus terdiri dari 2–240 karakter." };
  }
  if (contactName.length < 2 || contactName.length > 160) {
    return { ok: false, message: "Nama Anda harus terdiri dari 2–160 karakter." };
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { ok: false, message: "Alamat email tidak valid." };
  }
  if (phone && (phone.length < 8 || phone.length > 20)) {
    return { ok: false, message: "Nomor telepon tidak valid." };
  }
  if (purpose.length < 10 || purpose.length > 2000) {
    return { ok: false, message: "Tujuan kerja sama harus terdiri dari 10–2000 karakter." };
  }
  if (!consent) {
    return { ok: false, message: "Persetujuan Syarat & Ketentuan wajib dicentang." };
  }

  const verificationToken = randomBytes(32).toString("hex");
  const verificationHash = createHash("sha256").update(verificationToken).digest("hex");
  const rateName = partnerName.toLowerCase();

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
          hashtextextended(organization.id::text || ':partnership-inquiry:' || ${rateName} || ':' || ${email}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.partnership_inquiries AS existing
          INNER JOIN organization ON organization.id = existing.organization_id
          WHERE lower(btrim(existing.partner_name)) = ${rateName}
            AND existing.email = ${email}
            AND existing.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      submitted AS (
        INSERT INTO v9.partnership_inquiries (
          organization_id, partner_name, contact_name, email, phone, purpose,
          consent_version, consented_at, email_token_hash, email_token_expires_at
        )
        SELECT organization.id, ${partnerName}, ${contactName}, ${email}, ${phone || null}, ${purpose},
          ${CONSENT_VERSION}, now(), ${verificationHash}, now() + interval '48 hours'
        FROM organization
        CROSS JOIN lock_key
        WHERE NOT (SELECT rate_limited FROM recent_submission)
        RETURNING id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, NULL, 'partnership_inquiry.submitted', 'partnership_inquiry', submitted.id::text,
          jsonb_build_object('reference_no', submitted.reference_no, 'partner_name', ${partnerName}::text, 'email', ${email}::text)
        FROM submitted
        JOIN organization ON true
        RETURNING id
      )
      SELECT (SELECT rate_limited FROM recent_submission) AS rate_limited,
             (SELECT reference_no FROM submitted) AS reference_no
    `;
    const submission = (Array.isArray(queryResult)
      ? queryResult
      : (queryResult as unknown as { rows: unknown[] }).rows
    ) as Array<{ rate_limited: boolean; reference_no: string | null }>;
    const record = submission[0];
    if (!record?.reference_no) {
      return record?.rate_limited
        ? { ok: false, message: "Pengajuan serupa baru saja kami terima. Tunggu sekitar 15 menit sebelum mengirim ulang." }
        : { ok: false, message: "Pengajuan belum dapat disimpan. Periksa koneksi lalu coba kembali; jangan menganggap pengajuan terkirim." };
    }
    let emailed = true;
    try {
      emailed = await sendPartnershipInquiryVerificationEmail(email, verificationToken, record.reference_no);
    } catch {
      emailed = false;
    }
    return {
      ok: true,
      name: contactName,
      ref: record.reference_no,
      message: emailed
        ? `Pengajuan Anda tersimpan (ref ${record.reference_no}). Buka tautan verifikasi yang kami kirim ke ${email} — berlaku 48 jam, sekali pakai. Pengajuan ditinjau Sekretariat setelah email terverifikasi.`
        : `Pengajuan Anda tersimpan (ref ${record.reference_no}), tetapi email verifikasi belum dapat dikirim saat ini. Tunggu beberapa saat lalu kirim kembali pengajuan, atau hubungi Sekretariat untuk verifikasi manual.`,
    };
  } catch {
    console.error("[partnership-inquiry] submission failed");
    return { ok: false, message: "Pengajuan belum dapat disimpan. Periksa koneksi lalu coba kembali; jangan menganggap pengajuan terkirim." };
  }
}

/** Konfirmasi verifikasi: konsumsi token dalam satu UPDATE (sekali pakai). */
export async function verifyPartnershipInquiryEmail(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const hash = tokenHash(token);
  if (!hash) {
    redirect("/kemitraan");
    return;
  }
  let verified = false;
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      UPDATE v9.partnership_inquiries
      SET email_verified_at = now(),
          email_token_hash = NULL,
          email_token_expires_at = NULL,
          updated_at = now()
      WHERE email_token_hash = ${hash}
        AND email_verified_at IS NULL
        AND email_token_expires_at > now()
      RETURNING id
    `);
    verified = rows.length > 0;
  } catch {
    verified = false;
  }
  redirect(verified ? "/kemitraan/verifikasi/berhasil" : `/kemitraan/verifikasi/${token}`);
}

/**
 * Kirim ulang tautan verifikasi dari token lama (termasuk yang kedaluwarsa):
 * token baru menggantikan yang lama, berlaku 48 jam, dibatasi satu kali setiap
 * 2 menit. Kegagalan SMTP tidak menghapus pengajuan — halaman pengiriman
 * menjelaskan kondisinya secara jujur.
 */
export async function resendPartnershipInquiryVerificationByToken(formData: FormData): Promise<void> {
  const oldToken = String(formData.get("token") ?? "");
  const oldHash = tokenHash(oldToken);
  if (!oldHash) {
    redirect("/kemitraan");
    return;
  }
  try {
    const sql = getV9Sql();
    const newToken = randomBytes(32).toString("hex");
    const newHash = createHash("sha256").update(newToken).digest("hex");
    const rows = rowsFromResult<{ email: string; reference_no: string }>(await sql`
      UPDATE v9.partnership_inquiries
      SET email_token_hash = ${newHash},
          email_token_expires_at = now() + interval '48 hours',
          updated_at = now()
      WHERE email_token_hash = ${oldHash}
        AND email_verified_at IS NULL
        AND updated_at < now() - interval '2 minutes'
      RETURNING email, reference_no
    `);
    const row = rows[0];
    if (row) {
      try {
        await sendPartnershipInquiryVerificationEmail(row.email, newToken, row.reference_no);
      } catch {
        // SMTP tidak mengonfirmasi — jangan bocorkan detail; token baru tetap berlaku.
      }
    }
  } catch {
    // Gagal memproses — halaman pengiriman tetap menjelaskan kondisinya secara jujur.
  }
  redirect("/kemitraan/verifikasi/pengiriman");
}
