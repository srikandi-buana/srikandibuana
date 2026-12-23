/**
 * /api/pesan/blokir — daftar & pengelolaan blokir (server-side).
 * POST { userId, aksi: 'blokir' | 'buka' } · GET daftar yang saya blokir.
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const sql = getV9Sql();
  const rows = rowsFromResult<{ user_id: string; nama: string; dibuat_pada: string }>(await sql`
    SELECT b.blocked_id::text AS user_id,
      COALESCE(person.full_name, akun.email) AS nama,
      b.created_at::text AS dibuat_pada
    FROM v9.messages_blocks AS b
    INNER JOIN v9.user_accounts AS akun ON akun.id = b.blocked_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    WHERE b.blocker_id = ${penjaga.identity.userId}
    ORDER BY b.created_at DESC
    LIMIT 100
  `);
  return jsonSukses({ blokir: rows });
}

export async function POST(request: Request) {
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  let body: { userId?: string; aksi?: string };
  try {
    body = await request.json();
  } catch {
    return jsonGagal(400, "Isi permintaan tidak valid.");
  }
  const userId = String(body.userId ?? "");
  if (!userId || userId === identity.userId) return jsonGagal(400, "Pengguna tidak valid.");
  const sql = getV9Sql();

  if (body.aksi === "blokir") {
    await sql`
      INSERT INTO v9.messages_blocks (blocker_id,blocked_id)
      SELECT ${identity.userId}::uuid, ${userId}::uuid
      WHERE NOT EXISTS (SELECT 1 FROM v9.messages_blocks AS existing
        WHERE existing.blocker_id = ${identity.userId}::uuid AND existing.blocked_id = ${userId}::uuid)
    `;
  } else if (body.aksi === "buka") {
    await sql`
      DELETE FROM v9.messages_blocks WHERE blocker_id = ${identity.userId} AND blocked_id = ${userId}
    `;
  } else {
    return jsonGagal(400, "Aksi blokir tidak valid.");
  }
  return jsonSukses({ aksi: body.aksi });
}
