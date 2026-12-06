import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/session";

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
    is_anggota: boolean;
    peran: string | null;
  }>(await sql`
    SELECT
      account.id AS user_id,
      COALESCE(person.full_name, account.email) AS name,
      account.email,
      EXISTS (SELECT 1 FROM komunitas.anggota_komunitas AS a WHERE a.user_id = account.id) AS is_anggota,
      (SELECT a.peran FROM komunitas.anggota_komunitas AS a WHERE a.user_id = account.id) AS peran
    FROM v9.sessions AS session
    INNER JOIN v9.user_accounts AS account ON account.id = session.user_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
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
    return;
  }
  if (userByEmailOrId.email) {
    await sql`
      INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
      SELECT account.id, 'kmt' FROM v9.user_accounts AS account
      WHERE lower(account.email) = lower(${userByEmailOrId.email})
      ON CONFLICT (user_id) DO NOTHING
    `;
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
  waktu: string;
  balasan: number;
  dilihat: number;
  aktivitasTerakhir: string;
  penulisTerakhir: string | null;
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
      waktu: t.dibuat_pada,
      balasan: Number(t.jumlah_balasan),
      dilihat: Number(t.jumlah_dilihat),
      aktivitasTerakhir: t.aktivitas_terakhir ?? "",
      penulisTerakhir: t.penulis_terakhir,
    })),
  };
}

export interface ForumTopikDetail {
  slug: string;
  judul: string;
  isi: string;
  penulis: string;
  kategori: string;
  kategoriSlug: string;
  waktu: string;
  dilihat: number;
  balasan: {
    penulis: string;
    isi: string;
    waktu: string;
  }[];
}

/** Detail topik + balasan; sekaligus menambah hitungan dilihat. */
export async function getTopikDetail(slug: string): Promise<ForumTopikDetail | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    slug: string; judul: string; isi: string; penulis: string;
    kategori: string; kategori_slug: string; waktu: string; jumlah_dilihat: number;
  }>(await sql`
    UPDATE komunitas.topik AS topik
    SET jumlah_dilihat = jumlah_dilihat + 1
    FROM komunitas.kategori AS kategori,
         v9.user_accounts AS account
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE topik.slug = ${slug}
      AND topik.status = 'aktif'
      AND kategori.id = topik.kategori_id
      AND account.id = topik.penulis_id
    RETURNING topik.slug, topik.judul, topik.isi,
      COALESCE(person.full_name, account.email) AS penulis,
      kategori.nama AS kategori, kategori.slug AS kategori_slug,
      to_char(topik.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      topik.jumlah_dilihat
  `);
  const topik = rows[0];
  if (!topik) return null;

  const balasanRows = rowsFromResult<{ penulis: string; isi: string; waktu: string }>(await sql`
    SELECT
      COALESCE(person.full_name, account.email) AS penulis,
      b.isi,
      to_char(b.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu
    FROM komunitas.balasan AS b
    INNER JOIN v9.user_accounts AS account ON account.id = b.penulis_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE b.topik_id = (SELECT id FROM komunitas.topik WHERE slug = ${slug})
      AND b.status = 'aktif'
    ORDER BY b.dibuat_pada ASC
  `);

  return {
    slug: topik.slug,
    judul: topik.judul,
    isi: topik.isi,
    penulis: topik.penulis,
    kategori: topik.kategori,
    kategoriSlug: topik.kategori_slug,
    waktu: topik.waktu,
    dilihat: Number(topik.jumlah_dilihat),
    balasan: balasanRows.map((b) => ({ penulis: b.penulis, isi: b.isi, waktu: b.waktu })),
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
