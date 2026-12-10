/**
 * /api/pesan/komunitas — grup percakapan komunitas (jenis 'komunitas').
 * POST: cari-atau-buat (idempoten) + sinkron anggota dari komunitas.
 * Hanya anggota komunitas (komunitas.anggota_komunitas) yang boleh membuka.
 */
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";
import { cariAtauBuatKomunitas } from "@/lib/pesan-kirim";

export async function POST(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const hasil = await cariAtauBuatKomunitas(penjaga.identity.userId);
  if (!hasil.ok) return jsonGagal(403, hasil.pesan ?? "Gagal membuka grup komunitas.");
  return jsonSukses({ percakapanId: hasil.percakapanId });
}
