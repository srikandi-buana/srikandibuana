import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS_BARU = new Set(["active", "suspended", "disabled"]);
const LABEL_STATUS: Record<string, string> = { active: "aktif", suspended: "ditangguhkan", disabled: "dinonaktifkan" };

/**
 * Ubah status akun pengguna (aktifkan / tangguhkan / nonaktifkan) dari
 * aplikasi super admin. Perubahan diaudit (`user.account.status.changed`)
 * dan sesi perangkat akun bersangkutan langsung dicabut bila ditangguhkan
 * atau dinonaktifkan — perubahan berlaku seketika.
 *
 * Guard: izin `membership:activate`. Aturan jujur yang dijaga:
 * - tidak dapat mengubah status akun sendiri (cegah penguncian diri);
 * - akun Super User (Pendiri) tidak dapat diubah dari aplikasi;
 * - status yang sama ditolak (bukan pembaruan yang tersembunyi).
 */
export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  if (!bearer) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "membership:activate")) return fail(403, "Manajemen pengguna tidak tersedia untuk akun ini.");

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "Permintaan tidak dapat dibaca.");
  }
  const userId = String(body.userId ?? "").trim();
  const status = String(body.status ?? "").trim();
  const alasan = String(body.reason ?? "").trim();
  if (!UUID.test(userId)) return fail(400, "Pengguna yang diubah tidak valid.");
  if (!STATUS_BARU.has(status)) return fail(400, "Status akun harus aktif, suspended, atau disabled.");
  if (alasan.length < 3 || alasan.length > 500) return fail(400, "Alasan perubahan status wajib diisi (3–500 karakter).");
  if (userId === identity.userId) return fail(400, "Anda tidak dapat mengubah status akun sendiri.");

  try {
    const sql = getV9Sql();
    const target = rowsFromResult<{ id: string; status: string; is_super_admin: boolean; ada: boolean }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT account.id::text AS id, account.status,
        EXISTS (
          SELECT 1 FROM v9.role_assignments AS assignment
          WHERE assignment.user_id = account.id AND assignment.is_active
            AND assignment.role_key = 'super_admin'
        ) AS is_super_admin,
        EXISTS (
          SELECT 1 FROM v9.people AS person
          INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
          WHERE person.id = account.person_id
            AND membership.organization_id = ${identity.organizationId}
        ) AS ada
      FROM v9.user_accounts AS account
      CROSS JOIN request_context
      WHERE account.id = ${userId}
      LIMIT 1
    `);
    const tujuan = target[0];
    if (!tujuan || !tujuan.ada) return fail(404, "Akun pengguna tidak ditemukan pada organisasi ini.");
    if (tujuan.is_super_admin) return fail(403, "Akun Super User (Pendiri) tidak dapat diubah lewat aplikasi.");
    if (tujuan.status === status) {
      return fail(409, `Akun sudah berstatus ${LABEL_STATUS[tujuan.status] ?? tujuan.status}. Tidak ada perubahan yang disimpan.`);
    }

    const rows = rowsFromResult<{ id: string; status: string; revoked_sessions: number }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), updated_account AS (
        UPDATE v9.user_accounts AS account
        SET status = ${status}, updated_at = now()
        FROM request_context
        WHERE account.id = ${userId}
          AND account.id <> ${identity.userId}
          AND account.status <> ${status}
          AND EXISTS (
            SELECT 1 FROM v9.people AS person
            INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
            WHERE person.id = account.person_id
              AND membership.organization_id = ${identity.organizationId}
          )
        RETURNING account.id, account.status
      ), revoked_sessions AS (
        UPDATE v9.sessions AS session
        SET revoked_at = now()
        WHERE session.user_id IN (SELECT id FROM updated_account)
          AND session.revoked_at IS NULL
          AND ${status} IN ('suspended', 'disabled')
        RETURNING session.id
      ), audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId},
          'user.account.status.changed', 'user_account', updated_account.id::text,
          jsonb_build_object('status', ${tujuan.status}::text),
          jsonb_build_object('status', updated_account.status, 'reason', ${alasan}::text,
            'sessions_revoked', (SELECT count(*)::int FROM revoked_sessions))
        FROM updated_account
        RETURNING id
      )
      SELECT updated_account.id::text AS id, updated_account.status,
        (SELECT count(*)::int FROM revoked_sessions) AS revoked_sessions
      FROM updated_account INNER JOIN audit ON true
    `);
    if (!rows[0]) return fail(409, "Status akun berubah oleh proses lain. Muat ulang lalu coba kembali.");
    return NextResponse.json({
      ok: true,
      message: `Akun berhasil ${LABEL_STATUS[rows[0].status] ?? rows[0].status}.`,
      status: rows[0].status,
      revokedSessions: rows[0].revoked_sessions,
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[mobile-admin-status] Update failed", error instanceof Error ? error.name : "UnknownError");
    return fail(503, "Perubahan status belum dapat disimpan. Periksa koneksi lalu coba kembali.");
  }
}
