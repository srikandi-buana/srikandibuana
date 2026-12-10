/**
 * /api/pesan/[id]/pesan/[pesanId]/teruskan — teruskan pesan ke percakapan lain.
 * POST { kePercakapanId } — penerima harus peserta kedua sisi; jejak sumber disimpan.
 */
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";
import { teruskanPesan } from "@/lib/pesan-kirim";

export async function POST(request: Request, { params }: { params: Promise<{ id: string; pesanId: string }> }) {
  const { id, pesanId } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  let kePercakapanId = "";
  try {
    const body = (await request.json()) as { kePercakapanId?: string };
    kePercakapanId = String(body.kePercakapanId ?? "");
  } catch {
    return jsonGagal(400, "Permintaan tidak valid.");
  }
  if (!/^[0-9a-f-]{36}$/i.test(kePercakapanId)) return jsonGagal(400, "Tujuan tidak valid.");

  const hasil = await teruskanPesan(identity.userId, pesanId, id, kePercakapanId);
  if (!hasil.ok) return jsonGagal(403, hasil.pesan ?? "Gagal meneruskan pesan.");
  return jsonSukses({ pesanId: hasil.pesanBaruId });
}
