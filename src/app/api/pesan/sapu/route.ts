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
    INSERT INTO pesan.sembunyi (pesan_id, user_id)
    SELECT m.id, ${identity.userId}
    FROM pesan.pesan AS m
    INNER JOIN pesan.peserta AS p
      ON p.percakapan_id = m.percakapan_id AND p.user_id = ${identity.userId} AND p.keluar_pada IS NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM pesan.sembunyi AS sm WHERE sm.pesan_id = m.id AND sm.user_id = ${identity.userId}
    )
    RETURNING 1
  `);
  await sql`
    UPDATE pesan.peserta SET terakhir_baca_pada = now(), mengetik_pada = NULL
    WHERE user_id = ${identity.userId}
  `;

  // 2. Buang langganan Web Push yang pernah gagal (perangkat mati/penolakan).
  const push = rowsFromResult<{ jumlah: number }>(await sql`
    DELETE FROM pesan.langganan_push
    WHERE user_id = ${identity.userId} AND gagal_terakhir IS NOT NULL
    RETURNING 1
  `);

  return jsonSukses({ tersembunyi: tersembunyi.length, push: push.length });
}
