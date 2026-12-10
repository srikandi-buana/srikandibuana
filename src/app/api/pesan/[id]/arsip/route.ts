/**
 * /api/pesan/[id]/arsip — arsipkan/batalkan arsip percakapan (pribadi).
 * POST arsipkan; DELETE batalkan. Berlaku hanya untuk akun pemanggil.
 */
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";
import { aturArsip } from "@/lib/pesan-kirim";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const hasil = await aturArsip(penjaga.identity.userId, id, true);
  if (!hasil.ok) return jsonGagal(403, hasil.pesan ?? "Gagal mengarsipkan.");
  return jsonSukses({ ok: true });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const hasil = await aturArsip(penjaga.identity.userId, id, false);
  if (!hasil.ok) return jsonGagal(403, hasil.pesan ?? "Gagal membatalkan arsip.");
  return jsonSukses({ ok: true });
}
