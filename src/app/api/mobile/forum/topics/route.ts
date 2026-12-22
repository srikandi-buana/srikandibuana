import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { ensureAnggotaKomunitas, buatSlugTopik } from "@/lib/community-forum";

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

/** Create a forum topic with the same content limits and author cooldown as web. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  let body: { title?: unknown; content?: unknown; categorySlug?: unknown; kind?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "Format permintaan tidak valid.");
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "";
  const content = typeof body.content === "string" ? body.content.trim().slice(0, 8000) : "";
  const categorySlug = typeof body.categorySlug === "string" ? body.categorySlug.trim().slice(0, 80) : "";
  const kind = body.kind;
  if (title.length < 8 || content.length < 10 || categorySlug.length < 2) {
    return fail(400, "Judul minimal 8 karakter, isi minimal 10 karakter, dan kategori wajib dipilih.");
  }
  if (kind !== "diskusi" && kind !== "pengetahuan" && kind !== "kolaborasi") {
    return fail(400, "Jenis topik tidak dikenal.");
  }

  try {
    const sql = getV9Sql();
    await ensureAnggotaKomunitas({ userId: identity.userId });
    const categories = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM v9.forum_categories WHERE slug = ${categorySlug} LIMIT 1
    `);
    if (!categories[0]) return fail(404, "Kategori komunitas tidak ditemukan.");

    const slug = buatSlugTopik(title);
    const inserted = rowsFromResult<{ id: string }>(await sql`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.topik:' || ${identity.userId}::text))
      ), recent AS (
        SELECT 1 FROM komunitas.topik
        WHERE penulis_id = ${identity.userId} AND dibuat_pada > now() - interval '30 seconds'
        LIMIT 1
      )
      INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis)
      SELECT ${categories[0].id}, ${identity.userId}, ${slug}, ${title}, ${content}, ${kind}
      WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
      RETURNING id::text AS id
    `);
    if (!inserted[0]) return fail(429, "Tunggu 30 detik sebelum menerbitkan topik berikutnya.");

    revalidatePath("/forum");
    revalidatePath("/app/komunitas");
    return NextResponse.json({ ok: true, slug, topicId: inserted[0].id, pesan: "Topik berhasil diterbitkan." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-forum-topic] Create failed", safeErrorName(reason));
    return fail(500, "Topik belum dapat diterbitkan. Coba lagi beberapa saat lagi.");
  }
}
