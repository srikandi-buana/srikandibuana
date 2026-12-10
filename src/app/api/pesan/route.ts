/**
 * /api/pesan — kotak masuk (GET: daftar + pencarian) dan pembuatan percakapan
 * (POST: DM idempoten / grup baru). Otorisasi: sesi aktif (jagaApi).
 */
import { NextResponse } from "next/server";
import { buatGrup, cariAtauBuatPribadi } from "@/lib/pesan-kirim";
import { muatKotakMasuk, muatPermintaan, pastikanPercakapanAsisten } from "@/lib/pesan";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const url = new URL(request.url);
  const tab = (url.searchParams.get("tab") ?? "semua") as "semua" | "belum" | "pribadi" | "grup";
  const cari = url.searchParams.get("q") ?? "";
  const sertakanArsip = url.searchParams.get("arsip") === "1";

  // Sapaan otomatis pengguna baru: percakapan dengan Asisten Srikandi Buana
  // disiapkan sekali (idempoten) beserta pesan pembukanya.
  let asisten: { percakapanId: string; baru: boolean } | null = null;
  try {
    asisten = await pastikanPercakapanAsisten(identity.userId);
  } catch {
    asisten = null;
  }

  const [percakapan, permintaan] = await Promise.all([
    muatKotakMasuk(identity.userId, { tab, cari, sertakanArsip }),
    muatPermintaan(identity.userId),
  ]);
  return jsonSukses({ percakapan, permintaan, asisten });
}

export async function POST(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  let body: { kepada?: string; judul?: string; anggota?: string[] };
  try {
    body = await request.json();
  } catch {
    return jsonGagal(400, "Isi permintaan tidak valid.");
  }

  if (body.kepada) {
    const percakapanId = await cariAtauBuatPribadi(identity.userId, String(body.kepada));
    if (!percakapanId) return jsonGagal(400, "Pengguna tujuan tidak valid.");
    return jsonSukses({ percakapanId });
  }

  if (body.judul) {
    const percakapanId = await buatGrup(
      identity.userId,
      String(body.judul),
      Array.isArray(body.anggota) ? body.anggota.map(String) : [],
    );
    if (!percakapanId) return jsonGagal(400, "Nama grup wajib diisi.");
    return jsonSukses({ percakapanId });
  }

  return jsonGagal(400, "Tentukan tujuan percakapan (kepada) atau nama grup (judul).");
}
