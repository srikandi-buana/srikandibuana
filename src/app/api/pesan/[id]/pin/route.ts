/**
 * /api/pesan/[id]/pin — sematan pesan percakapan.
 * GET daftar sematan; POST { pesanId } sematkan; DELETE { pesanId } lepas.
 */
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";
import { sematkanPesan, lepasSematan } from "@/lib/pesan-kirim";
import { muatPinnedPercakapan } from "@/lib/pesan";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const pinned = await muatPinnedPercakapan(id);
  return jsonSukses({ pinned });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const body = (await request.json().catch(() => ({}))) as { pesanId?: string };
  const pesanId = String(body.pesanId ?? "");
  if (!pesanId) return jsonGagal(400, "Pesan tidak disebutkan.");
  const hasil = await sematkanPesan(penjaga.identity.userId, id, pesanId);
  if (!hasil.ok) return jsonGagal(403, hasil.pesan ?? "Gagal menyematkan.");
  return jsonSukses({ ok: true });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const body = (await request.json().catch(() => ({}))) as { pesanId?: string };
  const pesanId = String(body.pesanId ?? "");
  if (!pesanId) return jsonGagal(400, "Pesan tidak disebutkan.");
  const hasil = await lepasSematan(penjaga.identity.userId, id, pesanId);
  if (!hasil.ok) return jsonGagal(403, hasil.pesan ?? "Gagal melepas sematan.");
  return jsonSukses({ ok: true });
}
