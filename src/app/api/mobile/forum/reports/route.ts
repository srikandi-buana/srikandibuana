import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { peranBolehModerasi } from "@/lib/community-forum";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

async function moderator() {
  const identity = await getIdentity();
  if (!identity) return null;
  if (can(identity, "member:community:moderate")) return identity;
  const sql = getV9Sql();
  const role = rowsFromResult<{ peran: string | null }>(await sql`
    SELECT role AS peran FROM v9.community_members WHERE user_id = ${identity.userId} LIMIT 1
  `)[0]?.peran ?? null;
  return peranBolehModerasi(role) ? identity : null;
}

/** Moderator-only mobile report queue. Ownership flags prevent self-review. */
export async function GET(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  let identity;
  try { identity = await moderator(); } catch { return fail(403, "Antrean ini hanya tersedia untuk pengurus komunitas."); }
  if (!identity) return fail(403, "Antrean ini hanya tersedia untuk pengurus komunitas.");
  const filter = new URL(request.url).searchParams.get("status");
  if (filter && !["terbuka", "diproses", "selesai"].includes(filter)) return fail(400, "Filter laporan tidak dikenal.");
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; sasaran: string; sasaran_id: string; judul_topik: string; slug_topik: string;
      cuplikan: string; penulis: string; pelapor: string; alasan: string; detail: string | null;
      status: string; waktu: string; can_handle: boolean;
    }>(await sql`
      SELECT l.id::text AS id,
        CASE WHEN l.topik_id IS NOT NULL THEN 'topik' ELSE 'balasan' END AS sasaran,
        COALESCE(l.topik_id, l.balasan_id)::text AS sasaran_id,
        t.title AS judul_topik, t.slug AS slug_topik,
        LEFT(COALESCE(t.content, b.content), 180) AS cuplikan,
        COALESCE(pa.full_name, aa.email) AS penulis,
        COALESCE(pl.full_name, al.email) AS pelapor,
        l.alasan, l.detail, l.status,
        to_char(l.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
        (l.pelapor_id <> ${identity.userId}::uuid AND COALESCE(t.author_id, b.author_id) <> ${identity.userId}::uuid) AS can_handle
      FROM komunitas.laporan AS l
      LEFT JOIN v9.forum_topics AS t ON t.id = l.topik_id
      LEFT JOIN v9.forum_replies AS b ON b.id = l.balasan_id
      INNER JOIN v9.user_accounts AS aa ON aa.id = COALESCE(t.author_id, b.author_id)
      LEFT JOIN v9.people AS pa ON pa.id = aa.person_id
      INNER JOIN v9.user_accounts AS al ON al.id = l.pelapor_id
      LEFT JOIN v9.people AS pl ON pl.id = al.person_id
      WHERE (${filter ?? null}::text IS NULL OR l.status = ${filter ?? null})
      ORDER BY (l.status = 'terbuka') DESC, l.dibuat_pada DESC
      LIMIT 60
    `);
    const reports = rows.map((row) => ({
      id: row.id, sasaran: row.sasaran, sasaranId: row.sasaran_id,
      judulTopik: row.judul_topik, slugTopik: row.slug_topik, cuplikan: row.cuplikan,
      penulis: row.penulis, pelapor: row.pelapor, alasan: row.alasan, detail: row.detail,
      status: row.status, waktu: row.waktu, canHandle: Boolean(row.can_handle),
    }));
    return NextResponse.json({ ok: true, reports, terbuka: reports.filter((row) => row.status === "terbuka").length, total: reports.length }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-forum-reports] Load failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Antrean laporan belum dapat dimuat.");
  }
}

/** Mark report as in progress or completed with the same no-self-review rule as web. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  let identity;
  try { identity = await moderator(); } catch { return fail(403, "Hanya pengurus komunitas yang dapat menindak laporan."); }
  if (!identity) return fail(403, "Hanya pengurus komunitas yang dapat menindak laporan.");
  let body: { reportId?: unknown; status?: unknown };
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }
  const id = typeof body.reportId === "string" ? body.reportId.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || (body.status !== "diproses" && body.status !== "selesai")) {
    return fail(400, "Laporan atau status tindak lanjut tidak valid.");
  }
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string; sasaran_id: string }>(await sql`
      WITH updated AS (
        UPDATE komunitas.laporan AS report
        SET status = ${body.status}, ditindak_pada = now(), ditindak_oleh = ${identity.userId}
        WHERE report.id = ${id}::uuid AND report.status <> 'selesai'
          AND report.pelapor_id <> ${identity.userId}
          AND COALESCE(report.topik_id, report.balasan_id) NOT IN (
            SELECT topic.id FROM v9.forum_topics AS topic WHERE topic.author_id = ${identity.userId}
            UNION
            SELECT reply.id FROM v9.forum_replies AS reply WHERE reply.author_id = ${identity.userId}
          )
        RETURNING report.id, report.topik_id, report.balasan_id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.userId}, 'forum.laporan.ditindak', 'forum_laporan', id::text,
          jsonb_build_object('status', ${body.status}) FROM updated RETURNING id
      )
      SELECT updated.id::text AS id, COALESCE(updated.topik_id, updated.balasan_id)::text AS sasaran_id
      FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) return fail(409, "Laporan tidak dapat ditindak—mungkin Anda pelapor atau penulis kontennya, atau laporan sudah selesai.");
    revalidatePath("/forum/laporan");
    revalidatePath("/forum");
    return NextResponse.json({ ok: true, pesan: body.status === "selesai" ? "Laporan diselesaikan." : "Laporan sedang diproses." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-forum-reports] Update failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Tindakan laporan belum tersimpan. Coba lagi.");
  }
}
