import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface AktivitasTopik {
  id: string;
  judul: string;
  kategori: string;
  waktu: string;
  jumlahBalasan: number;
  jumlahSuka: number;
  slug: string;
  /** Tambahan (2026-12-09) agar tab Postingan profil dapat memakai kartu feed yang sama. */
  isi: string;
  jenis: string;
  kategoriSlug: string;
  dilihat: number;
  disukaiSaya: boolean;
}

export interface AktivitasBalasan {
  id: string;
  topikJudul: string;
  topikSlug: string;
  cuplikan: string;
  waktu: string;
  jumlahSuka: number;
}

export interface AktivitasSaya {
  topik: AktivitasTopik[];
  balasan: AktivitasBalasan[];
  sukaDiterima: number;
  sukaDiberi: number;
}

/** Ringkasan interaksi pengguna pada komunitas (forum): topik, balasan, apresiasi. */
export async function loadAktivitasSaya(userId: string): Promise<AktivitasSaya> {
  const sql = getV9Sql();
  const result: AktivitasSaya = { topik: [], balasan: [], sukaDiterima: 0, sukaDiberi: 0 };

  const topikRows = rowsFromResult<{
    id: string;
    judul: string;
    kategori: string;
    waktu: string;
    jumlah_balasan: number;
    jumlah_suka: number;
    slug: string;
    isi: string;
    jenis: string;
    kategori_slug: string;
    jumlah_dilihat: number;
    disukai_saya: boolean;
  }>(await sql`
    SELECT
      topik.id::text, topik.title AS judul, kategori.name AS kategori, topik.slug,
      topik.content AS isi, topik.kind AS jenis, kategori.slug AS kategori_slug, topik.view_count AS jumlah_dilihat,
      to_char(topik.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS waktu,
      topik.reply_count AS jumlah_balasan,
      (SELECT count(*) FROM v9.forum_likes AS s WHERE s.topic_id = topik.id)::int AS jumlah_suka,
      (SELECT count(*) > 0 FROM v9.forum_likes AS s
        WHERE s.topic_id = topik.id AND s.user_id = ${userId}::uuid) AS disukai_saya
    FROM v9.forum_topics AS topik
    INNER JOIN v9.forum_categories AS kategori ON kategori.id = topik.category_id
    WHERE topik.author_id = ${userId}::uuid AND topik.status = 'aktif'
    ORDER BY topik.created_at DESC
    LIMIT 10
  `);
  result.topik = topikRows.map((row) => ({
    id: row.id,
    judul: row.judul,
    kategori: row.kategori,
    waktu: row.waktu,
    jumlahBalasan: Number(row.jumlah_balasan ?? 0),
    jumlahSuka: Number(row.jumlah_suka ?? 0),
    slug: row.slug,
    isi: row.isi,
    jenis: row.jenis,
    kategoriSlug: row.kategori_slug,
    dilihat: Number(row.jumlah_dilihat ?? 0),
    disukaiSaya: Boolean(row.disukai_saya),
  }));

  const balasanRows = rowsFromResult<{
    id: string;
    topik_judul: string;
    topik_slug: string;
    isi: string;
    waktu: string;
    jumlah_suka: number;
  }>(await sql`
    SELECT
      balasan.id::text, topik.title AS topik_judul, topik.slug AS topik_slug,
      LEFT(balasan.content, 160) AS isi,
      to_char(balasan.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS waktu,
      (SELECT count(*) FROM v9.forum_likes AS s WHERE s.reply_id = balasan.id)::int AS jumlah_suka
    FROM v9.forum_replies AS balasan
    INNER JOIN v9.forum_topics AS topik ON topik.id = balasan.topic_id
    WHERE balasan.author_id = ${userId}::uuid AND balasan.status = 'aktif'
    ORDER BY balasan.created_at DESC
    LIMIT 10
  `);
  result.balasan = balasanRows.map((row) => ({
    id: row.id,
    topikJudul: row.topik_judul,
    topikSlug: row.topik_slug,
    cuplikan: row.isi,
    waktu: row.waktu,
    jumlahSuka: Number(row.jumlah_suka ?? 0),
  }));

  const diterimaRows = rowsFromResult<{ n: number }>(await sql`
    SELECT count(*)::int AS n FROM v9.forum_likes AS s
    INNER JOIN v9.forum_topics AS t ON t.id = s.topic_id AND t.author_id = ${userId}::uuid
  `);
  const diterimaBalasanRows = rowsFromResult<{ n: number }>(await sql`
    SELECT count(*)::int AS n FROM v9.forum_likes AS s
    INNER JOIN v9.forum_replies AS b ON b.id = s.reply_id AND b.author_id = ${userId}::uuid
  `);
  const diberiRows = rowsFromResult<{ n: number }>(await sql`
    SELECT count(*)::int AS n FROM v9.forum_likes AS s WHERE s.user_id = ${userId}::uuid
  `);
  result.sukaDiterima = Number(diterimaRows[0]?.n ?? 0) + Number(diterimaBalasanRows[0]?.n ?? 0);
  result.sukaDiberi = Number(diberiRows[0]?.n ?? 0);

  return result;
}

