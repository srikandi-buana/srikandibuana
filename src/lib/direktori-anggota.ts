/**
 * Daftar Anggota — direktori terpusat pengguna Srikandi Buana (2026-12-09).
 *
 * Prinsip arsitektur (keputusan pengguna):
 * - SATU identitas akun untuk semua — "Anggota resmi" (keanggotaan terverifikasi
 *   `v9.memberships`) dan "Peserta komunitas" (akun terdaftar tanpa keanggotaan
 *   resmi) dibedakan lewat STATUS dan relasi, bukan akun terpisah.
 * - Follow (mengikuti pengguna) terpisah dari "Bergabung" (keanggotaan) dan dari
 *   ikut komunitas (`komunitas.ikuti`).
 * - Data pribadi (telepon, email) TIDAK pernah tampil di direktori.
 * - Angka statistik = data riil, tanpa angka dekoratif.
 */

export interface DirektoriItem {
  userId: string;
  personId: string | null;
  nama: string;
  /** Id aset foto profil (sumber tunggal person_profiles.avatar_asset_id). */
  avatarAssetId: string | null;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  /** Status keanggotaan resmi organisasi. */
  status: "resmi" | "peserta";
  /** Label peran pengurus (Ketua, Sekretaris, …) bila berjabatan. */
  peranPengurus: string | null;
  minat: string[];
  keterampilan: string[];
  bergabungPada: string;
  /** Waktu aktivitas sosial publik terakhir (kabar/topik/balasan/apresiasi) —
   *  BUKAN waktu login; ditampilkan kasar demi privasi kehadiran. */
  aktivitasSosialPada: string | null;
  diikutiSaya: boolean;
  favoritSaya: boolean;
  jumlahPengikut: number;
  jumlahMengikuti: number;
  komunitasDiikuti: string[];
}

export interface StatistikDirektori {
  totalPengguna: number;
  anggotaResmi: number;
  pesertaKomunitas: number;
  aktif30Hari: number;
}

export interface FilterDirektori {
  q?: string;
  /** Tab: semua | resmi | peserta | pengurus | mengikuti | pengikut | favorit */
  tab?: string;
  /** Wilayah = provinsi (satu tingkat) — bukan per-desa (keputusan pengguna 2026-12-30). */
  wilayah?: string;
  /** Multi-pilih: saring bila memiliki SALAH SATU minat terpilih. */
  minat?: string[];
  /** Multi-pilih: saring bila memiliki SALAH SATU keterampilan terpilih. */
  keterampilan?: string[];
  /** relevansi (baku) | nama | terbaru | aktivitas (aktivitas sosial, bukan login). */
  urutan?: string;
}

export interface OpsiWilayah {
  provinsi: string[];
  /** Pasangan kunci–label: kunci untuk pencocokan saringan, label untuk tampilan. */
  minat: Array<{ key: string; label: string }>;
  keterampilan: string[];
}

const PERAN_PENGURUS: Record<string, string> = {
  super_admin: "Pendiri",
  organization_admin: "Administrator Organisasi",
  chair: "Ketua",
  secretary: "Sekretaris",
  treasurer: "Bendahara",
  field_coordinator: "Koordinator Bidang",
  field_staff: "Staf Bidang",
};

const TAB_RESMI = ["super_admin", "organization_admin", "chair", "secretary", "treasurer", "field_coordinator", "field_staff"];

interface DirektoriRow {
  user_id: string;
  person_id: string | null;
  nama: string;
  avatar_asset_id: string | null;
  desa: string | null;
  kecamatan: string | null;
  kabupaten: string | null;
  provinsi: string | null;
  status: string;
  peran_pengurus: string | null;
  minat: string | null;
  keterampilan: string | null;
  bergabung_pada: string;
  aktivitas_sosial_pada: string | null;
  diikuti_saya: boolean;
  favorit_saya: boolean;
  jumlah_pengikut: number;
  jumlah_mengikuti: number;
  komunitas_diikuti: string | null;
}

/** Statistik riil untuk hero direktori — tanpa angka dekoratif. */
export async function loadStatistikDirektori(): Promise<StatistikDirektori> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    total_pengguna: number;
    anggota_resmi: number;
    peserta_komunitas: number;
    aktif: number;
  }>(await sql`
    SELECT
      (SELECT count(*) FROM v9.user_accounts WHERE status = 'active')::int AS total_pengguna,
      (SELECT count(*) FROM v9.memberships WHERE status = 'active')::int AS anggota_resmi,
      (SELECT count(*) FROM v9.user_accounts AS acc
        WHERE acc.status = 'active'
          AND NOT EXISTS (SELECT 1 FROM v9.memberships m WHERE m.person_id = acc.person_id AND m.status = 'active'))::int AS peserta_komunitas,
      (SELECT count(*) FROM v9.user_accounts
        WHERE status = 'active' AND last_login_at >= now() - interval '30 days')::int AS aktif
  `);
  const row = rows[0];
  return {
    totalPengguna: Number(row?.total_pengguna ?? 0),
    anggotaResmi: Number(row?.anggota_resmi ?? 0),
    pesertaKomunitas: Number(row?.peserta_komunitas ?? 0),
    aktif30Hari: Number(row?.aktif ?? 0),
  };
}

