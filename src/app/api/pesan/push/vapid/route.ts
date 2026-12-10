/**
 * /api/pesan/push/vapid — kunci publik VAPID untuk langganan Web Push.
 * Tanpa VAPID terkonfigurasi, mengembalikan { tersedia: false } (jujur).
 */
import { jagaApi, jsonSukses } from "@/lib/pesan-api";
import { kunciPublikVapid } from "@/lib/pesan-push";

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const kunci = kunciPublikVapid();
  return jsonSukses({ tersedia: Boolean(kunci), publicKey: kunci });
}
