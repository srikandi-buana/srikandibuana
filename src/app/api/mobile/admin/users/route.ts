import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/** Pencarian nama/email: huruf, angka, spasi, titik, koma, apostrof, minus, @ */
const KATA_KUNCI = /^[A-Za-z0-9À-ÿ@ .,'-]{1,80}$/;

/**
 * Daftar akun pengguna untuk manajemen (super admin mobile).
 * Guard: izin `membership:activate` (super_admin "*" via wildcard) — kunci
 * siklus hidup akun/keanggotaan yang sudah ada di matriks peran.
 */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  if (!bearer) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "membership:activate")) return fail(403, "Manajemen pengguna tidak tersedia untuk akun ini.");

  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const rawOffset = params.get("offset") ?? "0";
  const rawLimit = params.get("limit") ?? "25";
  const offset = Number(rawOffset), limit = Number(rawLimit);
  if ((q !== "" && !KATA_KUNCI.test(q)) ||
      !/^\d{1,6}$/.test(rawOffset) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100_000 ||
      !/^\d{1,2}$/.test(rawLimit) || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return fail(400, "Pencarian atau halaman daftar pengguna tidak valid.");
  }

  try {
    const sql = getV9Sql();
    const pola = q === "" ? "" : `%${q}%`;
    const rows = rowsFromResult<{
      user_id: string; email: string; status: string; last_login_at: string | null;
      full_name: string | null; membership_status: string | null; roles: string | null;
      is_super_admin: boolean; total: number;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), scope_accounts AS MATERIALIZED (
        SELECT account.id AS user_id, account.email, account.status, account.last_login_at,
          person.full_name,
          (SELECT membership.status FROM v9.memberships AS membership
            WHERE membership.person_id = person.id
              AND membership.organization_id = ${identity.organizationId}
            ORDER BY membership.created_at LIMIT 1) AS membership_status,
          (SELECT string_agg(DISTINCT assignment.role_key, ',') FROM v9.role_assignments AS assignment
            WHERE assignment.user_id = account.id AND assignment.is_active) AS roles,
          EXISTS (
            SELECT 1 FROM v9.role_assignments AS assignment
            WHERE assignment.user_id = account.id AND assignment.is_active
              AND assignment.role_key = 'super_admin'
          ) AS is_super_admin
        FROM v9.user_accounts AS account
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        CROSS JOIN request_context
        WHERE EXISTS (
          SELECT 1 FROM v9.memberships AS membership
          WHERE membership.person_id = person.id
            AND membership.organization_id = ${identity.organizationId}
        )
      ), counted AS (
        SELECT *, count(*) OVER ()::int AS total FROM scope_accounts
        WHERE ${q} = '' OR (full_name ILIKE ${pola} OR email ILIKE ${pola})
      )
      SELECT * FROM counted
      ORDER BY (status = 'active') DESC, last_login_at DESC NULLS LAST, email
      LIMIT ${limit} OFFSET ${offset}
    `);
    const summary = rowsFromResult<{ total: number; active: number; suspended: number; disabled: number; invited: number }>(await sql`
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE account.status = 'active')::int AS active,
        count(*) FILTER (WHERE account.status = 'suspended')::int AS suspended,
        count(*) FILTER (WHERE account.status = 'disabled')::int AS disabled,
        count(*) FILTER (WHERE account.status = 'invited')::int AS invited
      FROM v9.user_accounts AS account
      WHERE EXISTS (
        SELECT 1 FROM v9.people AS person
        INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
        WHERE person.id = account.person_id
          AND membership.organization_id = ${identity.organizationId}
      )
    `);
    return NextResponse.json({
      ok: true,
      users: rows.map((row) => ({
        userId: row.user_id,
        email: row.email,
        status: row.status,
        personName: row.full_name,
        membershipStatus: row.membership_status,
        roles: row.roles ? row.roles.split(",") : [],
        isSuperAdmin: row.is_super_admin,
        lastLoginAt: row.last_login_at,
        isSelf: row.user_id === identity.userId,
      })),
      summary: summary[0] ?? { total: 0, active: 0, suspended: 0, disabled: 0, invited: 0 },
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-admin-users] Query failed", error instanceof Error ? error.name : "UnknownError");
    return fail(503, "Data pengguna belum dapat dimuat. Periksa koneksi lalu coba kembali.");
  }
}
