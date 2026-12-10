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
    await sql`
      INSERT INTO pesan.pembaca (pesan_id, user_id, dibaca_pada)
      SELECT m.id, ${identity.userId}, now()
      FROM pesan.pesan AS m
      WHERE m.percakapan_id = ${id} AND m.pengirim_id <> ${identity.userId}
      ON CONFLICT (pesan_id, user_id) DO UPDATE SET dibaca_pada = COALESCE(pesan.pembaca.dibaca_pada, now())
    `;
  } else {
    await perbaruiDenyut(identity.userId, id);
  }
  return jsonSukses({ dibaca: pref.tandaBaca });
}
