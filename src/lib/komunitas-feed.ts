import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface FeedItem {
  id: string;
  slug: string;
  judul: string;
  isi: string;
  jenis: string;
  penulis: string;
  penulisId: string;
  penulisAvatarAssetId: string | null;
  kategori: string;
  kategoriSlug: string;
  waktu: string;
  jumlahBalasan: number;
  jumlahSuka: number;
  disukaiSaya: boolean;
  dilihat: number;
  lampiran: LampiranItem[];
}

/** Lampiran kabar: foto & dokumen (layanan berkas organisasi) serta tautan. */
export interface LampiranItem {
  id: string;
  jenis: "foto" | "dokumen" | "tautan";
  assetId: string | null;
  judul: string;
  url: string | null;
  sizeBytes: number | null;
}

export interface KomunitasItem {
  slug: string;
  nama: string;
  deskripsi: string | null;
  ikon: string | null;
  jumlahTopik: number;
  jumlahPengikut: number;
  aktivitasTerakhir: string | null;
  diikuti: boolean;
  urutan: number;
}

export interface StatistikKomunitas {
  totalKomunitas: number;
  totalAnggota: number;
  totalTopik: number;
  diskusiHariIni: number;
}

/**
 * Lampiran kabar untuk sekumpulan topik — satu sumber untuk feed Beranda,
 * tab Postingan profil, dan permukaan lain yang menampilkan kabar.
 */
export async function loadLampiranTopik(topikIds: string[]): Promise<Map<string, LampiranItem[]>> {
  const hasil = new Map<string, LampiranItem[]>();
  if (!topikIds.length) return hasil;
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    topik_id: string;
    id: string;
    jenis: string;
    asset_id: string | null;
    judul: string;
    url: string | null;
    size_bytes: number | null;
  }>(await sql`
    SELECT
      lampiran.topic_id::text AS topik_id, lampiran.id::text, lampiran.kind AS jenis,
      lampiran.asset_id::text, lampiran.title AS judul, lampiran.url,
      asset.size_bytes
    FROM v9.forum_attachments AS lampiran
    LEFT JOIN v9.file_assets AS asset ON asset.id = lampiran.asset_id
    WHERE lampiran.topic_id::text = ANY(string_to_array(${topikIds.join(",")}, ','))
    ORDER BY lampiran.sort_order, lampiran.created_at
  `);
  for (const row of rows) {
    const daftar = hasil.get(row.topik_id) ?? [];
    daftar.push({
      id: row.id,
      jenis: row.jenis as LampiranItem["jenis"],
      assetId: row.asset_id,
      judul: row.judul,
      url: row.url,
      sizeBytes: row.size_bytes === null ? null : Number(row.size_bytes),
    });
    hasil.set(row.topik_id, daftar);
  }
  return hasil;
}

