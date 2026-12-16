import { NextResponse } from "next/server";
import { cancelOwnTrainingSession } from "@/app/actions/member-training";
import { can, getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/** Native entry point delegates to the shared member self-service workflow. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) {
    return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  }
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "member:self")) return fail(403, "Pembatalan pendaftaran hanya tersedia untuk anggota.");

  let body: { sessionId?: unknown };
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!UUID_RE.test(sessionId)) return fail(400, "Identitas pelatihan tidak valid.");

  try {
    const result = await cancelOwnTrainingSession(sessionId);
    return result.ok
      ? NextResponse.json({ ok: true, pesan: result.message }, { headers: NO_STORE })
      : fail(409, result.message);
  } catch (reason) {
    console.warn("[mobile-training-cancel] Request failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Pendaftaran belum dapat dibatalkan. Periksa koneksi lalu coba lagi.");
  }
}
