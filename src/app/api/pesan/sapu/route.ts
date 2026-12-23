/**
 * /api/pesan/sapu — SAPU BERSIH data pesan di sisi pengguna.
 * POST: (1) sembunyikan seluruh riwayat semua percakapan milik pengguna ini
 * (pesan.sembunyi — murni tampilan, tidak menghapus pesan siapa pun),
 * (2) buang langganan Web Push yang pernah gagal, (3) bersihkan jejak
 * "sedang mengetik". Aman, non-destruktif, idempoten.
 */
import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { jagaApi, jsonSukses } from "@/lib/pesan-api";

export async function POST(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();

  // 1. Kosongkan seluruh riwayat dari tampilan saya.
  const tersembunyi = rowsFromResult<{ jumlah: number }>(await sql`
    INSERT INTO v9.messages_hidden (message_id,user_id)
    SELECT m.id, ${identity.userId}
    FROM v9.messages AS m
    INNER JOIN v9.messages_participants AS p
      ON p.thread_id = m.thread_id AND p.user_id = ${identity.userId} AND p.left_at IS NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM v9.messages_hidden AS sm WHERE sm.message_id = m.id AND sm.user_id = ${identity.userId}
    )
    RETURNING 1
  `);
  await sql`
    UPDATE v9.messages_participants SET last_read_at = now(), typing_at = NULL
    WHERE user_id = ${identity.userId}
  `;

  // 2. Buang langganan Web Push yang pernah gagal (perangkat mati/penolakan).
  const push = rowsFromResult<{ jumlah: number }>(await sql`
    DELETE FROM v9.messages_push_subscriptions
    WHERE user_id = ${identity.userId} AND failed_at IS NOT NULL
    RETURNING 1
  `);

  return jsonSukses({ tersembunyi: tersembunyi.length, push: push.length });
}
