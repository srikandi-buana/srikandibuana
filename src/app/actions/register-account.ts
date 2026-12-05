"use server";

import { createHash, randomBytes } from "node:crypto";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { login } from "@/app/actions/auth";

export interface RegisterState {
  ok: boolean;
  message: string;
  name?: string;
}

/**
 * Pendaftaran akun komunitas: membuat akun operasional komunitas tanpa
 * mengajukan atau mengesahkan keanggotaan organisasi. Email yang diketik
 * bukan bukti kepemilikan email; email_verified_at diwarisi hanya bila orang
 * yang cocok memang sudah melewati verifikasi jalur resmi.
 */
export async function submitRegistration(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const nama = String(formData.get("nama") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirmation") ?? "");
  const setuju = formData.get("setuju") === "on" || formData.get("setuju") === "true";
  const website = String(formData.get("website") ?? "").trim();

  if (website.length > 0) {
    return { ok: false, message: "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali." };
  }
  if (nama.length < 3 || nama.length > 160) {
    return { ok: false, message: "Nama lengkap harus terdiri dari 3–160 karakter." };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254) {
    return { ok: false, message: "Alamat email tidak valid." };
  }
  if (password.length < 12 || password.length > 256) {
    return { ok: false, message: "Kata sandi minimal 12 karakter." };
  }
  if (password !== confirmation) {
    return { ok: false, message: "Ulangi kata sandi harus sama persis." };
  }
  if (!setuju) {
    return { ok: false, message: "Persetujuan pemrosesan data wajib dicentang." };
  }

  let stage = "init";
  try {
    // Hash dilakukan setelah validasi murah lolos (scrypt mahal).
    stage = "hash";
    const passwordHash = await hashPassword(password);
    const sql = getV9Sql();
    stage = "sql";
    const result = await sql`
      WITH organization AS MATERIALIZED (
        SELECT org.id
        FROM v9.organizations AS org
        WHERE org.slug = 'srikandi-buana'
          AND org.status = 'active'
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':public-register:' || ${email}, 0)
        ) AS acquired
        FROM organization
      ),
      existing_account AS MATERIALIZED (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE lower(account.email) = ${email}
        LIMIT 1
      ),
      prior_person AS MATERIALIZED (
        SELECT person.id, person.email_verified_at
        FROM v9.people AS person
        WHERE lower(person.email) = ${email}
          AND person.status = 'active'
        ORDER BY person.created_at ASC
        LIMIT 1
      ),
      created_person AS (
        INSERT INTO v9.people (full_name, email)
        SELECT ${nama}, ${email}
        FROM organization
        WHERE NOT EXISTS (SELECT 1 FROM existing_account)
          AND NOT EXISTS (SELECT 1 FROM prior_person)
        RETURNING id, email_verified_at
      ),
      target_person AS (
        SELECT id, email_verified_at FROM prior_person
        UNION ALL
        SELECT id, email_verified_at FROM created_person
      ),
      account AS (
        INSERT INTO v9.user_accounts (person_id, email, password_hash, status, email_verified_at, must_change_password, password_changed_at)
        SELECT target_person.id, ${email}, ${passwordHash}, 'active', target_person.email_verified_at, false, now()
        FROM target_person
        WHERE NOT EXISTS (SELECT 1 FROM existing_account)
        RETURNING id
      ),
      assignment AS (
        INSERT INTO v9.role_assignments (organization_id, user_id, role_key, scope_kind)
        SELECT organization.id, account.id, 'member', 'self'
        FROM organization CROSS JOIN account
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, account.id, 'user_account.created', 'user_account', account.id::text,
          jsonb_build_object('email', ${email}::text, 'registered_via', 'public_registration', 'role_key', 'member')
        FROM organization CROSS JOIN account
        RETURNING id
      )
      SELECT
        (SELECT id FROM account) AS created_account_id,
        (SELECT id FROM existing_account) AS existing_account_id,
        (SELECT id FROM organization) AS organization_id
    `;
    stage = "rows";
    const rows = rowsFromResult<{
      created_account_id: string | null;
      existing_account_id: string | null;
      organization_id: string | null;
    }>(result);

    if (!rows[0]?.organization_id) {
      return { ok: false, message: "Pendaftaran sedang tidak tersedia. Coba kembali beberapa saat lagi." };
    }
    if (!rows[0].created_account_id) {
      return { ok: false, message: "Email sudah terdaftar. Silakan masuk dengan kata sandi Anda." };
    }

    // Masukkan pengguna ke sesi yang sama dengan halaman masuk; login()
    // menangani pembuatan sesi, cookie, dan arah tujuan per peran.
    stage = "login";
    const loginState = await login({ error: "" }, formData);
    // Hanya tercapai bila auto-masuk gagal; akun tetap tercatat.
    return {
      ok: true,
      name: nama,
      message: loginState?.error
        ? "Akun Anda berhasil dibuat, tetapi auto-masuk gagal. Silakan masuk dengan email dan kata sandi Anda."
        : "Akun Anda berhasil dibuat dan siap digunakan.",
    };
  } catch (error) {
    // NEXT_REDIRECT dari login() harus diteruskan, bukan ditelan.
    if (error && typeof error === "object" && "digest" in error) throw error;
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    console.error("[register] Registration service failed", errorType, "stage:", stage);
    return { ok: false, message: "Layanan pendaftaran sedang tidak tersedia. Coba kembali beberapa saat lagi." };
  }
}