/** Feed Beranda: topik & kabar terbaru lintas komunitas (kategori). */
export async function loadFeedSaya(userId: string | null, limit = 20): Promise<FeedItem[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    id: string;
    slug: string;
    judul: string;
    isi: string;
    jenis: string;
    penulis: string;
    penulis_avatar_asset_id: string | null;
    penulis_id: string;
    kategori: string;
    kategori_slug: string;
    waktu: string;
    jumlah_balasan: number;
    jumlah_suka: number;
    disukai_saya: boolean;
    jumlah_dilihat: number;
  }>(await sql`
    SELECT
      topik.id::text, topik.slug, topik.title AS judul, topik.content AS isi, topik.kind AS jenis,
      COALESCE(person.full_name, account.email) AS penulis,
      profile.avatar_asset_id::text AS penulis_avatar_asset_id,
      topik.author_id::text AS penulis_id,
      kategori.name AS kategori, kategori.slug AS kategori_slug,
      to_char(topik.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      topik.reply_count AS jumlah_balasan, topik.view_count AS jumlah_dilihat,
      (SELECT count(*) FROM v9.forum_likes AS s WHERE s.topic_id = topik.id)::int AS jumlah_suka,
      (SELECT count(*) > 0 FROM v9.forum_likes AS s
        WHERE s.topic_id = topik.id AND s.user_id = ${userId ?? null}::uuid) AS disukai_saya
    FROM v9.forum_topics AS topik
    INNER JOIN v9.forum_categories AS kategori ON kategori.id = topik.category_id
    INNER JOIN v9.user_accounts AS account ON account.id = topik.author_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    WHERE topik.status = 'aktif'
    ORDER BY topik.created_at DESC
    LIMIT ${limit}
  `);
  const lampiran = await loadLampiranTopik(rows.map((row) => row.id));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    judul: row.judul,
    isi: row.isi,
    jenis: row.jenis,
    penulis: row.penulis,
    penulisAvatarAssetId: row.penulis_avatar_asset_id ?? null,
    penulisId: row.penulis_id,
    kategori: row.kategori,
    kategoriSlug: row.kategori_slug,
    waktu: row.waktu,
    jumlahBalasan: Number(row.jumlah_balasan ?? 0),
    jumlahSuka: Number(row.jumlah_suka ?? 0),
    disukaiSaya: Boolean(row.disukai_saya),
    dilihat: Number(row.jumlah_dilihat ?? 0),
    lampiran: lampiran.get(row.id) ?? [],
  }));
}

/** Direktori komunitas (kategori) dengan statistik nyata + status ikuti. */
export async function loadKomunitasDirectory(userId: string | null): Promise<KomunitasItem[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    slug: string;
    nama: string;
    deskripsi: string | null;
    ikon: string | null;
    urutan: number;
    jumlah_topik: number;
    jumlah_pengikut: number;
    aktivitas_terakhir: string | null;
    diikuti: boolean;
  }>(await sql`
    SELECT
      kategori.slug, kategori.name AS nama, kategori.description AS deskripsi, kategori.icon AS ikon, kategori.sort_order AS urutan,
      (SELECT count(*) FROM v9.forum_topics AS t
        WHERE t.category_id = kategori.id AND t.status = 'aktif')::int AS jumlah_topik,
      (SELECT count(*) FROM v9.community_category_follows AS i
        WHERE i.category_id = kategori.id)::int AS jumlah_pengikut,
      (SELECT to_char(max(t.created_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI')
        FROM v9.forum_topics AS t WHERE t.category_id = kategori.id AND t.status = 'aktif') AS aktivitas_terakhir,
      (SELECT count(*) > 0 FROM v9.community_category_follows AS i
        WHERE i.category_id = kategori.id AND i.user_id = ${userId ?? null}::uuid) AS diikuti
    FROM v9.forum_categories AS kategori
    ORDER BY kategori.sort_order, kategori.name
  `);
  return rows.map((row) => ({
    slug: row.slug,
    nama: row.nama,
    deskripsi: row.deskripsi,
    ikon: row.ikon,
    jumlahTopik: Number(row.jumlah_topik ?? 0),
    jumlahPengikut: Number(row.jumlah_pengikut ?? 0),
    aktivitasTerakhir: row.aktivitas_terakhir,
    diikuti: Boolean(row.diikuti),
    urutan: Number(row.urutan ?? 0),
  }));
}

