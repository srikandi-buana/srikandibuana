/**
 * /api/pesan/[id]/baca — tandai percakapan sudah dibaca.
 * Hanya mencatat tanda baca bila PEMILIK preferensi `tanda_baca` aktif
 * (privasi: menonaktifkan tanda baca berarti tidak mengirim receipt).
 */
import { getV9Sql } from "@/lib/db";
import { apakahPeserta, muatPreferensi } from "@/lib/pesan";
import { perbaruiDenyut } from "@/lib/pesan";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) return jsonGagal(404, "Percakapan tidak ditemukan.");

  const pref = await muatPreferensi(identity.userId);
  if (pref.tandaBaca) {
    await sql`
      UPDATE pesan.peserta SET terakhir_baca_pada = now(), aktif_pada = now()
      WHERE percakapan_id = ${id} AND user_id = ${identity.userId} AND keluar_pada IS NULL
    `;
    // Tandai pesan lawan sebagai dibaca (receipt per pesan, peserta saja).
    // Upsert (dulu ON CONFLICT DO UPDATE): yang sudah ada → dibaca_pada
    // dipertahankan (COALESCE lama); yang belum ada → INSERT.
    await sql`
      UPDATE pesan.pembaca SET dibaca_pada = COALESCE(dibaca_pada, now())
      WHERE user_id = ${identity.userId}
        AND pesan_id IN (SELECT id FROM pesan.pesan
          WHERE percakapan_id = ${id} AND pengirim_id <> ${identity.userId})
    `;
    await sql`
      INSERT INTO pesan.pembaca (pesan_id, user_id, dibaca_pada)
      SELECT m.id, ${identity.userId}, now()
      FROM pesan.pesan AS m
      WHERE m.percakapan_id = ${id} AND m.pengirim_id <> ${identity.userId}
        AND NOT EXISTS (SELECT 1 FROM pesan.pembaca AS existing
          WHERE existing.pesan_id = m.id AND existing.user_id = ${identity.userId})
    `;
  } else {
    await perbaruiDenyut(identity.userId, id);
  }
  return jsonSukses({ dibaca: pref.tandaBaca });
}
