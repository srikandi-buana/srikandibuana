import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/session";
import { cariAtauBuatKomunitas } from "@/lib/pesan-kirim";

/**
 * Data & identitas aplikasi Forum/Komunitas ("Rumah Komunitas" —
 * docs/ARSITEKTUR-KOMUNITAS.md §6).
 *
 * SSO: memakai sesi login portal yang SAMA (cookie sb_v9_session → v9.sessions)
 * — Kontributor tidak punya role_assignments, jadi identitas forum dibaca
 * langsung dari akun, bukan getIdentity(). Pintu masuk tunggal: Kontributor
 * (KMT-) → otomatis Anggota Komunitas (komunitas.anggota_komunitas).
 */

export interface ForumUser {
  userId: string;
  name: string;
  email: string;
  avatarAssetId: string | null;
  isAnggota: boolean;
  peran: string | null;
}

/** Baca pengguna login dari sesi portal yang sama (SSO). */
export async function getCurrentForumUser(): Promise<ForumUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    user_id: string;
    name: string;
    email: string;
    avatar_asset_id: string | null;
    is_anggota: boolean;
    peran: string | null;
  }>(await sql`
    SELECT
      account.id AS user_id,
      COALESCE(person.full_name, account.email) AS name,
      profile.avatar_asset_id::text AS avatar_asset_id,
      account.email,
      EXISTS (SELECT 1 FROM komunitas.anggota_komunitas AS a WHERE a.user_id = account.id) AS is_anggota,
      (SELECT a.peran FROM komunitas.anggota_komunitas AS a WHERE a.user_id = account.id) AS peran
    FROM v9.sessions AS session
    INNER JOIN v9.user_accounts AS account ON account.id = session.user_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    WHERE session.token_hash = ${tokenHash}
      AND session.expires_at > now()
      AND account.status = 'active'
    LIMIT 1
  `);
  const row = rows[0];
  if (!row) return null;
  return {
    userId: row.user_id,
    name: row.name,
    email: row.email,
    avatarAssetId: row.avatar_asset_id ?? null,
    isAnggota: row.is_anggota,
    peran: row.peran,
  };
}

/**
 * Pastikan pengguna tercatat sebagai Anggota Komunitas (idempoten).
 * Dipanggil saat pendaftaran KMT- sukses, saat verifikasi email, dan saat
 * pertama berinteraksi di forum — satu pintu masuk, satu keanggotaan.
 */
export async function ensureAnggotaKomunitas(userByEmailOrId: {
  userId?: string;
  email?: string;
}): Promise<void> {
  const sql = getV9Sql();
  if (userByEmailOrId.userId) {
    await sql`
      INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
      VALUES (${userByEmailOrId.userId}, 'kmt')
      ON CONFLICT (user_id) DO NOTHING
    `;
    const group = await cariAtauBuatKomunitas(userByEmailOrId.userId);
    if (!group.ok) console.warn("[community-forum] community chat group is not ready", group.pesan);
    return;
  }
  if (userByEmailOrId.email) {
    await sql`
      INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
      SELECT account.id, 'kmt' FROM v9.user_accounts AS account
      WHERE lower(account.email) = lower(${userByEmailOrId.email})
        AND account.status = 'active'
      ON CONFLICT (user_id) DO NOTHING
    `;
    const accounts = rowsFromResult<{ user_id: string }>(await sql`
      SELECT id::text AS user_id FROM v9.user_accounts
      WHERE lower(email) = lower(${userByEmailOrId.email}) AND status = 'active'
      LIMIT 1
    `);
    if (accounts[0]) {
      const group = await cariAtauBuatKomunitas(accounts[0].user_id);
      if (!group.ok) console.warn("[community-forum] community chat group is not ready", group.pesan);
    }
  }
}

export interface ForumKategori {
  slug: string;
  nama: string;
  deskripsi: string | null;
  ikon: string;
  jumlahTopik: number;
}

export interface ForumTopikRingkas {
  slug: string;
  judul: string;
  penulis: string;
  kategori: string;
  kategoriSlug: string;
  jenis: string;
  waktu: string;
  balasan: number;
  dilihat: number;
  aktivitasTerakhir: string;
  penulisTerakhir: string | null;
}

/** Label jenis topik (migrasi 0069). */
export const JENIS_TOPIK: Record<string, string> = {
  diskusi: "Diskusi",
  pengetahuan: "Pengetahuan",
  kolaborasi: "Kolaborasi",
};

