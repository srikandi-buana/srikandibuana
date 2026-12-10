/**
 * /api/pesan/[id]/pesan/[pesanId]/reaksi — set/hapus reaksi emoji.
 * POST { emoji: "👍" | null } — null berarti hapus reaksi saya.
 */
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";
import { gantiReaksi, EMOJI_BOLEH } from "@/lib/pesan-kirim";

export async function POST(request: Request, { params }: { params: Promise<{ id: string; pesanId: string }> }) {
  const { id, pesanId } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  let emoji: string | null = null;
  try {
    const body = (await request.json()) as { emoji?: string | null };
    emoji = body.emoji ?? null;
  } catch {
    return jsonGagal(400, "Permintaan tidak valid.");
  }
  if (emoji !== null && !(EMOJI_BOLEH as readonly string[]).includes(emoji)) {
    return jsonGagal(400, "Emoji tidak didukung.");
  }

  const hasil = await gantiReaksi(identity.userId, id, pesanId, emoji);
  if (!hasil.ok) return jsonGagal(403, hasil.pesan ?? "Gagal mengubah reaksi.");
  return jsonSukses({ ok: true });
}