/** Keterlibatan pengguna pada komunitas (kartu tab "Komunitas" di profil). */
export async function loadProfilKomunitas(
  userId: string,
): Promise<{ peran: string; status: string } | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ peran: string | null; sumber: string | null }>(await sql`
    SELECT role AS peran, source AS sumber
    FROM v9.community_members
    WHERE user_id = ${userId}::uuid
    LIMIT 1
  `);
  const row = rows[0];
  if (!row) return null;
  return {
    peran: row.peran ?? "Anggota komunitas",
    status: "Aktif",
  };
}

/** Hubungan sosial nyata (v9.community_user_follows) — terpisah dari keanggotaan. */
export interface HubunganSosialItem {
  userId: string;
  personId: string | null;
  nama: string;
  waktu: string;
}

export interface HubunganSosial {
  jumlahPengikut: number;
  jumlahMengikuti: number;
  pengikutBaru: HubunganSosialItem[];
  mengikutiBaru: HubunganSosialItem[];
}

/** Pengikut & mengikuti dari transaksi follow yang sebenarnya — bukan waktu login. */
export async function loadHubunganSosial(userId: string): Promise<HubunganSosial> {
  const sql = getV9Sql();
  const result: HubunganSosial = {
    jumlahPengikut: 0,
    jumlahMengikuti: 0,
    pengikutBaru: [],
    mengikutiBaru: [],
  };
  const counts = rowsFromResult<{ pengikut: number; mengikuti: number }>(await sql`
    SELECT
      (SELECT count(*) FROM v9.community_user_follows WHERE followed_id = ${userId}::uuid)::int AS pengikut,
      (SELECT count(*) FROM v9.community_user_follows WHERE follower_id = ${userId}::uuid)::int AS mengikuti
  `);
  result.jumlahPengikut = Number(counts[0]?.pengikut ?? 0);
  result.jumlahMengikuti = Number(counts[0]?.mengikuti ?? 0);

  const pengikutRows = rowsFromResult<{ user_id: string; person_id: string | null; nama: string; waktu: string }>(await sql`
    SELECT
      account.id::text AS user_id,
      person.id::text AS person_id,
      COALESCE(NULLIF(person.preferred_name, ''), NULLIF(person.full_name, ''), 'Anggota') AS nama,
      to_char(ip.created_at, 'YYYY-MM-DD') AS waktu
    FROM v9.community_user_follows AS ip
    INNER JOIN v9.user_accounts AS account ON account.id = ip.follower_id
    INNER JOIN v9.people AS person ON person.id = account.person_id
    WHERE ip.followed_id = ${userId}::uuid
    ORDER BY ip.created_at DESC
    LIMIT 6
  `);
  result.pengikutBaru = pengikutRows.map((row) => ({
    userId: row.user_id,
    personId: row.person_id,
    nama: row.nama,
    waktu: row.waktu,
  }));

  const mengikutiRows = rowsFromResult<{ user_id: string; person_id: string | null; nama: string; waktu: string }>(await sql`
    SELECT
      account.id::text AS user_id,
      person.id::text AS person_id,
      COALESCE(NULLIF(person.preferred_name, ''), NULLIF(person.full_name, ''), 'Anggota') AS nama,
      to_char(ip.created_at, 'YYYY-MM-DD') AS waktu
    FROM v9.community_user_follows AS ip
    INNER JOIN v9.user_accounts AS account ON account.id = ip.followed_id
    INNER JOIN v9.people AS person ON person.id = account.person_id
    WHERE ip.follower_id = ${userId}::uuid
    ORDER BY ip.created_at DESC
    LIMIT 6
  `);
  result.mengikutiBaru = mengikutiRows.map((row) => ({
    userId: row.user_id,
    personId: row.person_id,
    nama: row.nama,
    waktu: row.waktu,
  }));

  return result;
}
