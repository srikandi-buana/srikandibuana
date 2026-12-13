import { NextResponse } from "next/server";
import { getIdentity, can } from "@/lib/session";
import { loadSelfProfileCv } from "@/lib/self-profile";
import { saveProfileCv, type ProfileCvInput } from "@/app/actions/profile-cv";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const validBearer = (request: Request) => /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "");

export async function GET(request: Request) {
  if (!validBearer(request)) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  try {
    const cv = await loadSelfProfileCv(identity);
    return NextResponse.json({ ok: true, cv: { summary: cv.summary, educations: cv.educations, experiences: cv.experiences, skills: cv.skills } }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-profile-cv] Read failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "CV pribadi belum dapat dimuat.");
  }
}

/** Reuses the existing self-service CV validator and persistence workflow. */
export async function PUT(request: Request) {
  if (!validBearer(request)) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "member:self")) return fail(403, "CV pribadi tidak tersedia untuk akun ini.");
  let body: ProfileCvInput;
  try { body = await request.json(); } catch { return fail(400, "Format CV tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Format CV tidak valid.");
  try {
    const result = await saveProfileCv(body);
    return result.ok ? NextResponse.json({ ok: true, pesan: result.message }, { headers: NO_STORE }) : fail(400, result.message);
  } catch (reason) {
    console.warn("[mobile-profile-cv] Update failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "CV belum dapat disimpan.");
  }
}
