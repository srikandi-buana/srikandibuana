import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(status: number, pesan: string) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

function safeErrorName(reason: unknown) {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

/** Idempotently set the current user's like state for an active forum topic. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  let body: { topicId?: unknown; replyId?: unknown; targetType?: unknown; liked?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "Format permintaan tidak valid.");
  }
  const targetType = body.targetType === "reply" || typeof body.replyId === "string" ? "reply" : "topic";
  const targetId = targetType === "reply"
    ? (typeof body.replyId === "string" ? body.replyId.trim() : "")
    : (typeof body.topicId === "string" ? body.topicId.trim() : "");
  if (!UUID_RE.test(targetId) || typeof body.liked !== "boolean") {
    return fail(400, "Konten atau status suka tidak valid.");
  }

  try {
    const sql = getV9Sql();
    if (targetType === "reply") {
      if (body.liked) {
        const rows = rowsFromResult<{ id: string; jumlah_suka: number; disukai_saya: boolean }>(await sql`
          WITH target AS MATERIALIZED (
            SELECT id FROM komunitas.balasan WHERE id = ${targetId}::uuid AND status = 'aktif' LIMIT 1
          ), inserted AS (
            INSERT INTO komunitas.suka (balasan_id, pengguna_id)
            SELECT target.id, ${identity.userId} FROM target
            WHERE NOT EXISTS (SELECT 1 FROM komunitas.suka AS existing WHERE existing.balasan_id = target.id AND existing.pengguna_id = ${identity.userId})
            RETURNING id
          )
          SELECT target.id::text AS id,
            (SELECT count(*)::int FROM komunitas.suka AS suka WHERE suka.balasan_id = target.id) AS jumlah_suka,
            EXISTS (SELECT 1 FROM komunitas.suka AS suka WHERE suka.balasan_id = target.id AND suka.pengguna_id = ${identity.userId}) AS disukai_saya
          FROM target
        `);
        if (!rows[0]) return fail(404, "Balasan tidak ditemukan atau tidak tersedia.");
        return NextResponse.json({ ok: true, ...rows[0] }, { headers: NO_STORE });
      }
      const rows = rowsFromResult<{ id: string; jumlah_suka: number; disukai_saya: boolean }>(await sql`
        WITH target AS MATERIALIZED (SELECT id FROM komunitas.balasan WHERE id = ${targetId}::uuid LIMIT 1),
        removed AS (DELETE FROM komunitas.suka AS suka USING target WHERE suka.balasan_id = target.id AND suka.pengguna_id = ${identity.userId} RETURNING suka.id)
        SELECT target.id::text AS id,
          (SELECT count(*)::int FROM komunitas.suka AS suka WHERE suka.balasan_id = target.id) AS jumlah_suka,
          EXISTS (SELECT 1 FROM komunitas.suka AS suka WHERE suka.balasan_id = target.id AND suka.pengguna_id = ${identity.userId}) AS disukai_saya
        FROM target
      `);
      if (!rows[0]) return fail(404, "Balasan tidak ditemukan.");
      return NextResponse.json({ ok: true, ...rows[0] }, { headers: NO_STORE });
    }

    if (body.liked) {
      const rows = rowsFromResult<{ id: string; jumlah_suka: number; disukai_saya: boolean }>(await sql`
        WITH target AS MATERIALIZED (
          SELECT id FROM komunitas.topik
          WHERE id = ${targetId}::uuid AND status = 'aktif' AND jenis <> 'status'
          LIMIT 1
        ),
        inserted AS (
          INSERT INTO komunitas.suka (topik_id, pengguna_id)
          SELECT target.id, ${identity.userId} FROM target
          WHERE NOT EXISTS (SELECT 1 FROM komunitas.suka AS existing WHERE existing.topik_id = target.id AND existing.pengguna_id = ${identity.userId})
          RETURNING id
        )
        SELECT target.id::text AS id,
          (SELECT count(*)::int FROM komunitas.suka AS suka WHERE suka.topik_id = target.id) AS jumlah_suka,
          EXISTS (SELECT 1 FROM komunitas.suka AS suka WHERE suka.topik_id = target.id AND suka.pengguna_id = ${identity.userId}) AS disukai_saya
        FROM target
      `);
      const row = rows[0];
      if (!row) return fail(404, "Topik tidak ditemukan atau tidak tersedia.");
      return NextResponse.json({ ok: true, ...row }, { headers: NO_STORE });
    }

    const rows = rowsFromResult<{ id: string; jumlah_suka: number; disukai_saya: boolean }>(await sql`
      WITH target AS MATERIALIZED (
        SELECT id FROM komunitas.topik WHERE id = ${targetId}::uuid LIMIT 1
      ),
      removed AS (
        DELETE FROM komunitas.suka AS suka
        USING target
        WHERE suka.topik_id = target.id AND suka.pengguna_id = ${identity.userId}
        RETURNING suka.id
      )
      SELECT target.id::text AS id,
        (SELECT count(*)::int FROM komunitas.suka AS suka WHERE suka.topik_id = target.id) AS jumlah_suka,
        EXISTS (SELECT 1 FROM komunitas.suka AS suka WHERE suka.topik_id = target.id AND suka.pengguna_id = ${identity.userId}) AS disukai_saya
      FROM target
    `);
    const row = rows[0];
    if (!row) return fail(404, "Topik tidak ditemukan.");
    return NextResponse.json({ ok: true, ...row }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-forum-like] Update failed", safeErrorName(reason));
    return fail(500, "Status suka belum dapat disimpan. Coba lagi.");
  }
}
