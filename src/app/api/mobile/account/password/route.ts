import { NextResponse } from "next/server";
import { changePasswordForSession } from "@/lib/account-settings";
import { getIdentity } from "@/lib/session";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/** Change the authenticated account password while retaining this mobile session. */
export async function POST(request: Request) {
  const match = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(request.headers.get("authorization") ?? "");
  if (!match) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");

  let body: { currentPassword?: unknown; newPassword?: unknown; confirmPassword?: unknown };
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Format permintaan tidak valid.");
  if ([body.currentPassword, body.newPassword, body.confirmPassword].some((value) => typeof value !== "string")) {
    return fail(400, "Format kata sandi tidak valid.");
  }

  const result = await changePasswordForSession(identity, match[1], {
    currentPassword: body.currentPassword as string,
    newPassword: body.newPassword as string,
    confirmPassword: body.confirmPassword as string,
  });
  if (!result.ok) return fail(result.status ?? 400, result.message);
  return NextResponse.json({ ok: true, pesan: result.message, revokedSessions: result.revokedSessions ?? 0 }, { headers: NO_STORE });
}