/** Label status moderasi (migrasi 0069). */
export const STATUS_TOPIK: Record<string, string> = {
  aktif: "Terbit",
  terkunci: "Terkunci",
  menunggu: "Menunggu moderasi",
  ditolak: "Ditolak",
  disembunyikan: "Disembunyikan",
  ditarik: "Ditarik penulis",
  dihapus: "Dihapus",
};

/** Apakah pengguna forum berwenang memoderasi (peran komunitas). */
export function peranBolehModerasi(peran: string | null): boolean {
  return peran === "moderator" || peran === "pengelola";
}

export interface ForumStatistik {
  totalTopik: number;
  totalBalasan: number;
  totalAnggota: number;
  totalKategori: number;
}

export interface ForumLandingData {
  statistik: ForumStatistik;
  kategori: ForumKategori[];
  topik: ForumTopikRingkas[];
}

export type ForumTabKey = "terbaru" | "terpopuler" | "belum";

/** Urutan daftar topik per tab (di memori, dari batas kecil di atas). */
function urutkanTopik<T extends { jumlah_balasan: number; jumlah_dilihat: number }>(
  rows: T[],
  tab: ForumTabKey,
): T[] {
  const salinan = [...rows];
  if (tab === "terpopuler") return salinan.sort((a, b) => b.jumlah_dilihat - a.jumlah_dilihat);
  if (tab === "belum") return salinan.sort((a, b) => a.jumlah_balasan - b.jumlah_balasan);
  return salinan;
}

/** Data landing forum — semuanya data nyata dari skema `komunitas`. */
export async function getForumLandingData(tab: ForumTabKey = "terbaru"): Promise<ForumLandingData> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    slug: string;
    judul: string;
    penulis: string;
    kategori: string;
    kategori_slug: string;
    jenis: string;
    dibuat_pada: string;
    jumlah_balasan: number;
    jumlah_dilihat: number;
    aktivitas_terakhir: string | null;
    penulis_terakhir: string | null;
  }>(await sql`
    SELECT
      topik.slug, topik.judul,
      COALESCE(person.full_name, account.email) AS penulis,
      kategori.nama AS kategori, kategori.slug AS kategori_slug,
      topik.jenis,
      to_char(topik.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS dibuat_pada,
      topik.jumlah_balasan, topik.jumlah_dilihat,
      (SELECT to_char(b.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI')
         FROM komunitas.balasan AS b WHERE b.topik_id = topik.id AND b.status = 'aktif'
         ORDER BY b.dibuat_pada DESC LIMIT 1) AS aktivitas_terakhir,
      (SELECT COALESCE(p2.full_name, a2.email)
         FROM komunitas.balasan AS b
         INNER JOIN v9.user_accounts AS a2 ON a2.id = b.penulis_id
         LEFT JOIN v9.people AS p2 ON p2.id = a2.person_id
         WHERE b.topik_id = topik.id AND b.status = 'aktif'
         ORDER BY b.dibuat_pada DESC LIMIT 1) AS penulis_terakhir
    FROM komunitas.topik AS topik
    INNER JOIN komunitas.kategori AS kategori ON kategori.id = topik.kategori_id
    INNER JOIN v9.user_accounts AS account ON account.id = topik.penulis_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    WHERE topik.status = 'aktif'
    ORDER BY topik.dibuat_pada DESC
    LIMIT 24
  `);

  const kategoriRows = rowsFromResult<{
    slug: string; nama: string; deskripsi: string | null; ikon: string; jumlah_topik: number;
  }>(await sql`
    SELECT k.slug, k.nama, k.deskripsi, k.ikon,
      (SELECT count(*) FROM komunitas.topik AS t WHERE t.kategori_id = k.id AND t.status = 'aktif') AS jumlah_topik
    FROM komunitas.kategori AS k
    ORDER BY k.urutan, k.nama
  `);

  const statistikRows = rowsFromResult<{ topik: number; balasan: number; anggota: number; kategori: number }>(await sql`
    SELECT
      (SELECT count(*) FROM komunitas.topik WHERE status = 'aktif') AS topik,
      (SELECT count(*) FROM komunitas.balasan WHERE status = 'aktif') AS balasan,
      (SELECT count(*) FROM komunitas.anggota_komunitas) AS anggota,
      (SELECT count(*) FROM komunitas.kategori) AS kategori
  `);

  return {
    statistik: {
      totalTopik: Number(statistikRows[0]?.topik ?? 0),
      totalBalasan: Number(statistikRows[0]?.balasan ?? 0),
      totalAnggota: Number(statistikRows[0]?.anggota ?? 0),
      totalKategori: Number(statistikRows[0]?.kategori ?? 0),
    },
    kategori: kategoriRows.map((k) => ({
      slug: k.slug, nama: k.nama, deskripsi: k.deskripsi, ikon: k.ikon,
      jumlahTopik: Number(k.jumlah_topik),
    })),
    topik: urutkanTopik(rows, tab).slice(0, 6).map((t) => ({
      slug: t.slug,
      judul: t.judul,
      penulis: t.penulis,
      kategori: t.kategori,
      kategoriSlug: t.kategori_slug,
      jenis: t.jenis,
      waktu: t.dibuat_pada,
      balasan: Number(t.jumlah_balasan),
      dilihat: Number(t.jumlah_dilihat),
      aktivitasTerakhir: t.aktivitas_terakhir ?? "",
      penulisTerakhir: t.penulis_terakhir,
    })),
  };
}

