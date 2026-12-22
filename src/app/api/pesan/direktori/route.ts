/**
 * /api/pesan/direktori — pemilih lawan bicara untuk "Pesan baru" / "Buat grup".
 * Hanya menampilkan nama & foto profil anggota aktif organisasi yang sama
 * (tanpa kontak pribadi — privasi tetap dijunjung).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { jagaApi, jsonSukses } from "@/lib/pesan-api";

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const pola = q ? `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%` : null;

  const sql = getV9Sql();
  const rows = rowsFromResult<{ user_id: string; nama: string; avatar: string | null; diikuti: boolean }>(await sql`
    SELECT
      akun.id::text AS user_id,
      COALESCE(person.full_name, akun.email) AS nama,
      profil.avatar_asset_id::text AS avatar,
      EXISTS (
        SELECT 1 FROM v9.community_user_follows AS follows
        WHERE follows.follower_id = ${identity.userId}
          AND follows.followed_id = akun.id
      ) AS diikuti
    FROM v9.memberships AS m
    INNER JOIN v9.user_accounts AS akun ON akun.person_id = m.person_id AND akun.status = 'active'
    INNER JOIN v9.people AS person ON person.id = m.person_id
    LEFT JOIN v9.person_profiles AS profil ON profil.person_id = person.id
    WHERE m.organization_id = ${identity.organizationId}
      AND m.status = 'active'
      AND akun.id <> ${identity.userId}
      AND COALESCE(person.full_name, akun.email) ILIKE ${pola ?? "%"}
    ORDER BY person.full_name NULLS LAST, akun.email
    LIMIT 50
  `);

  return jsonSukses({
    anggota: rows.map((row) => ({
      userId: row.user_id,
      nama: row.nama,
      avatarUrl: row.avatar ? `/api/files/${row.avatar}?disposition=inline` : null,
      diikuti: Boolean(row.diikuti),
    })),
  });
}
