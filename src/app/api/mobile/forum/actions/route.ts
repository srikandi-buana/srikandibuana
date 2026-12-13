import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, getIdentity } from "@/lib/session";
import { peranBolehModerasi } from "@/lib/community-forum";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REASONS: Record<string, string> = {
  spam: "Spam", pelecehan: "Pelecehan", data_pribadi: "Data pribadi",
  informasi_salah: "Informasi menyesatkan", lainnya: "Lainnya",
};
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const safeErrorName = (reason: unknown) => reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";

/** Forum owner/report/moderation actions; authority is rechecked server-side for every mutation. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  let body: { action?: unknown; type?: unknown; id?: unknown; slug?: unknown; title?: unknown; content?: unknown; resubmit?: unknown; reason?: unknown; detail?: unknown; decision?: unknown; note?: unknown };
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }
  const action = body.action;
  const type = body.type;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const slug = typeof body.slug === "string" ? body.slug.trim().slice(0, 120) : "";
  if (!UUID_RE.test(id) || (type !== "topic" && type !== "reply")) return fail(400, "Konten tidak valid.");
  if (typeof action !== "string" || !["edit", "withdraw", "delete", "report", "moderate"].includes(action)) return fail(400, "Aksi tidak dikenal.");

  const sql = getV9Sql();
  const table = type === "topic" ? "komunitas.topik" : "komunitas.balasan";
  const authorColumn = "penulis_id";
  try {
    if (action === "edit") {
      const content = typeof body.content === "string" ? body.content.trim().slice(0, 8000) : "";
      if (content.length < (type === "topic" ? 10 : 2)) return fail(400, "Isi terlalu pendek.");
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "";
      if (type === "topic" && title.length < 8) return fail(400, "Judul minimal 8 karakter.");
      const resubmit = body.resubmit === true;
      const result = type === "topic" ? await sql`
        UPDATE komunitas.topik SET judul = ${title}, isi = ${content}, diperbarui_pada = now(),
          status = CASE WHEN ${resubmit} AND status IN ('ditarik', 'ditolak', 'disembunyikan') THEN 'aktif' ELSE status END
        WHERE id = ${id}::uuid AND penulis_id = ${identity.userId} AND status <> 'dihapus'
        RETURNING id
      ` : await sql`
        UPDATE komunitas.balasan SET isi = ${content}, diubah_pada = now(),
          status = CASE WHEN ${resubmit} AND status IN ('ditarik', 'ditolak', 'disembunyikan') THEN 'aktif' ELSE status END
        WHERE id = ${id}::uuid AND penulis_id = ${identity.userId} AND status <> 'dihapus'
        RETURNING id
      `;
      if (!rowsFromResult<{ id: string }>(result)[0]) return fail(403, "Hanya penulis yang dapat menyunting konten ini.");
    } else if (action === "withdraw" || action === "delete") {
      if (type === "topic") {
        const status = action === "withdraw" ? "ditarik" : "dihapus";
        const result = action === "delete" ? await sql`
          WITH updated AS (
            UPDATE komunitas.topik SET status = ${status}, diperbarui_pada = now()
            WHERE id = ${id}::uuid AND penulis_id = ${identity.userId} AND status <> 'dihapus' RETURNING id
          ), audit AS (
            INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
            SELECT ${identity.userId}, 'forum.topik.dihapus_penulis', 'forum_topik', id::text, '{"status":"dihapus"}'::jsonb FROM updated RETURNING id
          ) SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
        ` : await sql`
          UPDATE komunitas.topik SET status = ${status}, diperbarui_pada = now()
          WHERE id = ${id}::uuid AND penulis_id = ${identity.userId} AND status IN ('aktif', 'terkunci') RETURNING id
        `;
        if (!rowsFromResult<{ id: string }>(result)[0]) return fail(403, "Hanya penulis yang dapat menarik atau menghapus topik ini.");
      } else {
        const status = action === "withdraw" ? "ditarik" : "dihapus";
        const result = action === "delete" ? await sql`
          WITH updated AS (
            UPDATE komunitas.balasan SET status = ${status}, diubah_pada = now()
            WHERE id = ${id}::uuid AND penulis_id = ${identity.userId} AND status <> 'dihapus' RETURNING id
          ), audit AS (
            INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
            SELECT ${identity.userId}, 'forum.balasan.dihapus_penulis', 'forum_balasan', id::text, '{"status":"dihapus"}'::jsonb FROM updated RETURNING id
          ) SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
        ` : await sql`
          UPDATE komunitas.balasan SET status = ${status}, diubah_pada = now()
          WHERE id = ${id}::uuid AND penulis_id = ${identity.userId} AND status = 'aktif' RETURNING id
        `;
        if (!rowsFromResult<{ id: string }>(result)[0]) return fail(403, "Hanya penulis yang dapat menarik atau menghapus balasan ini.");
      }
    } else if (action === "report") {
      if (!(typeof body.reason === "string" && body.reason in REASONS)) return fail(400, "Pilih alasan laporan.");
      const detail = typeof body.detail === "string" ? body.detail.trim().slice(0, 1500) : "";
      const target = rowsFromResult<{ author_id: string }>(await (type === "topic" ? sql`
        SELECT penulis_id::text AS author_id FROM komunitas.topik WHERE id = ${id}::uuid AND status <> 'dihapus'
      ` : sql`
        SELECT penulis_id::text AS author_id FROM komunitas.balasan WHERE id = ${id}::uuid AND status <> 'dihapus'
      `))[0];
      if (!target) return fail(404, "Konten tidak ditemukan.");
      if (target.author_id === identity.userId) return fail(403, "Anda tidak dapat melaporkan konten milik sendiri.");
      try {
        const inserted = await sql`
          WITH created AS (
            INSERT INTO komunitas.laporan (topik_id, balasan_id, pelapor_id, alasan, detail)
            VALUES (${type === "topic" ? id : null}::uuid, ${type === "reply" ? id : null}::uuid, ${identity.userId}, ${REASONS[body.reason as string]}, NULLIF(${detail}, ''))
            RETURNING id, topik_id, balasan_id, alasan
          ), audit AS (
            INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
            SELECT ${identity.userId}, 'forum.laporan.dibuat', 'forum_laporan', id::text,
              jsonb_build_object('topik_id', topik_id, 'balasan_id', balasan_id, 'alasan', alasan) FROM created RETURNING id
          ) SELECT created.id::text AS id FROM created INNER JOIN audit ON true
        `;
        if (!rowsFromResult<{ id: string }>(inserted)[0]) return fail(409, "Laporan belum tersimpan.");
      } catch (reason) {
        const message = reason instanceof Error ? reason.message.toLowerCase() : "";
        if (message.includes("laporan_topik_pelapor_once") || message.includes("laporan_balasan_pelapor_once")) return fail(409, "Anda sudah melaporkan konten ini.");
        if (message.includes("from another author only")) return fail(403, "Anda tidak dapat melaporkan konten milik sendiri.");
        throw reason;
      }
    } else {
      if (!can(identity, "member:community:moderate")) {
        const member = rowsFromResult<{ peran: string | null }>(await sql`SELECT peran FROM komunitas.anggota_komunitas WHERE user_id = ${identity.userId} LIMIT 1`)[0];
        if (!peranBolehModerasi(member?.peran ?? null)) return fail(403, "Hanya pengurus komunitas yang dapat memoderasi.");
      }
      if (body.decision !== "aktif" && body.decision !== "disembunyikan" && body.decision !== "ditolak" && body.decision !== "dihapus") return fail(400, "Keputusan moderasi tidak dikenal.");
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
      const own = rowsFromResult<{ own: boolean }>(await (type === "topic" ? sql`
        SELECT penulis_id = ${identity.userId}::uuid AS own FROM komunitas.topik WHERE id = ${id}::uuid
      ` : sql`
        SELECT penulis_id = ${identity.userId}::uuid AS own FROM komunitas.balasan WHERE id = ${id}::uuid
      `))[0];
      const isFounder = identity.roleKey === "super_admin";
      if (!own || (own.own && !isFounder)) return fail(own ? 403 : 404, own ? "Moderator tidak boleh memoderasi kontennya sendiri." : "Konten tidak ditemukan.");
      const result = type === "topic" ? await sql`
        WITH updated AS (
          UPDATE komunitas.topik SET status = ${body.decision}, catatan_moderasi = NULLIF(${note}, ''),
            dimoderasi_oleh = ${identity.userId}, diperbarui_pada = now() WHERE id = ${id}::uuid
          RETURNING id, status, catatan_moderasi
        ), audit AS (
          INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${identity.userId}, 'forum.topik.dimoderasi', 'forum_topik', id::text,
            jsonb_build_object('status', status, 'catatan_moderasi', catatan_moderasi) FROM updated RETURNING id
        ) SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
      ` : await sql`
        WITH updated AS (
          UPDATE komunitas.balasan SET status = ${body.decision}, catatan_moderasi = NULLIF(${note}, ''),
            dimoderasi_oleh = ${identity.userId}, diubah_pada = now() WHERE id = ${id}::uuid
          RETURNING id, status, catatan_moderasi
        ), audit AS (
          INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${identity.userId}, 'forum.balasan.dimoderasi', 'forum_balasan', id::text,
            jsonb_build_object('status', status, 'catatan_moderasi', catatan_moderasi) FROM updated RETURNING id
        ) SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
      `;
      if (!rowsFromResult<{ id: string }>(result)[0]) return fail(404, "Konten tidak ditemukan.");
    }

    if (slug) revalidatePath(`/forum/topik/${slug}`);
    revalidatePath("/forum");
    return NextResponse.json({ ok: true, pesan: action === "report" ? "Laporan terkirim. Pengurus akan menindaklanjuti." : "Perubahan berhasil disimpan." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-forum-action] Failed", safeErrorName(reason));
    return fail(500, "Aksi belum dapat diselesaikan. Coba lagi.");
  }
}
