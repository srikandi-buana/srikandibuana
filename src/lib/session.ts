import "server-only";

import { createHash } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult, withConnectRetry } from "@/lib/db";
import { SESSION_COOKIE, CONTEXT_COOKIE, can, type AppIdentity, type IdentityContext } from "@/lib/identity";

export { SESSION_COOKIE, CONTEXT_COOKIE, DEMO_ACCOUNTS, ACCOUNT_BY_KEY, can, FIELD_APP_STATUS_LABEL } from "@/lib/identity";
export type { AppIdentity, DemoIdentity, IdentityContext } from "@/lib/identity";

interface IdentityRow {
  assignment_id: string;
  user_id: string;
  organization_id: string;
  name: string;
  member_number: string | null;
  role_key: string;
  scope_kind: "organization" | "unit" | "self";
  unit_name: string | null;
  field_key: string | null;
  delegated_powers: string[] | null;
  avatar_asset_id: string | null;
}

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super User (Pendiri)",
  platform_admin: "Administrator Platform",
  organization_admin: "Administrator Organisasi",
  chair: "Ketua",
  secretary: "Sekretaris",
  treasurer: "Bendahara",
  field_coordinator: "Koordinator Bidang",
  field_staff: "Staf Bidang",
  cashier: "Kasir POS",
  member: "Anggota",
  government_viewer: "Akses Pemerintah",
  ngo_viewer: "Akses Mitra Program",
  partner_viewer: "Akses Mitra Usaha",
};

const ROLE_HOME: Record<string, string> = {
  super_admin: "/app",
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
  partner_viewer: "/portal",
};

/** Diekspor untuk uji matrix peran otomatis (test:d1-peran) — jangan diubah tanpa uji positif+ditolak. */
export function permissionsFor(roleKey: string, fieldKey: string | null): string[] {
  switch (roleKey) {
    case "super_admin":
      // Super User (Pendiri): membuka semua fitur. Wildcard "*" hanya untuk
      // kunci ini — amandemen sadar Gap G1; kunci super_admin tidak ada dalam
      // ASSIGNMENT_ROLE_KEYS sehingga tidak dapat diangkat lewat form
      // penugasan (hanya migrasi bootstrap pendiri). Guard G3 (pengaju ≠
      // penyetuju) tetap berjalan di SQL untuk semua peran.
      return ["*"];
    case "platform_admin":
      // Pengelola Sistem: platform & website only. No business data —
      // no finance, membership, secretariat, organization approvals or field
      // operations (principle P6 / Blueprint 20: platform admin does not
      // automatically obtain full business access).
      return [
        "cms:publish", "files:manage", "files:upload", "files:read", "files:share",
        "portal:read", "catalog:read", "member:self",
      ];
    case "organization_admin":
      // Admin Organisasi: operational administration. Keeps running the
      // organization's systems but NOT the approval powers reserved for the
      // Ketua (principle P5 / Gap G1). No wildcard on "organization:*" so that
      // organization:team:approve stays exclusively with the chair.
      return [
        "organization:read", "organization:tasks:write",
        "secretariat:*", "documents:*", "files:*", "cms:publish",
        // Mandat Document Center T3 (aditif): review antrean dokumen publik.
        // Namespace TERPISAH dari "documents:*" (milik register sekretariat)
        // agar kewenangan Pusat Dokumen tidak tercampur domain lain.
        "document_center:review",
        "membership:activate", "member:self", "member:community:moderate",
        "approval:read", "field:read", "finance:read",
        "catalog:read", "portal:read",
      ];
    case "chair":
      // Ketua: supervision + decisions. Approves across modules and reads
      // every scope, but does not perform daily operational writes (P5).
      return [
        "organization:read", "organization:tasks:write", "organization:team:approve",
        "secretariat:read", "documents:read", "documents:publish",
        // Mandat Document Center T3 (aditif): Ketua = pemegang keputusan (P5).
        // Pencipta≠pemverifikasi tetap ditegakkan di SQL untuk semua peran.
        "document_center:approve", "document_center:publish",
        "finance:read", "finance:journal:approve", "finance:accounts:approve",
        "finance:budget:approve", "finance:period:close",
        "approval:read", "field:read",
        "files:upload", "files:read", "files:share",
        "member:self", "catalog:read", "portal:read",
      ];
    case "secretary":
      return [
        "secretariat:*", "documents:*", "files:*", "cms:publish",
        "document_center:review",
        "approval:read", "field:read", "organization:read", "finance:read", "membership:activate",
        "member:community:moderate",
      ];
    case "treasurer":
      // Maker + posting for finance records; the approve keys are held by the
      // chair so the maker never approves their own work (P3).
      return [
        "finance:read", "finance:accounts:write", "finance:journal:write", "finance:journal:post",
        "finance:budget:write", "finance:period:write", "finance:period:close", "finance:request",
        "files:upload", "files:read", "files:share", "approval:read", "organization:read",
      ];
    case "field_coordinator":
      return fieldKey
        ? [`field:${fieldKey}:*`, "files:upload", "files:read", "files:share", "approval:submit", "finance:request"]
        : ["field:read", "approval:submit"];
    case "field_staff":
      return fieldKey
        ? [`field:${fieldKey}:read`, `field:${fieldKey}:activity:write`, "files:upload", "files:read", "files:share"]
        : ["field:read"];
    case "cashier":
      return ["pos:sell", "catalog:read", "files:upload", "files:read"];
    case "member":
      return ["member:self", "files:upload", "files:read", "files:share"];
    case "government_viewer":
    case "ngo_viewer":
    case "partner_viewer":
      return ["portal:read", "documents:read"];
    default:
      return [];
  }
}

