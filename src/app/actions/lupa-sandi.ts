"use server";

import { createHash, randomBytes } from "node:crypto";
import { getV9Sql } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { sendPasswordResetEmail } from "@/lib/password-reset-email";

/**
 * Alur "Lupa sandi" — permintaan tautan reset (2 jam, sekali pakai) dan
 * konsumsi tautan untuk membuat kata sandi baru. Token disimpan sebagai
 * SHA-256; token mentah hanya dikirim ke email pemilik akun.
 */

export interface LupaSandiState {
  ok: boolean;
  message: string;
}

export interface ResetSandiState {
  ok: boolean;
  message: string;
}

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export async function submitLupaSandi(
  _prev: LupaSandiState,
  formData: FormData,
): Promise<LupaSandiState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { ok: false, message: "Alamat email tidak valid." };
  }

  try {
    const sql = getV9Sql();
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const rows = await sql`
      WITH target AS (
        SELECT id FROM v9.user_accounts
        WHERE lower(email) = ${email} AND status = 'active'
        LIMIT 1
      )
      INSERT INTO v9.password_reset_tokens (account_id, token_hash, expires_at)
      SELECT id, ${tokenHash}, now() + interval '2 hours' FROM target
      RETURNING account_id
    `;
    const created = Array.isArray(rows) && rows.length > 0;
    if (created) {
      try {
        await sendPasswordResetEmail(email, token);
      } catch {
        // kegagalan kirim tidak boleh membatalkan permintaan
      }
    }
    // Pesan netral — sama untuk email yang terdaftar maupun tidak.
    return {
      ok: true,
      message:
        "Bila alamat email tersebut terdaftar, tautan pengaturan ulang kata sandi telah dikirim. Tautan berlaku 2 jam dan hanya sekali pakai. Periksa kotak masuk atau folder spam Anda.",
    };
  } catch (error) {
    console.error("[lupa-sandi] Request failed:", error);
    return {
      ok: false,
      message: "Permintaan belum dapat diproses saat ini. Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat.",
    };
  }
}

export async function submitResetSandi(
  _prev: ResetSandiState,
  formData: FormData,
): Promise<ResetSandiState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirmation") ?? "");

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return { ok: false, message: "Tautan pengaturan ulang tidak valid." };
  }
  if (password.length < 12 || password.length > 256) {
    return { ok: false, message: "Kata sandi minimal 12 karakter." };
  }
  if (password !== confirmation) {
    return { ok: false, message: "Ulangi kata sandi harus sama persis." };
  }

  try {
    const passwordHash = await hashPassword(password);
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const sql = getV9Sql();
    // Konsumsi token + penggantian sandi dalam SATU pernyataan — atomik,
    // token sekali pakai tidak dapat dipakai ulang.
    const rows = await sql`
      WITH consumed AS (
        UPDATE v9.password_reset_tokens
        SET used_at = now()
        WHERE token_hash = ${tokenHash}
          AND used_at IS NULL
          AND expires_at > now()
        RETURNING account_id
      )
      UPDATE v9.user_accounts u
      SET password_hash = ${passwordHash},
          password_changed_at = now(),
          must_change_password = false,
          updated_at = now()
      FROM consumed
      WHERE u.id = consumed.account_id
      RETURNING u.id
    `;
    const changed = Array.isArray(rows) && rows.length > 0;
    if (!changed) {
      return {
        ok: false,
        message: "Tautan pengaturan ulang tidak valid atau sudah kedaluwarsa. Ajukan ulang melalui Lupa sandi.",
      };
    }
    // Cabut seluruh sesi aktif akun terkait — keamanan setelah perubahan sandi.
    try {
      const accountId = (rows[0] as { id: string }).id;
      await sql`DELETE FROM v9.sessions WHERE user_id = ${accountId}`;
    } catch {
      // sesi akan kedaluwarsa sendiri; jangan gagalkan penggantian sandi
    }
    return {
      ok: true,
      message: "Kata sandi berhasil diubah. Silakan masuk dengan kata sandi baru Anda.",
    };
  } catch (error) {
    console.error("[reset-sandi] Reset failed:", error);
    return {
      ok: false,
      message: "Kata sandi belum dapat diubah saat ini. Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat.",
    };
  }
}
