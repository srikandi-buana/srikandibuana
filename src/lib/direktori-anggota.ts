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
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  /** Status keanggotaan resmi organisasi. */
  status: "resmi" | "peserta";
  /** Label peran pengurus (Ketua, Sekretaris, …) bila berjabatan. */
  peranPengurus: string | null;
  minat: string[];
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
  /** Tab: semua | resmi | peserta | pengurus | mengikuti | pengikut */
  tab?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  desa?: string;
  minat?: string;
  urutan?: string;
}

export interface OpsiWilayah {
  provinsi: string[];
  kabupaten: string[];
  kecamatan: string[];
  desa: string[];
  minat: string[];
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
  desa: string | null;
  kecamatan: string | null;
  kabupaten: string | null;
  provinsi: string | null;
  status: string;
  peran_pengurus: string | null;
  minat: string | null;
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

  const rows = rowsFromResult<DirektoriRow>(await sql`
    SELECT
      account.id::text AS user_id,
      person.id::text AS person_id,
      COALESCE(NULLIF(person.preferred_name, ''), NULLIF(person.full_name, ''), 'Anggota') AS nama,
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
      (
        SELECT string_agg(pi.interest_key, ',') FROM v9.person_interests pi WHERE pi.person_id = person.id
      ) AS minat,
      to_char(account.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') AS bergabung_pada,
      to_char(GREATEST(
        (SELECT MAX(t.dibuat_pada) FROM komunitas.topik t WHERE t.penulis_id = account.id),
        (SELECT MAX(b.dibuat_pada) FROM komunitas.balasan b WHERE b.penulis_id = account.id),
        (SELECT MAX(su.dibuat_pada) FROM komunitas.suka su WHERE su.pengguna_id = account.id)
      ), 'YYYY-MM-DD"T"HH24:MI:SS') AS aktivitas_sosial_pada,
      EXISTS (
        SELECT 1 FROM komunitas.ikuti_pengguna ip
        WHERE ip.pengikut_id = ${viewerId}::uuid AND ip.diikuti_id = account.id
      ) AS diikuti_saya,
      EXISTS (
        SELECT 1 FROM komunitas.favorit_profil fp
        WHERE fp.pemilik_id = ${viewerId}::uuid AND fp.target_id = account.id
      ) AS favorit_saya,
      (
        SELECT string_agg(k.nama, ',') FROM komunitas.ikuti_kategori i
        INNER JOIN komunitas.kategori k ON k.id = i.kategori_id
        WHERE i.user_id = account.id
      ) AS komunitas_diikuti,
      (SELECT count(*) FROM komunitas.ikuti_pengguna ip2 WHERE ip2.diikuti_id = account.id)::int AS jumlah_pengikut,
      (SELECT count(*) FROM komunitas.ikuti_pengguna ip3 WHERE ip3.pengikut_id = account.id)::int AS jumlah_mengikuti
    FROM v9.user_accounts AS account
    INNER JOIN v9.people AS person ON person.id = account.person_id
    WHERE account.status = 'active'
      AND (${pola} = '' OR person.full_name ILIKE ${pola} OR person.preferred_name ILIKE ${pola})
      AND (${filter.provinsi ?? ""} = '' OR person.province = ${filter.provinsi ?? ""})
      AND (${filter.kabupaten ?? ""} = '' OR person.regency = ${filter.kabupaten ?? ""})
      AND (${filter.kecamatan ?? ""} = '' OR person.district = ${filter.kecamatan ?? ""})
      AND (${filter.desa ?? ""} = '' OR person.village = ${filter.desa ?? ""})
      AND (${filter.minat ?? ""} = '' OR EXISTS (
        SELECT 1 FROM v9.person_interests pi WHERE pi.person_id = person.id AND pi.interest_key = ${filter.minat ?? ""}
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
            SELECT 1 FROM komunitas.ikuti_pengguna ip WHERE ip.pengikut_id = ${viewerId}::uuid AND ip.diikuti_id = account.id
          )
          WHEN 'pengikut' THEN EXISTS (
            SELECT 1 FROM komunitas.ikuti_pengguna ip WHERE ip.diikuti_id = ${viewerId}::uuid AND ip.pengikut_id = account.id
          )
          WHEN 'favorit' THEN EXISTS (
            SELECT 1 FROM komunitas.favorit_profil fp WHERE fp.pemilik_id = ${viewerId}::uuid AND fp.target_id = account.id
          )
          ELSE true
        END
      )
      AND (${tab} <> 'semua' OR account.id <> ${viewerId}::uuid)
    ORDER BY
      CASE ${filter.urutan ?? "nama"}
        WHEN 'terbaru' THEN 0
        WHEN 'aktivitas' THEN 0
        ELSE 0
      END,
      CASE WHEN ${filter.urutan ?? "nama"} = 'terbaru' THEN account.created_at END DESC,
      CASE WHEN ${filter.urutan ?? "nama"} = 'aktivitas' THEN account.last_login_at END DESC NULLS LAST,
      person.full_name ASC
    LIMIT 60
  `);

