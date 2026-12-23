/**
 * /api/pesan/{id}/bersihkan — SAPU BERSIH satu percakapan (sisi saya).
 * POST: sembunyikan seluruh riwayat percakapan ini dari tampilan pengguna
 * (pesan.sembunyi) + tandai sudah dibaca. Murni per-pengguna — pesan tidak
 * dihapus dan lawan bicara tetap melihat riwayatnya sendiri.
 */
import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { apakahPeserta } from "@/lib/pesan";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) {
    return jsonGagal(404, "Percakapan tidak ditemukan.");
  }

  const rows = rowsFromResult<{ jumlah: number }>(await sql`
    INSERT INTO v9.messages_hidden (message_id, user_id)
    SELECT m.id, ${identity.userId}
    FROM v9.messages AS m
    WHERE m.thread_id = ${id}
      AND NOT EXISTS (
        SELECT 1 FROM v9.messages_hidden AS sm WHERE sm.message_id = m.id AND sm.user_id = ${identity.userId}
      )
    RETURNING 1
  `);
  await sql`
    UPDATE v9.messages_participants SET last_read_at = now()
    WHERE thread_id = ${id} AND user_id = ${identity.userId}
  `;
  return jsonSukses({ disembunyikan: rows.length });
}