export interface ForumBalasanDetail {
  id: string;
  penulis: string;
  penulisId: string;
  penulisAvatarAssetId: string | null;
  isi: string;
  waktu: string;
  status: string;
  catatanModerasi: string | null;
  jumlahSuka: number;
  disukaiSaya: boolean;
}

export interface ForumTopikDetail {
  id: string;
  slug: string;
  judul: string;
  isi: string;
  penulis: string;
  penulisId: string;
  penulisAvatarAssetId: string | null;
  kategori: string;
  kategoriSlug: string;
  jenis: string;
  status: string;
  catatanModerasi: string | null;
  waktu: string;
  dilihat: number;
  jumlahSuka: number;
  disukaiSaya: boolean;
  balasan: ForumBalasanDetail[];
}

/**
 * Detail topik + balasan dari skema `komunitas` (migrasi 0067 + 0069).
 * Berlaku untuk semua status (penulis & moderator perlu melihat konten yang
 * ditarik/ditolak); hitungan dilihat hanya naik untuk topik 'aktif'.
 */
export async function getTopikDetail(
  slug: string,
  viewerId?: string | null,
): Promise<ForumTopikDetail | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    id: string;
    slug: string; judul: string; isi: string; penulis: string; penulis_id: string;
    penulis_avatar_asset_id: string | null;
    kategori: string; kategori_slug: string; jenis: string;
    status: string; catatan_moderasi: string | null;
    waktu: string; jumlah_dilihat: number; jumlah_suka: number; disukai_saya: boolean;
  }>(await sql`
    SELECT
      topik.id, topik.slug, topik.judul, topik.isi,
      COALESCE(person.full_name, account.email) AS penulis,
      profile.avatar_asset_id::text AS penulis_avatar_asset_id,
      topik.penulis_id,
      kategori.nama AS kategori, kategori.slug AS kategori_slug,
      topik.jenis, topik.status, topik.catatan_moderasi,
      to_char(topik.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      topik.jumlah_dilihat,
      (SELECT count(*) FROM komunitas.suka AS s WHERE s.topik_id = topik.id) AS jumlah_suka,
      (SELECT count(*) > 0 FROM komunitas.suka AS s
        WHERE s.topik_id = topik.id AND s.pengguna_id = ${viewerId ?? null}::uuid) AS disukai_saya
    FROM komunitas.topik AS topik
    INNER JOIN komunitas.kategori AS kategori ON kategori.id = topik.kategori_id
    INNER JOIN v9.user_accounts AS account ON account.id = topik.penulis_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    WHERE topik.slug = ${slug}
    LIMIT 1
  `);
  const topik = rows[0];
  if (!topik) return null;

  if (topik.status === "aktif") {
    await sql`
      UPDATE komunitas.topik SET jumlah_dilihat = jumlah_dilihat + 1
      WHERE id = ${topik.id}
    `;
  }

  const balasanRows = rowsFromResult<{
    id: string; penulis: string; penulis_id: string; penulis_avatar_asset_id: string | null; isi: string; waktu: string;
    status: string; catatan_moderasi: string | null; jumlah_suka: number; disukai_saya: boolean;
  }>(await sql`
    SELECT
      b.id,
      COALESCE(person.full_name, account.email) AS penulis,
      profile.avatar_asset_id::text AS penulis_avatar_asset_id,
      b.penulis_id,
      b.isi,
      to_char(b.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      b.status, b.catatan_moderasi,
      (SELECT count(*) FROM komunitas.suka AS s WHERE s.balasan_id = b.id) AS jumlah_suka,
      (SELECT count(*) > 0 FROM komunitas.suka AS s
        WHERE s.balasan_id = b.id AND s.pengguna_id = ${viewerId ?? null}::uuid) AS disukai_saya
    FROM komunitas.balasan AS b
    INNER JOIN v9.user_accounts AS account ON account.id = b.penulis_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id
    WHERE b.topik_id = ${topik.id}
    ORDER BY b.dibuat_pada ASC
  `);

  return {
    id: topik.id,
    slug: topik.slug,
    judul: topik.judul,
    isi: topik.isi,
    penulis: topik.penulis,
    penulisId: topik.penulis_id,
    penulisAvatarAssetId: topik.penulis_avatar_asset_id ?? null,
    kategori: topik.kategori,
    kategoriSlug: topik.kategori_slug,
    jenis: topik.jenis,
    status: topik.status,
    catatanModerasi: topik.catatan_moderasi,
    waktu: topik.waktu,
    dilihat: Number(topik.jumlah_dilihat),
    jumlahSuka: Number(topik.jumlah_suka),
    disukaiSaya: Boolean(topik.disukai_saya),
    balasan: balasanRows.map((b) => ({
      id: b.id,
      penulis: b.penulis,
      penulisId: b.penulis_id,
      penulisAvatarAssetId: b.penulis_avatar_asset_id ?? null,
      isi: b.isi,
      waktu: b.waktu,
      status: b.status,
      catatanModerasi: b.catatan_moderasi,
      jumlahSuka: Number(b.jumlah_suka),
      disukaiSaya: Boolean(b.disukai_saya),
    })),
  };
}