/** Daftar pengguna untuk direktori — dengan saringan, urutan, dan status ikuti. */
export async function loadDirektoriAnggota(
  viewerId: string,
  filter: FilterDirektori = {},
): Promise<DirektoriItem[]> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();

  const q = (filter.q ?? "").trim().slice(0, 80);
  const tab = filter.tab ?? "semua";
  const pola = q ? `%${q}%` : "";
  const polaAwal = q ? `${q}%` : "";
  const wilayah = (filter.wilayah ?? "").trim().slice(0, 80);
  const norm = (values: string[] | undefined): string =>
    (values ?? []).map((v) => v.trim().slice(0, 60)).filter(Boolean).slice(0, 10).join(",");
  const minatKey = norm(filter.minat);
  const keterampilanKey = norm(filter.keterampilan);

  const rows = rowsFromResult<DirektoriRow>(await sql`
    SELECT
      account.id::text AS user_id,
      person.id::text AS person_id,
      COALESCE(NULLIF(person.preferred_name, ''), NULLIF(person.full_name, ''), 'Anggota') AS nama,
      profile.avatar_asset_id::text AS avatar_asset_id,
      person.village AS desa,
      person.district AS kecamatan,
      person.regency AS kabupaten,
      person.province AS provinsi,
      CASE WHEN EXISTS (
        SELECT 1 FROM v9.memberships m WHERE m.person_id = person.id AND m.status = 'active'
      ) THEN 'resmi' ELSE 'peserta' END AS status,
      (
        SELECT ra.role_key FROM v9.role_assignments ra
        WHERE ra.user_id = account.id AND ra.is_active = true AND ra.role_key = ANY(string_to_array(${TAB_RESMI.join(",")}, ','))
        ORDER BY ra.created_at ASC LIMIT 1
      ) AS peran_pengurus,
      CASE WHEN COALESCE(profile.tampilkan_minat, true) THEN (
        SELECT string_agg(COALESCE(NULLIF(pi.interest_label, ''), pi.interest_key), ',')
        FROM v9.person_interests pi WHERE pi.person_id = person.id
      ) END AS minat,
      CASE WHEN COALESCE(profile.tampilkan_keterampilan, true) THEN (
        SELECT string_agg(ps.skill_label, ',') FROM v9.person_skills ps WHERE ps.person_id = person.id
      ) END AS keterampilan,
      to_char(account.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') AS bergabung_pada,
      CASE WHEN COALESCE(profile.tampilkan_aktivitas, true) THEN to_char(GREATEST(
        (SELECT MAX(t.created_at) FROM v9.forum_topics t WHERE t.author_id = account.id),
        (SELECT MAX(b.created_at) FROM v9.forum_replies b WHERE b.author_id = account.id),
        (SELECT MAX(su.created_at) FROM v9.forum_likes su WHERE su.user_id = account.id)
      ), 'YYYY-MM-DD"T"HH24:MI:SS') END AS aktivitas_sosial_pada,
      EXISTS (
        SELECT 1 FROM v9.community_user_follows ip
        WHERE ip.follower_id = ${viewerId}::uuid AND ip.followed_id = account.id
      ) AS diikuti_saya,
      EXISTS (
        SELECT 1 FROM v9.community_profile_favorites fp
        WHERE fp.owner_id = ${viewerId}::uuid AND fp.target_id = account.id
      ) AS favorit_saya,
      (
        SELECT string_agg(k.name, ',') FROM v9.community_category_follows i
        INNER JOIN v9.forum_categories k ON k.id = i.category_id
        WHERE i.user_id = account.id
      ) AS komunitas_diikuti,
      (SELECT count(*) FROM v9.community_user_follows ip2 WHERE ip2.followed_id = account.id)::int AS jumlah_pengikut,
      (SELECT count(*) FROM v9.community_user_follows ip3 WHERE ip3.follower_id = account.id)::int AS jumlah_mengikuti
    FROM v9.user_accounts AS account
    INNER JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    WHERE account.status = 'active'
      AND (${pola} = '' OR person.full_name ILIKE ${pola} OR person.preferred_name ILIKE ${pola})
      AND (${wilayah} = '' OR person.province = ${wilayah})
      AND (${minatKey} = '' OR (
        NOT EXISTS (SELECT 1 FROM v9.person_profiles pp WHERE pp.person_id = person.id AND pp.tampilkan_minat = false)
        AND EXISTS (
          SELECT 1 FROM v9.person_interests pi
          WHERE pi.person_id = person.id AND pi.interest_key = ANY(string_to_array(${minatKey}, ','))
        )
      ))
      AND (${keterampilanKey} = '' OR (
        NOT EXISTS (SELECT 1 FROM v9.person_profiles pp WHERE pp.person_id = person.id AND pp.tampilkan_keterampilan = false)
        AND EXISTS (
          SELECT 1 FROM v9.person_skills ps
          WHERE ps.person_id = person.id AND ps.skill_label = ANY(string_to_array(${keterampilanKey}, ','))
        )
      ))
      AND (
        CASE ${tab}
          WHEN 'resmi' THEN EXISTS (SELECT 1 FROM v9.memberships m WHERE m.person_id = person.id AND m.status = 'active')
          WHEN 'peserta' THEN NOT EXISTS (SELECT 1 FROM v9.memberships m WHERE m.person_id = person.id AND m.status = 'active')
          WHEN 'pengurus' THEN EXISTS (
            SELECT 1 FROM v9.role_assignments ra
            WHERE ra.user_id = account.id AND ra.is_active = true AND ra.role_key = ANY(string_to_array(${TAB_RESMI.join(",")}, ','))
          )
          WHEN 'mengikuti' THEN EXISTS (
            SELECT 1 FROM v9.community_user_follows ip WHERE ip.follower_id = ${viewerId}::uuid AND ip.followed_id = account.id
          )
          WHEN 'pengikut' THEN EXISTS (
            SELECT 1 FROM v9.community_user_follows ip WHERE ip.followed_id = ${viewerId}::uuid AND ip.follower_id = account.id
          )
          WHEN 'favorit' THEN EXISTS (
            SELECT 1 FROM v9.community_profile_favorites fp WHERE fp.owner_id = ${viewerId}::uuid AND fp.target_id = account.id
          )
          ELSE true
        END
      )
      AND (${tab} <> 'semua' OR account.id <> ${viewerId}::uuid)
    ORDER BY
      CASE WHEN ${filter.urutan ?? "relevansi"} = 'relevansi' AND ${polaAwal} <> '' THEN
        CASE WHEN person.full_name ILIKE ${polaAwal} OR person.preferred_name ILIKE ${polaAwal} THEN 0 ELSE 1 END
      ELSE 0 END ASC,
      CASE WHEN ${filter.urutan ?? "relevansi"} = 'terbaru' THEN account.created_at END DESC,
      CASE WHEN ${filter.urutan ?? "relevansi"} = 'aktivitas' AND COALESCE(profile.tampilkan_aktivitas, true) THEN GREATEST(
        (SELECT MAX(t.created_at) FROM v9.forum_topics t WHERE t.author_id = account.id),
        (SELECT MAX(b.created_at) FROM v9.forum_replies b WHERE b.author_id = account.id),
        (SELECT MAX(su.created_at) FROM v9.forum_likes su WHERE su.user_id = account.id)
      ) END DESC NULLS LAST,
      person.full_name ASC
    LIMIT 60
  `);

  return rows.map((row) => ({
    userId: row.user_id,
    personId: row.person_id,
    nama: row.nama,
    avatarAssetId: row.avatar_asset_id ?? null,
    desa: row.desa ?? "",
    kecamatan: row.kecamatan ?? "",
    kabupaten: row.kabupaten ?? "",
    provinsi: row.provinsi ?? "",
    status: row.status === "resmi" ? "resmi" : "peserta",
    peranPengurus: row.peran_pengurus ? (PERAN_PENGURUS[row.peran_pengurus] ?? row.peran_pengurus) : null,
    minat: row.minat ? row.minat.split(",").filter(Boolean) : [],
    keterampilan: row.keterampilan ? row.keterampilan.split(",").filter(Boolean) : [],
    bergabungPada: row.bergabung_pada,
    aktivitasSosialPada: row.aktivitas_sosial_pada,
    diikutiSaya: Boolean(row.diikuti_saya),
    favoritSaya: Boolean(row.favorit_saya),
    jumlahPengikut: Number(row.jumlah_pengikut ?? 0),
    jumlahMengikuti: Number(row.jumlah_mengikuti ?? 0),
    komunitasDiikuti: row.komunitas_diikuti ? row.komunitas_diikuti.split(",").filter(Boolean) : [],
  }));
}

