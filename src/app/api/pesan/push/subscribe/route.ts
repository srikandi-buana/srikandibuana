/**
 * /api/pesan/push/subscribe — kelola langganan Web Push (VAPID).
 * POST { endpoint, keys: { p256dh, auth } } — daftar/perbarui perangkat.
 * DELETE { endpoint } — cabut langganan perangkat ini.
 */
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";
import { simpanLangganan, hapusLangganan, type LanggananPush } from "@/lib/pesan-push";

export async function POST(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const body = (await request.json().catch(() => null)) as { langganan?: LanggananPush } | null;
  if (!body?.langganan) return jsonGagal(400, "Langganan tidak ada.");
  const hasil = await simpanLangganan(penjaga.identity.userId, body.langganan);
  if (!hasil.ok) return jsonGagal(400, hasil.pesan ?? "Gagal menyimpan langganan.");
  return jsonSukses({ ok: true });
}

export async function DELETE(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const body = (await request.json().catch(() => null)) as { endpoint?: string } | null;
  if (!body?.endpoint) return jsonGagal(400, "Endpoint tidak ada.");
  await hapusLangganan(penjaga.identity.userId, body.endpoint);
  return jsonSukses({ ok: true });
}
