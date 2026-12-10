import "server-only";

import { createHash, createHmac, randomBytes } from "node:crypto";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { hashPassword, isLegacyPasswordHash, verifyPasswordOrDummy } from "@/lib/password";

interface AccountRow {
  id: string;
  password_hash: string;
  status: "invited" | "active" | "suspended" | "disabled";
  email_verified_at: string | null;
  legacy_auth_eligible: boolean;
}

interface RoleRow {
  role_key: string;
  field_key: string | null;
}

export type CredentialResult =
  | { ok: true; token: string; userId: string; redirectTo: string; expiresIn: number }
  | { ok: false; error: string };

const ROLE_HOME: Record<string, string> = {
  super_admin: "/studio",
  platform_admin: "/studio",
  organization_admin: "/app/pengurus",
  chair: "/app/pengurus",
  secretary: "/app/sekretariat",
  treasurer: "/app/keuangan",
  field_coordinator: "/app/bidang",
  field_staff: "/app/bidang",
  cashier: "/app/pos",
  member: "/app/anggota",
  government_viewer: "/portal",
  ngo_viewer: "/portal",
  partner_viewer: "/portal"
};

function hmac(pepper: string, value: string): string {
  return createHmac("sha256", pepper).update(value).digest("hex");
}

function homeFor(role: RoleRow): string {
  if (
    (role.role_key === "field_coordinator" || role.role_key === "field_staff") &&
    role.field_key
  ) {
    return \`/app/bidang/\${role.field_key}\`;
  }
  return ROLE_HOME[role.role_key] ?? "/app";
}

/**
 * A login attempt is recorded in one statement with transaction-local context.
 * This is required by the current V9 database permission boundary.
 */
async function recordFailedAttempt(
  sql: ReturnType<typeof getV9Sql>,
  subjectHash: string,
  ipHash: string
): Promise<void> {
  await sql\`
    WITH login_context AS MATERIALIZED (
      SELECT
        set_config('v9.auth_flow', 'login', true),
        set_config('v9.login_subject_hash', \${subjectHash}, true),
        set_config('v9.login_ip_hash', \${ipHash}, true)
    )
    INSERT INTO v9.login_rate_limits (
      subject_hash, ip_hash, attempt_count, window_started_at, updated_at
    )
    SELECT \${subjectHash}, \${ipHash}, 1, now(), now()
    FROM login_context
    ON CONFLICT (subject_hash, ip_hash)
    DO UPDATE SET
      attempt_count = CASE
        WHEN v9.login_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN 1
        ELSE v9.login_rate_limits.attempt_count + 1
      END,
      window_started_at = CASE
        WHEN v9.login_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN now()
        ELSE v9.login_rate_limits.window_started_at
      END,
      locked_until = CASE
        WHEN v9.login_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN NULL
        WHEN v9.login_rate_limits.attempt_count + 1 >= 8
          THEN now() + interval '15 minutes'
        ELSE v9.login_rate_limits.locked_until
      END,
      updated_at = now()
  \`;
}

/**
 * The one V9 credential/session issuer shared by browser and native clients.
 * Only the opaque token is returned to the caller; only its SHA-256 hash is
 * stored in v9.sessions.
 */
export async function authenticateCredentials(
  emailInput: string,
  password: string,
  metadata: { ipAddress?: string | null; userAgent?: string | null } = {}
): Promise<CredentialResult> {
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, error: "Masukkan alamat email yang valid." };
  }
  if (!password || password.length > 256) {
    return { ok: false, error: "Masukkan kata sandi akun." };
  }

  try {
    const pepper = process.env.V9_HASH_PEPPER;
    if (!pepper || pepper.length < 32) {
      throw new Error("V9_HASH_PEPPER is not configured.");
    }

    const ipAddress = metadata.ipAddress?.trim() || "unknown";
    const subjectHash = hmac(pepper, \`email:\${email}\`);
    const ipHash = hmac(pepper, \`ip:\${ipAddress}\`);
    const sql = getV9Sql();

    const limitRows = rowsFromResult<{ locked_until: string | null }>(
      await sql\`
        WITH login_context AS MATERIALIZED (
          SELECT
            set_config('v9.auth_flow', 'login', true),
            set_config('v9.login_subject_hash', \${subjectHash}, true),
            set_config('v9.login_ip_hash', \${ipHash}, true)
        )
        SELECT limits.locked_until
        FROM v9.login_rate_limits AS limits
        CROSS JOIN login_context
        WHERE limits.subject_hash = \${subjectHash}
          AND limits.ip_hash = \${ipHash}
        LIMIT 1
      \`
    );
    const lockedUntil = limitRows[0]?.locked_until;
    if (lockedUntil && new Date(lockedUntil).getTime() > Date.now()) {
      return { ok: false, error: "Percobaan masuk terlalu banyak. Silakan coba kembali setelah 15 menit." };
    }

    const accountRows = rowsFromResult<AccountRow>(
      await sql\`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_email', \${email}, true)
        )
        SELECT account.id, account.password_hash, account.status,
          account.email_verified_at, account.legacy_auth_eligible
        FROM v9.user_accounts AS account
        CROSS JOIN login_context
        WHERE lower(account.email) = \${email}
        LIMIT 1
      \`
    );
    const account = accountRows[0];
    const passwordValid = await verifyPasswordOrDummy(password, account?.password_hash);

    if (
      !account ||
      !passwordValid ||
      account.status !== "active" ||
      (!account.email_verified_at && !account.legacy_auth_eligible)
    ) {
      await recordFailedAttempt(sql, subjectHash, ipHash);
      return { ok: false, error: "Email atau kata sandi belum tepat, atau akun belum aktif." };
    }

    const roleRows = rowsFromResult<RoleRow>(
      await sql\`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_user_id', \${account.id}, true)
        )
        SELECT assignment.role_key, field_app.field_key
        FROM v9.role_assignments AS assignment
        INNER JOIN v9.organizations AS organization
          ON organization.id = assignment.organization_id
        LEFT JOIN v9.field_applications AS field_app
          ON field_app.unit_id = assignment.scope_unit_id
          AND field_app.organization_id = assignment.organization_id
        CROSS JOIN login_context
        WHERE assignment.user_id = \${account.id}
          AND assignment.is_active = true
          AND assignment.valid_from <= now()
          AND (assignment.valid_until IS NULL OR assignment.valid_until > now())
          AND organization.status = 'active'
        ORDER BY
          CASE assignment.role_key
            WHEN 'super_admin' THEN 0
            WHEN 'platform_admin' THEN 1
            WHEN 'organization_admin' THEN 2
            WHEN 'chair' THEN 3
            WHEN 'secretary' THEN 4
            WHEN 'treasurer' THEN 5
            WHEN 'field_coordinator' THEN 6
            WHEN 'field_staff' THEN 7
            WHEN 'cashier' THEN 8
            WHEN 'member' THEN 9
            ELSE 10
          END,
          assignment.created_at
        LIMIT 1
      \`
    );
    const role = roleRows[0];

    if (!role) {
      await recordFailedAttempt(sql, subjectHash, ipHash);
      return { ok: false, error: "Akun Anda belum memiliki akses aktif. Hubungi pengurus." };
    }

    if (isLegacyPasswordHash(account.password_hash)) {
      const upgradedHash = await hashPassword(password);
      await sql\`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_user_id', \${account.id}, true)
        )
        UPDATE v9.user_accounts AS account
        SET password_hash = \${upgradedHash},
            password_changed_at = now(),
            updated_at = now()
        FROM login_context
        WHERE account.id = \${account.id}
          AND account.password_hash = \${account.password_hash}
          AND account.legacy_auth_eligible = true
      \`;
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const userAgent = metadata.userAgent?.slice(0, 512) ?? null;
    const sessionRows = rowsFromResult<{ id: string }>(
      await sql\`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_user_id', \${account.id}, true)
        ),
        created_session AS (
          INSERT INTO v9.sessions (
            user_id, token_hash, expires_at, ip_hash, user_agent
          )
          SELECT
            \${account.id}, \${tokenHash}, now() + interval '8 hours',
            \${ipHash}, \${userAgent}
          FROM login_context
          RETURNING user_id
        )
        UPDATE v9.user_accounts AS user_account
        SET last_login_at = now(), updated_at = now()
        FROM created_session
        WHERE user_account.id = created_session.user_id
        RETURNING user_account.id
      \`
    );

    if (!sessionRows[0]) {
      throw new Error("The V9 session could not be created.");
    }

    await sql\`
      WITH login_context AS MATERIALIZED (
        SELECT
          set_config('v9.auth_flow', 'login', true),
          set_config('v9.login_subject_hash', \${subjectHash}, true),
          set_config('v9.login_ip_hash', \${ipHash}, true)
      )
      DELETE FROM v9.login_rate_limits AS limits
      USING login_context
      WHERE limits.subject_hash = \${subjectHash}
        AND limits.ip_hash = \${ipHash}
    \`;

    return {
      ok: true,
      token,
      userId: account.id,
      redirectTo: homeFor(role),
      expiresIn: 60 * 60 * 8
    };
  } catch (error) {
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    console.error("[auth-service] Credential flow failed", errorType);
    return { ok: false, error: "Layanan masuk sedang tidak tersedia. Silakan coba kembali." };
  }
}