  return rows.map((row) => ({
    userId: row.user_id,
    personId: row.person_id,
    nama: row.nama,
    desa: row.desa ?? "",
    kecamatan: row.kecamatan ?? "",
    kabupaten: row.kabupaten ?? "",
    provinsi: row.provinsi ?? "",
    status: row.status === "resmi" ? "resmi" : "peserta",
    peranPengurus: row.peran_pengurus ? (PERAN_PENGURUS[row.peran_pengurus] ?? row.peran_pengurus) : null,
    minat: row.minat ? row.minat.split(",").filter(Boolean) : [],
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
  const rows = rowsFromResult<{
    provinsi: string | null;
    kabupaten: string | null;
    kecamatan: string | null;
    desa: string | null;
  }>(await sql`
    SELECT DISTINCT province AS provinsi, regency AS kabupaten, district AS kecamatan, village AS desa
    FROM v9.people
    WHERE province IS NOT NULL OR regency IS NOT NULL OR district IS NOT NULL OR village IS NOT NULL
    LIMIT 2000
  `);
  const minatRows = rowsFromResult<{ interest_key: string }>(await sql`
    SELECT DISTINCT interest_key FROM v9.person_interests ORDER BY interest_key LIMIT 60
  `);
  const unik = (values: (string | null)[]): string[] =>
    [...new Set(values.filter((v): v is string => Boolean(v && v.trim())))].sort((a, b) => a.localeCompare(b));
  return {
    provinsi: unik(rows.map((r) => r.provinsi)),
    kabupaten: unik(rows.map((r) => r.kabupaten)),
    kecamatan: unik(rows.map((r) => r.kecamatan)),
    desa: unik(rows.map((r) => r.desa)),
    minat: minatRows.map((r) => r.interest_key),
  };
}

/** Komunitas (kategori minat) yang diikuti seorang pengguna — untuk profil publik. */
export async function loadKomunitasDiikuti(userId: string): Promise<string[]> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();
  const rows = rowsFromResult<{ nama: string }>(await sql`
    SELECT k.nama FROM komunitas.ikuti_kategori i
    INNER JOIN komunitas.kategori k ON k.id = i.kategori_id
    WHERE i.user_id = ${userId}::uuid
    ORDER BY k.nama ASC
    LIMIT 30
  `);
  return rows.map((row) => row.nama);
}

/** Cek apakah pemilik sudah memfavoritkan profil target (untuk halaman profil). */
export async function cekFavoritProfil(pemilikId: string, targetUserId: string): Promise<boolean> {
  const { getV9Sql, rowsFromResult } = await import("@/lib/db");
  const sql = getV9Sql();
  const rows = rowsFromResult<{ pemilik_id: string }>(await sql`
    SELECT pemilik_id FROM komunitas.favorit_profil
    WHERE pemilik_id = ${pemilikId}::uuid AND target_id = ${targetUserId}::uuid
    LIMIT 1
  `);
  return Boolean(rows[0]);
}
