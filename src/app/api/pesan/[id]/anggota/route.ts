/**
 * /api/pesan/[id]/anggota — keanggotaan grup.
 * POST   : tambah anggota (admin).
 * DELETE : keluarkan anggota (admin) — atau diri sendiri (siapa pun boleh keluar).
 * Hak admin grup hanya berlaku DI DALAM chat (bukan akses administratif organisasi).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { apakahPeserta } from "@/lib/pesan";
import { catatPeristiwaGrup } from "@/lib/pesan-kirim";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

async function peranSaya(percakapanId: string, userId: string): Promise<string | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ peran: string }>(await sql`
    SELECT peran FROM pesan.peserta
    WHERE percakapan_id = ${percakapanId} AND user_id = ${userId} AND keluar_pada IS NULL LIMIT 1
  `);
  return rows[0]?.peran ?? null;
}

async function namaPengguna(userId: string): Promise<string> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ nama: string }>(await sql`
    SELECT COALESCE(person.full_name, akun.email) AS nama
    FROM v9.user_accounts AS akun
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    WHERE akun.id = ${userId} LIMIT 1
  `);
  return rows[0]?.nama ?? "Anggota";
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();
  const perca = rowsFromResult<{ jenis: string }>(await sql`
    SELECT jenis FROM pesan.percakapan WHERE id = ${id} LIMIT 1
  `);
  if (perca[0]?.jenis !== "grup") return jsonGagal(400, "Hanya percakapan grup yang memiliki daftar anggota.");
  if ((await peranSaya(id, identity.userId)) !== "admin") {
    return jsonGagal(403, "Hanya admin grup yang dapat menambah anggota.");
  }

  let body: { userId?: string };
  try {
    body = await request.json();
  } catch {
    return jsonGagal(400, "Isi permintaan tidak valid.");
  }
  const userId = String(body.userId ?? "");
  if (!userId) return jsonGagal(400, "Anggota tidak valid.");

  const akun = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM v9.user_accounts WHERE id = ${userId} AND status = 'active' LIMIT 1
  `);
  if (!akun[0]) return jsonGagal(404, "Pengguna tidak ditemukan.");

  // Upsert rejoin (dulu ON CONFLICT DO UPDATE): baris ada → segarkan
  // bergabung_pada & aktifkan kembali; belum ada → INSERT.
  await sql`
    WITH updated AS (
      UPDATE pesan.peserta SET keluar_pada = NULL, bergabung_pada = now()
      WHERE percakapan_id = ${id}::uuid AND user_id = ${userId}::uuid
      RETURNING 1
    )
    INSERT INTO pesan.peserta (percakapan_id, user_id, peran, keluar_pada)
    SELECT ${id}::uuid, ${userId}::uuid, 'anggota', NULL
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
      WHERE existing.percakapan_id = ${id}::uuid AND existing.user_id = ${userId}::uuid)
  `;
  await catatPeristiwaGrup(id, identity.userId, `${await namaPengguna(userId)} ditambahkan ke grup.`);
  return jsonSukses({ ditambahkan: userId });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) return jsonGagal(404, "Percakapan tidak ditemukan.");

  let body: { userId?: string };
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const target = String(body.userId ?? identity.userId);
  const keluarSendiri = target === identity.userId;

  if (!keluarSendiri) {
    const perca = rowsFromResult<{ jenis: string }>(await sql`
      SELECT jenis FROM pesan.percakapan WHERE id = ${id} LIMIT 1
    `);
    if (perca[0]?.jenis !== "grup" || (await peranSaya(id, identity.userId)) !== "admin") {
      return jsonGagal(403, "Hanya admin grup yang dapat mengeluarkan anggota.");
    }
    const targetAdmin = rowsFromResult<{ peran: string }>(await sql`
      SELECT peran FROM pesan.peserta WHERE percakapan_id = ${id} AND user_id = ${target} LIMIT 1
    `);
    if (targetAdmin[0]?.peran === "admin") {
      return jsonGagal(403, "Admin tidak dapat mengeluarkan admin lain.");
    }
  }

  await sql`
    UPDATE pesan.peserta SET keluar_pada = now()
    WHERE percakapan_id = ${id} AND user_id = ${target} AND keluar_pada IS NULL
  `;
  await catatPeristiwaGrup(
    id,
    identity.userId,
    keluarSendiri ? `${await namaPengguna(identity.userId)} keluar dari grup.` : `${await namaPengguna(target)} dikeluarkan dari grup.`,
  );

  // Jaga grup tidak kehilangan admin aktif.
  const adminTersisa = rowsFromResult<{ jumlah: number }>(await sql`
    SELECT count(*)::int AS jumlah FROM pesan.peserta
    WHERE percakapan_id = ${id} AND peran = 'admin' AND keluar_pada IS NULL
  `);
  if (Number(adminTersisa[0]?.jumlah ?? 0) === 0) {
    await sql`
      UPDATE pesan.peserta SET peran = 'admin'
      WHERE id = (
        SELECT id FROM pesan.peserta
        WHERE percakapan_id = ${id} AND keluar_pada IS NULL
        ORDER BY bergabung_pada ASC LIMIT 1
      )
    `;
  }
  return jsonSukses({ dikeluarkan: target });
}
