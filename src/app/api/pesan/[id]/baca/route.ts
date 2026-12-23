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
      UPDATE v9.messages_participants SET last_read_at = now(), active_at = now()
      WHERE thread_id = ${id} AND user_id = ${identity.userId} AND left_at IS NULL
    `;
    // Tandai pesan lawan sebagai dibaca (receipt per pesan, peserta saja).
    // Upsert (dulu ON CONFLICT DO UPDATE): yang sudah ada → dibaca_pada
    // dipertahankan (COALESCE lama); yang belum ada → INSERT.
    await sql`
      UPDATE v9.messages_reads SET read_at = COALESCE(read_at, now())
      WHERE user_id = ${identity.userId}
        AND message_id IN (SELECT id FROM v9.messages
          WHERE thread_id = ${id} AND sender_id <> ${identity.userId})
    `;
    await sql`
      INSERT INTO v9.messages_reads (message_id, user_id, read_at)
      SELECT m.id, ${identity.userId}, now()
      FROM v9.messages AS m
      WHERE m.thread_id = ${id} AND m.sender_id <> ${identity.userId}
        AND NOT EXISTS (SELECT 1 FROM v9.messages_reads AS existing
          WHERE existing.message_id = m.id AND existing.user_id = ${identity.userId})
    `;
  } else {
    await perbaruiDenyut(identity.userId, id);
  }
  return jsonSukses({ dibaca: pref.tandaBaca });
}
