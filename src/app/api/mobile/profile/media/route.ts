import { NextResponse } from "next/server";
import { getIdentity, can } from "@/lib/session";
import { saveProfileMedia } from "@/app/actions/profile-cv";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/** Upload a self-owned avatar/banner through the existing verified file-storage workflow. */
export async function POST(request: Request) {
  if (!/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "")) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  if (!can(identity, "member:self")) return fail(403, "Pengelolaan foto profil hanya tersedia untuk akun dengan akses profil mandiri.");
  let form: FormData;
  try { form = await request.formData(); } catch { return fail(400, "Berkas unggahan tidak valid."); }
  try {
    const result = await saveProfileMedia(form);
    return result.ok ? NextResponse.json({ ok: true, pesan: result.message }, { headers: NO_STORE }) : fail(400, result.message);
  } catch (reason) {
    console.warn("[mobile-profile-media] Upload failed", reason instanceof Error ? reason.name : "UnknownError");
    return fail(500, "Foto profil belum dapat disimpan.");
  }
}