/** Daftar topik diskusi (non-status) untuk halaman Forum dengan filter. */
export async function loadTopikDiskusi(
  userId: string | null,
  opts: { tab?: "semua" | "populer" | "terbaru" | "belum" | "ikuti"; kategori?: string; q?: string } = {},
): Promise<FeedItem[]> {
  const sql = getV9Sql();
  const kategoriSlug = opts.kategori ?? null;
  const q = opts.q ? `%${opts.q.replace(/[%_]/g, " ")}%` : null;
  const rows = rowsFromResult<{
    id: string;
    slug: string;
    judul: string;
    isi: string;
    jenis: string;
    penulis: string;
    penulis_avatar_asset_id: string | null;
    penulis_id: string;
    kategori: string;
    kategori_slug: string;
    waktu: string;
    jumlah_balasan: number;
    jumlah_suka: number;
    disukai_saya: boolean;
    jumlah_dilihat: number;
  }>(await sql`
    SELECT
      topik.id::text, topik.slug, topik.title AS judul, topik.content AS isi, topik.kind AS jenis,
      COALESCE(person.full_name, account.email) AS penulis,
      profile.avatar_asset_id::text AS penulis_avatar_asset_id,
      topik.author_id::text AS penulis_id,
      kategori.name AS kategori, kategori.slug AS kategori_slug,
      to_char(topik.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      topik.reply_count AS jumlah_balasan, topik.view_count AS jumlah_dilihat,
      (SELECT count(*) FROM v9.forum_likes AS s WHERE s.topic_id = topik.id)::int AS jumlah_suka,
      (SELECT count(*) > 0 FROM v9.forum_likes AS s
        WHERE s.topic_id = topik.id AND s.user_id = ${userId ?? null}::uuid) AS disukai_saya
    FROM v9.forum_topics AS topik
    INNER JOIN v9.forum_categories AS kategori ON kategori.id = topik.category_id
    INNER JOIN v9.user_accounts AS account ON account.id = topik.author_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    WHERE topik.status = 'aktif'
      AND topik.kind <> 'status'
      AND (${kategoriSlug}::text IS NULL OR kategori.slug = ${kategoriSlug})
      AND (${q}::text IS NULL OR topik.title ILIKE ${q} OR topik.content ILIKE ${q})
      AND (${opts.tab ?? "semua"} <> 'belum' OR topik.reply_count = 0)
      AND (${opts.tab ?? "semua"} <> 'ikuti' OR EXISTS (
        SELECT 1 FROM v9.community_category_follows AS i
        WHERE i.category_id = kategori.id AND i.user_id = ${userId ?? null}::uuid))
    ORDER BY
      CASE WHEN ${opts.tab ?? "semua"} = 'populer'
        THEN (topik.view_count + topik.reply_count * 3)::bigint
        ELSE extract(epoch FROM topik.created_at)::bigint END DESC
    LIMIT 30
  `);
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    judul: row.judul,
    isi: row.isi,
    jenis: row.jenis,
    penulis: row.penulis,
    penulisAvatarAssetId: row.penulis_avatar_asset_id ?? null,
    penulisId: row.penulis_id,
    kategori: row.kategori,
    kategoriSlug: row.kategori_slug,
    waktu: row.waktu,
    jumlahBalasan: Number(row.jumlah_balasan ?? 0),
    jumlahSuka: Number(row.jumlah_suka ?? 0),
    disukaiSaya: Boolean(row.disukai_saya),
    dilihat: Number(row.jumlah_dilihat ?? 0),
    lampiran: [],
  }));
}

/** Topik populer untuk panel rail (bukan status — diskusi murni). */
export async function loadTopikPopuler(
  userId: string | null,
  limit = 3,
): Promise<{ slug: string; judul: string; kategori: string; dilihat: number; balasan: number }[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ slug: string; judul: string; kategori: string; jumlah_dilihat: number; jumlah_balasan: number }>(await sql`
    SELECT
      topik.slug, topik.title AS judul, kategori.name AS kategori,
      topik.view_count AS jumlah_dilihat, topik.reply_count AS jumlah_balasan
    FROM v9.forum_topics AS topik
    INNER JOIN v9.forum_categories AS kategori ON kategori.id = topik.category_id
    WHERE topik.status = 'aktif' AND topik.kind <> 'status'
    ORDER BY (topik.view_count + topik.reply_count * 3) DESC, topik.created_at DESC
    LIMIT ${limit}
  `);
  void userId;
  return rows.map((row) => ({
    slug: row.slug,
    judul: row.judul,
    kategori: row.kategori,
    dilihat: Number(row.jumlah_dilihat ?? 0),
    balasan: Number(row.jumlah_balasan ?? 0),
  }));
}