function homeFor(roleKey: string, fieldKey: string | null): string {
  if ((roleKey === "field_coordinator" || roleKey === "field_staff") && fieldKey) {
    return `/app/bidang/${fieldKey}`;
  }
  return ROLE_HOME[roleKey] ?? "/app";
}

/** Resolve the current account from a hash of the opaque session cookie. */
async function resolveIdentity(tokenOverride?: string, contextOverride?: string): Promise<AppIdentity | null> {
  const jar = await cookies();
  const requestHeaders = await headers();
  const authorization = requestHeaders.get("authorization");
  let token: string | undefined;
  if (tokenOverride !== undefined) {
    token = tokenOverride;
  } else if (authorization !== null) {
    const match = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
    if (!match) return null;
    token = match[1];
  } else {
    token = jar.get(SESSION_COOKIE)?.value;
  }
  if (!token) return null;

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const requestedContext = tokenOverride !== undefined
    ? contextOverride || undefined
    : authorization !== null
      ? requestHeaders.get("x-sb-context") ?? undefined
      : jar.get(CONTEXT_COOKIE)?.value;
  const sql = getV9Sql();
  const result = await withConnectRetry(() => sql`
    WITH request_context AS MATERIALIZED (
      SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
    )
    SELECT
      assignment.id AS assignment_id,
      account.id AS user_id,
      organization.id AS organization_id,
      COALESCE(person.full_name, account.email) AS name,
      profile.avatar_asset_id::text AS avatar_asset_id,
      membership.member_number,
      assignment.role_key,
      assignment.scope_kind,
      unit.name AS unit_name,
      field_app.field_key,
      delegation.powers AS delegated_powers
    FROM v9.sessions AS session
    CROSS JOIN request_context
    INNER JOIN v9.user_accounts AS account
      ON account.id = session.user_id
    INNER JOIN v9.role_assignments AS assignment
      ON assignment.user_id = account.id
    INNER JOIN v9.organizations AS organization
      ON organization.id = assignment.organization_id
    LEFT JOIN v9.people AS person
      ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile
      ON profile.person_id = person.id
    LEFT JOIN v9.organization_units AS unit
      ON unit.id = assignment.scope_unit_id
      AND unit.organization_id = assignment.organization_id
    LEFT JOIN v9.field_applications AS field_app
      ON field_app.unit_id = unit.id
      AND field_app.organization_id = assignment.organization_id
    LEFT JOIN LATERAL (
      SELECT member.member_number
      FROM v9.memberships AS member
      WHERE member.person_id = person.id
        AND member.organization_id = assignment.organization_id
        AND member.status = 'active'
        AND (member.valid_from IS NULL OR member.valid_from <= current_date)
        AND (member.valid_until IS NULL OR member.valid_until >= current_date)
      ORDER BY member.created_at DESC
      LIMIT 1
    ) AS membership ON true
    LEFT JOIN LATERAL (
      SELECT COALESCE(array_agg(DISTINCT power), '{}'::text[]) AS powers
      FROM v9.approval_delegations AS delegation,
           unnest(delegation.powers) AS power
      WHERE delegation.delegate_user_id = account.id
        AND delegation.organization_id = assignment.organization_id
        AND delegation.revoked_at IS NULL
        AND delegation.valid_from <= now()
        AND delegation.valid_until > now()
    ) AS delegation ON true
    WHERE session.token_hash = ${tokenHash}
      AND session.revoked_at IS NULL
      AND session.expires_at > now()
      AND account.status = 'active'
      AND (account.email_verified_at IS NOT NULL OR account.legacy_auth_eligible = true)
      AND organization.status = 'active'
      AND assignment.is_active = true
      AND assignment.valid_from <= now()
      AND (assignment.valid_until IS NULL OR assignment.valid_until > now())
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
  `);

  const rows = rowsFromResult<IdentityRow>(result);
  if (!rows.length) return null;

  const describeScope = (row: IdentityRow): string =>
    row.scope_kind === "self"
      ? "Data pribadi"
      : row.scope_kind === "unit"
        ? row.unit_name ?? "Unit organisasi"
        : "Organisasi";

  const contexts: IdentityContext[] = rows.map((row) => ({
    assignmentId: row.assignment_id,
    roleKey: row.role_key,
    role: ROLE_LABEL[row.role_key] ?? "Pengguna",
    scope: describeScope(row),
    field: row.field_key ?? undefined,
    home: homeFor(row.role_key, row.field_key),
  }));

  // Context switcher (Blueprint 13.2): one account, many role bindings; the
  // active context is bounded by its own permissions and validity period. The
  // selector cookie only chooses among the account's own active bindings — an
  // unknown or expired value falls back to the highest-precedence binding.
  const row = rows.find((candidate) => candidate.assignment_id === requestedContext) ?? rows[0];

  const roleLabel = ROLE_LABEL[row.role_key] ?? "Pengguna";
  const scope = describeScope(row);

  // Delegasi persetujuan tercatat (Blueprint 7.4): kekuasaan yang
  // didelegasikan menyatu ke izin konteks aktif, selama rentang waktunya
  // berlaku. Guard "pengaju ≠ penyetuju" tetap berjalan di SQL tiap aksi.
  const permissions = permissionsFor(row.role_key, row.field_key);
  const delegated = (row.delegated_powers ?? []).filter((power) => !permissions.includes(power));
  permissions.push(...delegated);

  return {
    userId: row.user_id,
    organizationId: row.organization_id,
    avatarAssetId: row.avatar_asset_id ?? null,
    memberId: row.member_number ?? row.user_id,
    name: row.name,
    role: roleLabel,
    roleKey: row.role_key,
    scope,
    home: homeFor(row.role_key, row.field_key),
    field: row.field_key ?? undefined,
    permissions,
    note: `Hak akses ${roleLabel.toLowerCase()} pada lingkup ${scope.toLowerCase()}.` +
      (delegated.length ? " Termasuk kekuasaan persetujuan atas dasar delegasi tercatat." : ""),
    assignmentId: row.assignment_id,
    contexts,
  };
}

