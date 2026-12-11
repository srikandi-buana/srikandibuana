/**
 * Penjaga API modul Pesan — autentikasi sesi + CSRF same-origin untuk setiap
 * permintaan mutasi. Dipakai seluruh /api/pesan/*.
 */
import { NextResponse } from "next/server";
import { getIdentity, type AppIdentity } from "@/lib/session";
import { isSameOrigin } from "@/lib/request-origin";

export function jsonGagal(status: number, pesan: string, kode?: string): NextResponse {
  return NextResponse.json({ ok: false, pesan, kode }, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonSukses(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, ...((data as object) ?? {}) }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Autentikasi + CSRF. Mengembalikan identitas atau respons siap kirim. */
export async function jagaApi(
  request: Request,
  opsi: { mutasi?: boolean } = {},
): Promise<{ identity: AppIdentity; gagal?: undefined } | { identity?: undefined; gagal: NextResponse }> {
  const identity = await getIdentity();
  if (!identity) return { gagal: jsonGagal(401, "Sesi tidak valid. Silakan masuk kembali.", "sesi") };
  if (opsi.mutasi) {
    const aman = isSameOrigin(request.headers.get("origin"), [
      request.headers.get("host"),
      request.headers.get("x-forwarded-host"),
    ]);
    const authorization = request.headers.get("authorization");
    const nativeBearer = authorization !== null &&
      /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(authorization);
    if (!aman && !nativeBearer) {
      return { gagal: jsonGagal(403, "Permintaan ditolak (asal tidak dikenal).", "csrf") };
    }
  }
  return { identity };
}