// ===== Antrean moderasi forum (migrasi 0069) =====

export interface ForumLaporanRow {
  id: string;
  sasaran: "topik" | "balasan";
  sasaranId: string;
  judulTopik: string;
  slugTopik: string;
  cuplikan: string;
  penulis: string;
  pelapor: string;
  alasan: string;
  detail: string | null;
  status: string;
  waktu: string;
}

/** Data antrean moderasi: seluruh laporan + ringkasan jumlah. */
export async function getForumLaporanData(): Promise<{
  laporan: ForumLaporanRow[];
  terbuka: number;
  total: number;
}> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    id: string; sasaran: string; sasaran_id: string;
    judul_topik: string; slug_topik: string; cuplikan: string;
    penulis: string; pelapor: string;
    alasan: string; detail: string | null; status: string; waktu: string;
  }>(await sql`
    SELECT
      l.id,
      CASE WHEN l.topik_id IS NOT NULL THEN 'topik' ELSE 'balasan' END AS sasaran,
      COALESCE(l.topik_id, l.balasan_id)::text AS sasaran_id,
      t.judul AS judul_topik, t.slug AS slug_topik,
      LEFT(COALESCE(t.isi, b.isi), 180) AS cuplikan,
      COALESCE(pa.full_name, aa.email) AS penulis,
      COALESCE(pl.full_name, al.email) AS pelapor,
      l.alasan, l.detail, l.status,
      to_char(l.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu
    FROM komunitas.laporan AS l
    LEFT JOIN komunitas.topik AS t ON t.id = l.topik_id
    LEFT JOIN komunitas.balasan AS b ON b.id = l.balasan_id
    INNER JOIN v9.user_accounts AS aa ON aa.id = COALESCE(t.penulis_id, b.penulis_id)
    LEFT JOIN v9.people AS pa ON pa.id = aa.person_id
    INNER JOIN v9.user_accounts AS al ON al.id = l.pelapor_id
    LEFT JOIN v9.people AS pl ON pl.id = al.person_id
    ORDER BY (l.status = 'terbuka') DESC, l.dibuat_pada DESC
    LIMIT 60
  `);

  return {
    laporan: rows.map((r) => ({
      id: r.id,
      sasaran: r.sasaran === "topik" ? "topik" : "balasan",
      sasaranId: r.sasaran_id,
      judulTopik: r.judul_topik,
      slugTopik: r.slug_topik,
      cuplikan: r.cuplikan,
      penulis: r.penulis,
      pelapor: r.pelapor,
      alasan: r.alasan,
      detail: r.detail,
      status: r.status,
      waktu: r.waktu,
    })),
    terbuka: rows.filter((r) => r.status === "terbuka").length,
    total: rows.length,
  };
}

/** Slug unik dari judul (untuk topik baru). */
export function buatSlugTopik(judul: string): string {
  const dasar = judul
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60) || "topik";
  return `${dasar}-${Math.random().toString(36).slice(2, 8)}`;
}

// ===== Zona wadah Komunitas (docs/ARSITEKTUR-KOMUNITAS.md §7) =====

export interface KomunitasPengumuman {
  id: string;
  judul: string;
  isi: string;
  waktu: string;
}

export interface KomunitasAgenda {
  id: string;
  judul: string;
  deskripsi: string | null;
  lokasi: string | null;
  mulai: string;
  selesai: string | null;
  mendatang: boolean;
}

