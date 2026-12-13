import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";
import { ensureAnggotaKomunitas } from "@/lib/community-forum";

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

/** Add a forum reply using the web reply limits, status rules and per-author cooldown. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  let body: { slug?: unknown; content?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "Format permintaan tidak valid.");
  }
  const slug = typeof body.slug === "string" ? body.slug.trim().slice(0, 120) : "";
  const content = typeof body.content === "string" ? body.content.trim().slice(0, 8000) : "";
  if (slug.length < 2 || content.length < 2) return fail(400, "Balasan tidak boleh kosong.");

  try {
    const sql = getV9Sql();
    await ensureAnggotaKomunitas({ userId: identity.userId });
    const targetRows = rowsFromResult<{ id: string; status: string }>(await sql`
      SELECT id::text AS id, status
      FROM komunitas.topik
      WHERE slug = ${slug} AND status IN ('aktif', 'terkunci')
      LIMIT 1
    `);
    const target = targetRows[0];
    if (!target) return fail(409, "Topik tidak ditemukan atau sudah ditutup.");

    const inserted = rowsFromResult<{ id: string }>(await sql`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.balasan:' || ${identity.userId}::text))
      ), recent AS (
        SELECT 1 FROM komunitas.balasan
        WHERE penulis_id = ${identity.userId} AND dibuat_pada > now() - interval '15 seconds'
        LIMIT 1
      ), added AS (
        INSERT INTO komunitas.balasan (topik_id, penulis_id, isi)
        SELECT ${target.id}::uuid, ${identity.userId}, ${content}
        WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
        RETURNING id, topik_id
      ), updated AS (
        UPDATE komunitas.topik
        SET jumlah_balasan = jumlah_balasan + 1, diperbarui_pada = now()
        WHERE id = ${target.id}::uuid
          AND status IN ('aktif', 'terkunci')
          AND EXISTS (SELECT 1 FROM added)
        RETURNING slug
      )
      SELECT added.id::text AS id FROM added INNER JOIN updated ON true
    `);
    if (!inserted[0]) return fail(429, "Balasan terlalu cepat atau topik baru saja ditutup. Coba lagi sebentar.");

    revalidatePath("/forum");
    revalidatePath(`/forum/topik/${slug}`);
    return NextResponse.json({ ok: true, pesan: "Balasan terkirim." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-forum-reply] Create failed", safeErrorName(reason));
    return fail(500, "Balasan belum tersimpan. Silakan coba lagi.");
  }
}
