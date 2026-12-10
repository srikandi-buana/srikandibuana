import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";
import { hashPassword } from "@/lib/password";

export interface PublicAccountInput {
  name: string;
  email: string;
  password: string;
}
export type PublicAccountResult =
  | { ok: true; name: string; accountId: string }
  | { ok: false; message: string; code: "invalid" | "email_exists" | "unavailable" };

/** Shared V9 account creator; it does not issue a browser cookie or device session. */
export async function createPublicAccount(input: PublicAccountInput): Promise<PublicAccountResult> {
  const name = input.name.trim().replace(/\s+/g, " ");
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (name.length < 3 || name.length > 160) {
    return { ok: false, code: "invalid", message: "Nama lengkap harus terdiri dari 3–160 karakter." };
  }
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254) {
    return { ok: false, code: "invalid", message: "Alamat email tidak valid." };
  }
  if (password.length < 12 || password.length > 256) {
    return { ok: false, code: "invalid", message: "Kata sandi minimal 12 karakter." };
  }

  try {
    const passwordHash = await hashPassword(password);
    const sql = getV9Sql();
    const result = await sql`
      WITH organization AS MATERIALIZED (
        SELECT org.id FROM v9.organizations AS org
        WHERE org.slug = 'srikandi-buana' AND org.status = 'active' LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':public-register:' || ${email}, 0)
        ) AS acquired
        FROM organization
      ),
      existing_account AS MATERIALIZED (
        SELECT account.id FROM v9.user_accounts AS account
        WHERE lower(account.email) = ${email} LIMIT 1
      ),
      prior_person AS MATERIALIZED (
        SELECT person.id FROM v9.people AS person
        WHERE lower(person.email) = ${email} AND person.status = 'active'
        ORDER BY person.created_at ASC LIMIT 1
      ),
      created_person AS (
        INSERT INTO v9.people (full_name, email)
        SELECT ${name}, ${email}
        FROM organization CROSS JOIN lock_key
        WHERE NOT EXISTS (SELECT 1 FROM existing_account)
          AND NOT EXISTS (SELECT 1 FROM prior_person)
        RETURNING id
      ),
      target_person AS (
        SELECT id FROM prior_person UNION ALL SELECT id FROM created_person
      ),
      account AS (
        INSERT INTO v9.user_accounts (
          person_id, email, password_hash, status, email_verified_at,
          must_change_password, password_changed_at
        )
        SELECT target_person.id, ${email}, ${passwordHash}, 'active', now(), false, now()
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
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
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
    const rows = rowsFromResult<{
      created_account_id: string | null;
      existing_account_id: string | null;
      organization_id: string | null;
    }>(result);

    if (!rows[0]?.organization_id) {
      return { ok: false, code: "unavailable", message: "Pendaftaran sedang tidak tersedia. Coba kembali beberapa saat lagi." };
    }
    if (!rows[0].created_account_id) {
      return { ok: false, code: "email_exists", message: "Email sudah terdaftar. Silakan masuk dengan kata sandi Anda." };
    }
    return { ok: true, name, accountId: rows[0].created_account_id };
  } catch (error) {
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    console.error("[public-registration] Account creation failed", errorType);
    return { ok: false, code: "unavailable", message: "Layanan pendaftaran sedang tidak tersedia. Coba kembali beberapa saat lagi." };
  }
}
