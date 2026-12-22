import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;

function fail(status: number, pesan: string) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

function safeErrorName(reason: unknown) {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

/** Follow/unfollow a community category idempotently for the bearer-authenticated account. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  let body: { slug?: unknown; follow?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "Format permintaan tidak valid.");
  }
  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (slug.length < 2 || slug.length > 80) {
    return fail(400, "Identitas komunitas tidak valid.");
  }
  if (typeof body.follow !== "boolean") return fail(400, "Status ikuti tidak valid.");

  try {
    const sql = getV9Sql();
    const rows = body.follow
      ? rowsFromResult<{ slug: string; diikuti: boolean }>(await sql`
          WITH target AS MATERIALIZED (
            SELECT id, slug FROM v9.forum_categories WHERE slug = ${slug} LIMIT 1
          ),
          changed AS (
            INSERT INTO v9.community_category_follows (user_id, category_id)
            SELECT ${identity.userId}, target.id FROM target
            WHERE NOT EXISTS (SELECT 1 FROM v9.community_category_follows AS existing WHERE existing.user_id = ${identity.userId} AND existing.category_id = target.id)
            RETURNING 1
          )
          SELECT target.slug,
            (
              EXISTS (SELECT 1 FROM changed)
              OR EXISTS (
                SELECT 1 FROM v9.community_category_follows AS followed
                WHERE followed.user_id = ${identity.userId}
                  AND followed.category_id = target.id
              )
            ) AS diikuti
          FROM target
        `)
      : rowsFromResult<{ slug: string; diikuti: boolean }>(await sql`
          WITH target AS MATERIALIZED (
            SELECT id, slug FROM v9.forum_categories WHERE slug = ${slug} LIMIT 1
          ),
          changed AS (
            DELETE FROM v9.community_category_follows AS followed
            USING target
            WHERE followed.user_id = ${identity.userId}
              AND followed.category_id = target.id
            RETURNING 1
          )
          SELECT target.slug,
            (
              EXISTS (
                SELECT 1 FROM v9.community_category_follows AS followed
                WHERE followed.user_id = ${identity.userId}
                  AND followed.category_id = target.id
              ) AND NOT EXISTS (SELECT 1 FROM changed)
            ) AS diikuti
          FROM target
        `);

    const row = rows[0];
    if (!row) return fail(404, "Komunitas tidak ditemukan.");
    revalidatePath("/app/komunitas");
    revalidatePath("/app/beranda");
    revalidatePath("/forum");
    return NextResponse.json({
      ok: true,
      slug: row.slug,
      diikuti: row.diikuti,
      pesan: row.diikuti ? "Anda mengikuti komunitas ini." : "Anda berhenti mengikuti komunitas ini.",
    }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-community-follow] Update failed", safeErrorName(reason));
    return fail(500, "Status ikuti belum dapat disimpan. Coba lagi.");
  }
}
