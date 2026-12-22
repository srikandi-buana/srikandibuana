import { NextResponse } from "next/server";
import { getIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getTopikDetail, peranBolehModerasi } from "@/lib/community-forum";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const HIDDEN_STATUSES = new Set(["ditarik", "ditolak", "disembunyikan", "dihapus", "menunggu"]);

function fail(status: number, pesan: string) {
  return NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
}

/** Mobile topic detail; hidden content is visible only to its author or a moderator. */
export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  const { slug } = await context.params;
  if (typeof slug !== "string" || slug.length < 2 || slug.length > 120) return fail(400, "Identitas topik tidak valid.");

  try {
    const topic = await getTopikDetail(slug, identity.userId);
    if (!topic) return fail(404, "Topik tidak ditemukan.");

    let communityRole: string | null = null;
    try {
      const sql = getV9Sql();
      communityRole = rowsFromResult<{ peran: string | null }>(await sql`
        SELECT role AS peran FROM v9.community_members WHERE user_id = ${identity.userId} LIMIT 1
      `)[0]?.peran ?? null;
    } catch {
      // Role-based moderation can still be granted by the organization's identity.
    }
    const moderator = can(identity, "member:community:moderate") || peranBolehModerasi(communityRole);
    const author = identity.userId === topic.penulisId;
    if (HIDDEN_STATUSES.has(topic.status) && !author && !moderator) return fail(404, "Topik tidak ditemukan.");

    const replies = topic.balasan
      .filter((reply) => !HIDDEN_STATUSES.has(reply.status) || moderator || reply.penulisId === identity.userId)
      .map((reply) => ({ ...reply, canEdit: reply.penulisId === identity.userId, canReport: reply.penulisId !== identity.userId }));
    return NextResponse.json({ ok: true, topic: { ...topic, balasan: replies }, permissions: {
      canReply: topic.status === "aktif" || topic.status === "terkunci",
      canEdit: author,
      canReport: !author,
      canModerate: moderator,
    } }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-forum-detail] Load failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Detail topik belum dapat dimuat. Coba lagi.");
  }
}