/** Topik dari komunitas (kategori) yang diikuti pengguna — tab "Saya Ikuti". */
export async function loadTopikIkuti(userId: string, limit = 24): Promise<FeedItem[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    id: string;
    slug: string;
    judul: string;
    isi: string;
    jenis: string;
    penulis: string;
    penulis_avatar_asset_id: string | null;
    penulis_id: string;
    kategori: string;
    kategori_slug: string;
    waktu: string;
    jumlah_balasan: number;
    jumlah_suka: number;
    disukai_saya: boolean;
    jumlah_dilihat: number;
  }>(await sql`
    SELECT
      topik.id::text, topik.slug, topik.title AS judul, topik.content AS isi, topik.kind AS jenis,
      COALESCE(person.full_name, account.email) AS penulis,
      profile.avatar_asset_id::text AS penulis_avatar_asset_id,
      topik.author_id::text AS penulis_id,
      kategori.name AS kategori, kategori.slug AS kategori_slug,
      to_char(topik.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      topik.reply_count AS jumlah_balasan, topik.view_count AS jumlah_dilihat,
      (SELECT count(*) FROM v9.forum_likes AS s WHERE s.topic_id = topik.id)::int AS jumlah_suka,
      (SELECT count(*) > 0 FROM v9.forum_likes AS s
        WHERE s.topic_id = topik.id AND s.user_id = ${userId}::uuid) AS disukai_saya
    FROM v9.forum_topics AS topik
    INNER JOIN v9.forum_categories AS kategori ON kategori.id = topik.category_id
    INNER JOIN v9.user_accounts AS account ON account.id = topik.author_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    INNER JOIN v9.community_category_follows AS ikuti ON ikuti.category_id = kategori.id AND ikuti.user_id = ${userId}::uuid
    WHERE topik.status = 'aktif' AND topik.kind <> 'status'
    ORDER BY topik.created_at DESC
    LIMIT ${limit}
  `);
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    judul: row.judul,
    isi: row.isi,
    jenis: row.jenis,
    penulis: row.penulis,
    penulisAvatarAssetId: row.penulis_avatar_asset_id ?? null,
    penulisId: row.penulis_id,
    kategori: row.kategori,
    kategoriSlug: row.kategori_slug,
    waktu: row.waktu,
    jumlahBalasan: Number(row.jumlah_balasan ?? 0),
    jumlahSuka: Number(row.jumlah_suka ?? 0),
    disukaiSaya: Boolean(row.disukai_saya),
    dilihat: Number(row.jumlah_dilihat ?? 0),
    lampiran: [],
  }));
}

/** Statistik nyata untuk panel direktori — tanpa angka dekoratif. */
export async function loadStatistikKomunitas(): Promise<StatistikKomunitas> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    komunitas: number;
    anggota: number;
    topik: number;
    hari_ini: number;
  }>(await sql`
    SELECT
      (SELECT count(*) FROM v9.forum_categories)::int AS komunitas,
      (SELECT count(*) FROM v9.community_members)::int AS anggota,
      (SELECT count(*) FROM v9.forum_topics WHERE status = 'aktif')::int AS topik,
      (SELECT count(*) FROM v9.forum_replies
        WHERE status = 'aktif' AND created_at >= date_trunc('day', now()))::int AS hari_ini
  `);
  const row = rows[0];
  return {
    totalKomunitas: Number(row?.komunitas ?? 0),
    totalAnggota: Number(row?.anggota ?? 0),
    totalTopik: Number(row?.topik ?? 0),
    diskusiHariIni: Number(row?.hari_ini ?? 0),
  };
}