/**
 * Request-scoped cache: app layouts, pages and metadata all call
 * `requireIdentity`/`getIdentity` in one render; this resolves the session
 * query once per request instead of once per call.
 */
export const getIdentity = cache(() => resolveIdentity());

/** Resolve identity from an explicitly supplied bearer token for native file/API routes. */
export async function getIdentityFromBearer(token: string, contextId?: string): Promise<AppIdentity | null> {
  if (!/^[A-Za-z0-9_-]{40,}$/.test(token)) return null;
  return resolveIdentity(token, contextId);
}

/** Require a signed-in account and, when supplied, an effective permission. */
export async function requireIdentity(permission?: string): Promise<AppIdentity> {
  const identity = await getIdentity();
  if (!identity) redirect("/masuk");
  if (permission && !can(identity, permission)) redirect("/app");
  return identity;
}

/** Restrict an application surface to explicit server-resolved role keys. */
export async function requireRoles(allowedRoles: readonly string[]): Promise<AppIdentity> {
  const identity = await requireIdentity();
  // Super user (pemegang "*") melampaui daftar peran eksplisit.
  if (!allowedRoles.includes(identity.roleKey) && !can(identity, "*")) redirect("/app");
  return identity;
}

/** Revoke an opaque V9 session token by its hash. */
export async function revokeSessionToken(token: string): Promise<void> {
  if (!token || !/^[A-Za-z0-9_-]{40,}$/.test(token)) return;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const sql = getV9Sql();
  await withConnectRetry(() => sql`
    WITH session_context AS MATERIALIZED (
      SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
    )
    UPDATE v9.sessions
    SET revoked_at = now()
    FROM session_context
    WHERE token_hash = ${tokenHash}
      AND revoked_at IS NULL
  `);
}

/** Revoke the server-side session first, then remove the browser cookie. */
export async function revokeCurrentSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;

  try {
    if (token) {
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const sql = getV9Sql();
      await sql`
        WITH session_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
        )
        UPDATE v9.sessions
        SET revoked_at = now()
        FROM session_context
        WHERE token_hash = ${tokenHash}
          AND revoked_at IS NULL
      `;
    }
  } catch (error) {
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    console.error("[auth] Session revocation failed", errorType);
  } finally {
    jar.delete(SESSION_COOKIE);
    jar.delete(CONTEXT_COOKIE);
  }
}