export interface WadahStatistik {
  totalAnggota: number;
  totalModerator: number;
  totalPengumuman: number;
  totalAgenda: number;
}

export interface KomunitasWadahData {
  statistik: WadahStatistik;
  pengumuman: KomunitasPengumuman[];
  agenda: KomunitasAgenda[];
  peranSaya: string | null;
  jumlahAnggota: number;
}

/** Data halaman /komunitas (zona wadah): identitas, pengumuman resmi, agenda. */
export async function getKomunitasWadahData(): Promise<KomunitasWadahData> {
  const sql = getV9Sql();
  const user = await getCurrentForumUser();

  const pengumumanRows = rowsFromResult<{ id: string; judul: string; isi: string; waktu: string }>(await sql`
    SELECT id, judul, isi,
      to_char(dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS waktu
    FROM komunitas.pengumuman
    WHERE aktif
    ORDER BY dibuat_pada DESC
    LIMIT 5
  `);

  const agendaRows = rowsFromResult<{
    id: string; judul: string; deskripsi: string | null; lokasi: string | null;
    mulai: string; selesai: string | null; mendatang: boolean;
  }>(await sql`
    SELECT id, judul, deskripsi, lokasi,
      to_char(mulai_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS mulai,
      to_char(selesai_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS selesai,
      (mulai_pada >= now()) AS mendatang
    FROM komunitas.agenda
    WHERE aktif
    ORDER BY (mulai_pada >= now()) DESC, mulai_pada ASC
    LIMIT 6
  `);

  const statistikRows = rowsFromResult<{ anggota: number; moderator: number; pengumuman: number; agenda: number }>(await sql`
    SELECT
      (SELECT count(*) FROM komunitas.anggota_komunitas) AS anggota,
      (SELECT count(*) FROM komunitas.anggota_komunitas WHERE peran = 'moderator') AS moderator,
      (SELECT count(*) FROM komunitas.pengumuman WHERE aktif) AS pengumuman,
      (SELECT count(*) FROM komunitas.agenda WHERE aktif) AS agenda
  `);

  return {
    statistik: {
      totalAnggota: Number(statistikRows[0]?.anggota ?? 0),
      totalModerator: Number(statistikRows[0]?.moderator ?? 0),
      totalPengumuman: Number(statistikRows[0]?.pengumuman ?? 0),
      totalAgenda: Number(statistikRows[0]?.agenda ?? 0),
    },
    pengumuman: pengumumanRows.map((p) => ({ id: p.id, judul: p.judul, isi: p.isi, waktu: p.waktu })),
    agenda: agendaRows.map((a) => ({
      id: a.id, judul: a.judul, deskripsi: a.deskripsi, lokasi: a.lokasi,
      mulai: a.mulai, selesai: a.selesai, mendatang: a.mendatang,
    })),
    peranSaya: user?.peran ?? null,
    jumlahAnggota: Number(statistikRows[0]?.anggota ?? 0),
  };
}

export interface KelolaAnggotaRow {
  userId: string;
  nama: string;
  peran: string;
  bergabung: string;
  sumber: string;
}

/** Daftar anggota untuk panel kelola (hanya moderator/pengelola). */
export async function getAnggotaUntukKelola(): Promise<KelolaAnggotaRow[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    user_id: string; nama: string; peran: string; bergabung: string; sumber: string;
  }>(await sql`
    SELECT a.user_id,
      COALESCE(person.full_name, account.email) AS nama,
      a.peran,
      to_char(a.bergabung_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY') AS bergabung,
      a.sumber
    FROM komunitas.anggota_komunitas AS a
    INNER JOIN v9.user_accounts AS account ON account.id = a.user_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    ORDER BY a.bergabung_pada ASC
  `);
  return rows.map((r) => ({
    userId: r.user_id, nama: r.nama, peran: r.peran, bergabung: r.bergabung, sumber: r.sumber,
  }));
}

export interface KelolaKontenRow {
  id: string;
  judul: string;
  waktu: string;
}

export async function getPengumumanUntukKelola(): Promise<KelolaKontenRow[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<KelolaKontenRow>(await sql`
    SELECT id, judul,
      to_char(dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS waktu
    FROM komunitas.pengumuman WHERE aktif ORDER BY dibuat_pada DESC LIMIT 20
  `);
  return rows;
}

export async function getAgendaUntukKelola(): Promise<KelolaKontenRow[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<KelolaKontenRow>(await sql`
    SELECT id, judul,
      to_char(mulai_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS waktu
    FROM komunitas.agenda WHERE aktif ORDER BY mulai_pada ASC LIMIT 20
  `);
  return rows;
}
