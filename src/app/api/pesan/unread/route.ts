/** /api/pesan/unread — badge pesan belum dibaca (data nyata, ringan). */
import { hitungBelumBaca } from "@/lib/pesan";
import { jagaApi, jsonSukses } from "@/lib/pesan-api";

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const hitung = await hitungBelumBaca(penjaga.identity.userId);
  return jsonSukses({ ...hitung, total: hitung.pesan + hitung.permintaan });
}
