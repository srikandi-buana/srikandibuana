import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { muatPreferensi } from "@/lib/pesan";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;

function fail(status: number, pesan: string) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

/** Follow/unfollow an active member in the same organization for mobile clients. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  let body: { userId?: unknown; follow?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "Format permintaan tidak valid.");
  }
  const targetUserId = typeof body.userId === "string" ? body.userId.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(targetUserId)) return fail(400, "Identitas anggota tidak valid.");
  if (targetUserId === identity.userId) return fail(400, "Anda tidak dapat mengikuti akun sendiri.");
  if (typeof body.follow !== "boolean") return fail(400, "Status ikuti tidak valid.");

  try {
    const sql = getV9Sql();
    const target = rowsFromResult<{ id: string }>(await sql`
      SELECT account.id::text AS id
      FROM v9.user_accounts AS account
      INNER JOIN v9.memberships AS membership
        ON membership.person_id = account.person_id
       AND membership.organization_id = ${identity.organizationId}
       AND membership.status = 'active'
      WHERE account.id = ${targetUserId}::uuid
        AND account.status = 'active'
      LIMIT 1
    `)[0];
    if (!target) return fail(404, "Anggota aktif tidak ditemukan di organisasi ini.");

    if (body.follow) {
      const preference = await muatPreferensi(targetUserId);
      if (preference.izinPengikut === "tidak_ada") {
        return fail(403, "Pengguna ini tidak menerima pengikut baru.");
      }
      await sql`
        INSERT INTO v9.community_user_follows (follower_id, followed_id)
        SELECT ${identity.userId}::uuid, ${targetUserId}::uuid
        WHERE NOT EXISTS (SELECT 1 FROM v9.community_user_follows AS existing WHERE existing.follower_id = ${identity.userId}::uuid AND existing.followed_id = ${targetUserId}::uuid)
      `;
    } else {
      await sql`
        DELETE FROM v9.community_user_follows
        WHERE follower_id = ${identity.userId}::uuid
          AND followed_id = ${targetUserId}::uuid
      `;
    }

    const status = rowsFromResult<{ diikuti: boolean }>(await sql`
      SELECT EXISTS (
        SELECT 1 FROM v9.community_user_follows
        WHERE follower_id = ${identity.userId}::uuid
          AND followed_id = ${targetUserId}::uuid
      ) AS diikuti
    `)[0];
    return NextResponse.json({
      ok: true,
      userId: targetUserId,
      diikuti: Boolean(status?.diikuti),
      pesan: status?.diikuti ? "Anda mulai mengikuti anggota ini." : "Anda berhenti mengikuti anggota ini.",
    }, { headers: NO_STORE });
  } catch (reason) {
    const name = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
    console.warn("[mobile-member-follow] Update failed", name);
    return fail(500, "Status ikuti belum dapat disimpan. Coba lagi.");
  }
}
