import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Materi belajar anggota (langkah 46) — perpustakaan tutorial/video yang
 * sudah dipublikasikan (v9.training_tutorials, status 'published').
 *
 * Hanya konten published yang dikirim; draf/tarik-tayang tidak pernah
 * bocor ke aplikasi anggota.
 */

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  if (!bearer) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "member:self")) return fail(403, "Materi belajar tidak tersedia untuk akun ini.");

  const params = new URL(request.url).searchParams;
  const slug = (params.get("slug") ?? "").trim().toLowerCase();
  const rawLimit = params.get("limit") ?? "30";
  const limit = Number(rawLimit);
  if (slug !== "" && (!SLUG.test(slug) || slug.length > 80)) return fail(400, "Slug materi tidak valid.");
  if (slug === "" && (!/^\d{1,2}$/.test(rawLimit) || !Number.isSafeInteger(limit) || limit < 1 || limit > 50)) {
    return fail(400, "Batas daftar materi tidak valid.");
  }

  try {
    const sql = getV9Sql();
    if (slug !== "") {
      const rows = rowsFromResult<{
        id: string; slug: string; title: string; summary: string | null; body: string;
        video_url: string | null; duration_label: string | null; category_label: string | null;
        updated_at: string;
      }>(await sql`
        WITH request_context AS MATERIALIZED (
          SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
        )
        SELECT tutorial.id::text AS id, tutorial.slug, tutorial.title, tutorial.summary, tutorial.body,
          tutorial.video_url, tutorial.duration_label, tutorial.category_label,
          to_char(tutorial.updated_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS updated_at
        FROM v9.training_tutorials AS tutorial
        CROSS JOIN request_context
        WHERE tutorial.organization_id = ${identity.organizationId}
          AND tutorial.status = 'published'
          AND tutorial.slug = ${slug}
      `);
      if (!rows[0]) return fail(404, "Materi tidak ditemukan atau belum dipublikasikan.");
      return NextResponse.json({ ok: true, material: rows[0] }, { headers: NO_STORE });
    }

    const rows = rowsFromResult<{
      id: string; slug: string; title: string; summary: string | null;
      video_url: string | null; duration_label: string | null; category_label: string | null;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT tutorial.id::text AS id, tutorial.slug, tutorial.title, tutorial.summary,
        tutorial.video_url, tutorial.duration_label, tutorial.category_label
      FROM v9.training_tutorials AS tutorial
      CROSS JOIN request_context
      WHERE tutorial.organization_id = ${identity.organizationId}
        AND tutorial.status = 'published'
      ORDER BY tutorial.updated_at DESC, tutorial.id
      LIMIT ${limit}
    `);
    return NextResponse.json({ ok: true, materials: rows }, { headers: NO_STORE });
  } catch {
    return fail(500, "Materi belajar tidak dapat dimuat.");
  }
}
