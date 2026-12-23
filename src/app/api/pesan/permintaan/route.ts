/**
 * /api/pesan/permintaan — kotak Permintaan Pesan.
 * GET: daftar (kategori diikuti / lainnya / ditolak / diblokir).
 * POST: aksi penerima — terima | tolak | blokir (hanya penerima yang boleh).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { muatPermintaan } from "@/lib/pesan";
import { catatPeristiwaGrup } from "@/lib/pesan-kirim";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  return jsonSukses({ permintaan: await muatPermintaan(penjaga.identity.userId) });
}

export async function POST(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  let body: { permintaanId?: string; aksi?: string };
  try {
    body = await request.json();
  } catch {
    return jsonGagal(400, "Isi permintaan tidak valid.");
  }
  const aksi = body.aksi;
  if (!body.permintaanId || !["terima", "tolak", "blokir"].includes(aksi ?? "")) {
    return jsonGagal(400, "Aksi permintaan tidak valid.");
  }

  const sql = getV9Sql();
  const rows = rowsFromResult<{ id: string; percakapan_id: string; pengirim_id: string; status: string }>(await sql`
    SELECT id, thread_id::text AS percakapan_id, sender_id::text AS pengirim_id, status FROM v9.messages_requests
    WHERE id = ${String(body.permintaanId)} AND recipient_id = ${identity.userId}
    LIMIT 1
  `);
  const permintaan = rows[0];
  if (!permintaan) return jsonGagal(404, "Permintaan pesan tidak ditemukan.");
  if (permintaan.status !== "menunggu") return jsonGagal(409, "Permintaan sudah diselesaikan sebelumnya.");

  if (aksi === "terima") {
    await sql`
      UPDATE v9.messages_requests SET status = 'diterima', resolved_at = now()
      WHERE id = ${permintaan.id}
    `;
  } else if (aksi === "tolak") {
    await sql`
      UPDATE v9.messages_requests SET status = 'ditolak', resolved_at = now()
      WHERE id = ${permintaan.id}
    `;
    // Sembunyikan percakapan dari kotak masuk penerima (riwayat pihak lain tetap).
    await sql`
      UPDATE v9.messages_participants SET archived_at = COALESCE(archived_at, now())
      WHERE thread_id = ${permintaan.percakapan_id} AND user_id = ${identity.userId}
    `;
  } else {
    await sql`
      UPDATE v9.messages_requests SET status = 'diblokir', resolved_at = now()
      WHERE id = ${permintaan.id}
    `;
    await sql`
      INSERT INTO v9.messages_blocks (blocker_id,blocked_id)
      SELECT ${identity.userId}::uuid, ${permintaan.pengirim_id}::uuid
      WHERE NOT EXISTS (SELECT 1 FROM v9.messages_blocks AS existing
        WHERE existing.blocker_id = ${identity.userId}::uuid AND existing.blocked_id = ${permintaan.pengirim_id}::uuid)
    `;
    await sql`
      UPDATE v9.messages_participants SET archived_at = COALESCE(archived_at, now())
      WHERE thread_id = ${permintaan.percakapan_id} AND user_id = ${identity.userId}
    `;
    await catatPeristiwaGrup(permintaan.percakapan_id, identity.userId, "Pengguna diblokir oleh penerima pesan.");
  }

  return jsonSukses({ permintaan: await muatPermintaan(identity.userId) });
}
