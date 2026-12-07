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