/** Opsi penyaring wilayah & minat dari data nyata (untuk kotak pilihan). */
export async function loadOpsiWilayah(): Promise<OpsiWilayah> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();
  const rows = rowsFromResult<{ provinsi: string | null }>(await sql`
    SELECT DISTINCT province AS provinsi
    FROM v9.people
    WHERE province IS NOT NULL
    LIMIT 200
  `);
  const minatRows = rowsFromResult<{ interest_key: string; interest_label: string }>(await sql`
    SELECT DISTINCT ON (interest_key) interest_key,
      COALESCE(NULLIF(interest_label, ''), interest_key) AS interest_label
    FROM v9.person_interests ORDER BY interest_key LIMIT 60
  `);
  const keterampilanRows = rowsFromResult<{ skill_label: string }>(await sql`
    SELECT DISTINCT skill_label FROM v9.person_skills ORDER BY skill_label LIMIT 60
  `);
  const unik = (values: (string | null)[]): string[] =>
    [...new Set(values.filter((v): v is string => Boolean(v && v.trim())))].sort((a, b) => a.localeCompare(b));
  return {
    provinsi: unik(rows.map((r) => r.provinsi)),
    minat: minatRows.map((r) => ({ key: r.interest_key, label: r.interest_label })),
    keterampilan: keterampilanRows.map((r) => r.skill_label),
  };
}

/** Komunitas (kategori minat) yang diikuti seorang pengguna — untuk profil publik. */
export async function loadKomunitasDiikuti(userId: string): Promise<string[]> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();
  const rows = rowsFromResult<{ nama: string }>(await sql`
    SELECT k.name AS nama FROM v9.community_category_follows i
    INNER JOIN v9.forum_categories k ON k.id = i.category_id
    WHERE i.user_id = ${userId}::uuid
    ORDER BY k.name ASC
    LIMIT 30
  `);
  return rows.map((row) => row.nama);
}

/** Cek apakah pemilik sudah memfavoritkan profil target (untuk halaman profil). */
export async function cekFavoritProfil(pemilikId: string, targetUserId: string): Promise<boolean> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();
  const rows = rowsFromResult<{ pemilik_id: string }>(await sql`
    SELECT owner_id AS pemilik_id FROM v9.community_profile_favorites
    WHERE owner_id = ${pemilikId}::uuid AND target_id = ${targetUserId}::uuid
    LIMIT 1
  `);
  return Boolean(rows[0]);
}

export interface HubunganSosialSaya {
  mengikuti: Array<{ id: string; label: string }>;
  favorit: Array<{ id: string; label: string }>;
  kategori: Array<{ id: string; label: string }>;
}

/** Hubungan sosial pribadi (ikuti pengguna/komunitas, favorit) untuk kelola massal. */
export async function muatHubunganSosialSaya(userId: string): Promise<HubunganSosialSaya> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();
  const [mengikuti, favorit, kategori] = await Promise.all([
    sql`
      SELECT relasi.followed_id::text AS id,
        COALESCE(people.preferred_name, people.full_name, '') AS label
      FROM v9.community_user_follows AS relasi
      LEFT JOIN v9.user_accounts AS akun ON akun.id = relasi.followed_id
      LEFT JOIN v9.people AS people ON people.id = akun.person_id
      WHERE relasi.follower_id = ${userId}::uuid
      ORDER BY label ASC
      LIMIT 200
    `,
    sql`
      SELECT relasi.target_id::text AS id,
        COALESCE(people.preferred_name, people.full_name, '') AS label
      FROM v9.community_profile_favorites AS relasi
      LEFT JOIN v9.user_accounts AS akun ON akun.id = relasi.target_id
      LEFT JOIN v9.people AS people ON people.id = akun.person_id
      WHERE relasi.owner_id = ${userId}::uuid
      ORDER BY label ASC
      LIMIT 200
    `,
    sql`
      SELECT relasi.category_id::text AS id, kategori.name AS label
      FROM v9.community_category_follows AS relasi
      INNER JOIN v9.forum_categories AS kategori ON kategori.id = relasi.category_id
      WHERE relasi.user_id = ${userId}::uuid
      ORDER BY label ASC
      LIMIT 200
    `,
  ]);
  return {
    mengikuti: rowsFromResult<{ id: string; label: string }>(mengikuti).map((r) => ({ id: r.id, label: r.label || "(tanpa nama)" })),
    favorit: rowsFromResult<{ id: string; label: string }>(favorit).map((r) => ({ id: r.id, label: r.label || "(tanpa nama)" })),
    kategori: rowsFromResult<{ id: string; label: string }>(kategori).map((r) => ({ id: r.id, label: r.label || "(tanpa nama)" })),
  };
}
