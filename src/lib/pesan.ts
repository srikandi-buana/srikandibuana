/**
 * Modul PESAN / CHAT V9.2 — satu pintu data untuk percakapan pribadi & grup.
 * Rancangan: docs/CHAT-PRIBADI-V9.2-2026-12-10.md (migrasi 0079, skema `pesan`).
 *
 * Prinsip keamanan (ditegakkan di SETIAP fungsi yang menyentuh isi pesan):
 *   - Hanya peserta aktif (keluar_pada IS NULL) yang boleh membaca/mengirim.
 *   - Identitas pengirim selalu dari sesi — tidak pernah dari input klien.
 *   - Blokir berlaku dua arah dan diperiksa di server.
 *   - Preferensi penerima (izin_permintaan_pesan, tanda_baca, mengetik,
 *     kehadiran) dihormati sebelum data dikirim ke klien.
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { EMAIL_ASISTEN, NAMA_ASISTEN, sapaanPertama } from "@/lib/asisten-srikandi";

type SqlV9 = ReturnType<typeof getV9Sql>;

// ===== Tipe data =====

export interface PreferensiPesan {
  izinPermintaanPesan: "semua" | "diikuti" | "tidak_ada";
  izinPengikut: "semua" | "tidak_ada";
  tampilkanStatusOnline: boolean;
  tampilkanTerakhirDilihat: boolean;
  tandaBaca: boolean;
  indikatorMengetik: boolean;
  notifikasiPesan: boolean;
  notifikasiGrup: boolean;
  notifikasiPermintaan: boolean;
  pratinjauPesan: boolean;
  suaraNotifikasi: boolean;
  notifikasiPush: boolean;
  emailRingkasan: boolean;
}

export const PREFERENSI_AWAL: PreferensiPesan = {
  izinPermintaanPesan: "semua",
  izinPengikut: "semua",
  tampilkanStatusOnline: true,
  tampilkanTerakhirDilihat: true,
  tandaBaca: true,
  indikatorMengetik: true,
  notifikasiPesan: true,
  notifikasiGrup: true,
  notifikasiPermintaan: true,
  pratinjauPesan: true,
  suaraNotifikasi: true,
  notifikasiPush: true,
  emailRingkasan: false,
};

export interface LampiranPesan {
  id: string;
  nama: string;
  mime: string;
  ukuran: number;
  url: string;
  pratinjau: boolean;
}

export interface ReaksiItem {
  emoji: string;
  jumlah: number;
  olehSaya: boolean;
}

export interface PinnedPesan {
  pesanId: string;
  isi: string;
  pengirimNama: string;
  olehNama: string;
  dibuatPada: string;
}

export interface PesanChatItem {
  id: string;
  percakapanId: string;
  pengirimId: string;
  pengirimNama: string;
  jenis: "teks" | "gambar" | "dokumen" | "sistem" | "suara";
  isi: string;
  dibuatPada: string;
  diubahPada: string | null;
  dihapus: boolean;
  ditarik: boolean;
  balasKe: { id: string; isi: string; pengirimNama: string } | null;
  lampiran: LampiranPesan[];
  milikSaya: boolean;
  statusSaya: "terkirim" | "dibaca" | null;
  reaksi: ReaksiItem[];
  dipin: boolean;
  teruskanDari: string | null;
}

export interface AnggotaPercakapan {
  userId: string;
  nama: string;
  avatarUrl: string | null;
  peran: "anggota" | "admin";
  keluar: boolean;
  terakhirBacaPada: string | null;
  aktifPada: string | null;
}

export interface PercakapanRingkas {
  id: string;
  jenis: "pribadi" | "grup" | "komunitas";
  judul: string | null;
  fotoUrl: string | null;
  lawanUserId: string | null;
  lawanNama: string | null;
  pratinjau: string;
  waktu: string | null;
  belumBaca: number;
  pengirimTerakhirId: string | null;
  bisu: boolean;
  arsip: boolean;
  mengetik: boolean;
}

export interface PermintaanPesanItem {
  id: string;
  percakapanId: string;
  pengirimId: string;
  pengirimNama: string;
  pengirimAvatarUrl: string | null;
  status: "menunggu" | "diterima" | "ditolak" | "diblokir";
  dibuatPada: string;
  pratinjau: string;
  kategori: "diikuti" | "lainnya" | "ditolak" | "diblokir";
}

// ===== Util dasar =====

/** Kunci anti-duplikat DM: pasangan uuid terurut ("a:b", a<b). */
export function kunciPribadi(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

const KURSOR_EPOCH = "1970-01-01T00:00:00Z";

/** Susun kursor halaman pesan ("dibuatPada|id") untuk paginasi stabil. */
export function kursorPesan(dibuatPada: string, id: string): string {
  return `${dibuatPada}|${id}`;
}

export function pisahKursor(kursor: string | undefined | null): { waktu: string; id: string } | null {
  if (!kursor) return null;
  const bagian = kursor.split("|");
  if (bagian.length !== 2 || !bagian[0] || !bagian[1]) return null;
  return { waktu: bagian[0], id: bagian[1] };
}

function waktuIso(value: string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null;
}

// ===== Preferensi =====

interface PreferensiRow {
  izin_permintaan_pesan: string;
  izin_pengikut: string;
  tampilkan_status_online: boolean;
  tampilkan_terakhir_dilihat: boolean;
  tanda_baca: boolean;
  indikator_mengetik: boolean;
  notifikasi_pesan: boolean;
  notifikasi_grup: boolean;
  notifikasi_permintaan: boolean;
  pratinjau_pesan: boolean;
  suara_notifikasi: boolean;
  notifikasi_push: boolean;
  email_ringkasan: boolean;
}

function dariPreferensiRow(row: PreferensiRow | undefined): PreferensiPesan {
  if (!row) return { ...PREFERENSI_AWAL };
  return {
    izinPermintaanPesan: (row.izin_permintaan_pesan as PreferensiPesan["izinPermintaanPesan"]) ?? "semua",
    izinPengikut: (row.izin_pengikut as PreferensiPesan["izinPengikut"]) ?? "semua",
    tampilkanStatusOnline: row.tampilkan_status_online ?? true,
    tampilkanTerakhirDilihat: row.tampilkan_terakhir_dilihat ?? true,
    tandaBaca: row.tanda_baca ?? true,
    indikatorMengetik: row.indikator_mengetik ?? true,
    notifikasiPesan: row.notifikasi_pesan ?? true,
    notifikasiGrup: row.notifikasi_grup ?? true,
    notifikasiPermintaan: row.notifikasi_permintaan ?? true,
    pratinjauPesan: row.pratinjau_pesan ?? true,
    suaraNotifikasi: row.suara_notifikasi ?? true,
    notifikasiPush: row.notifikasi_push ?? true,
    emailRingkasan: row.email_ringkasan ?? false,
  };
}

export async function muatPreferensi(userId: string): Promise<PreferensiPesan> {
  const sql = getV9Sql();
  const rows = rowsFromResult<PreferensiRow>(await sql`
    SELECT request_permission AS izin_permintaan_pesan, follower_permission AS izin_pengikut, show_online_status AS tampilkan_status_online,
      show_last_seen AS tampilkan_terakhir_dilihat, read_receipts AS tanda_baca, typing_indicators AS indikator_mengetik, message_notifications AS notifikasi_pesan,
      group_notifications AS notifikasi_grup, request_notifications AS notifikasi_permintaan, message_previews AS pratinjau_pesan, notification_sound AS suara_notifikasi, email_digest AS email_ringkasan
    FROM v9.messages_preferences WHERE user_id = ${userId} LIMIT 1
  `);
  return dariPreferensiRow(rows[0]);
}

export async function simpanPreferensi(userId: string, nilai: Partial<PreferensiPesan>): Promise<PreferensiPesan> {
  const lama = await muatPreferensi(userId);
  const baru = { ...lama, ...nilai };
  const sql = getV9Sql();
  await sql`
    WITH updated AS (
      UPDATE v9.messages_preferences SET
        request_permission = ${baru.izinPermintaanPesan},
        follower_permission = ${baru.izinPengikut},
        show_online_status = ${baru.tampilkanStatusOnline},
        show_last_seen = ${baru.tampilkanTerakhirDilihat},
        read_receipts = ${baru.tandaBaca},
        typing_indicators = ${baru.indikatorMengetik},
        message_notifications = ${baru.notifikasiPesan},
        group_notifications = ${baru.notifikasiGrup},
        request_notifications = ${baru.notifikasiPermintaan},
        push_notifications = ${baru.notifikasiPush},
        message_previews = ${baru.pratinjauPesan},
        notification_sound = ${baru.suaraNotifikasi},
        email_digest = ${baru.emailRingkasan},
        updated_at = now()
      WHERE user_id = ${userId}
      RETURNING 1
    )
    INSERT INTO v9.messages_preferences (user_id,request_permission,follower_permission,show_online_status,show_last_seen,read_receipts,typing_indicators,message_notifications,group_notifications,request_notifications,message_previews,notification_sound,push_notifications,email_digest,updated_at)
    SELECT
      ${userId}, ${baru.izinPermintaanPesan}, ${baru.izinPengikut}, ${baru.tampilkanStatusOnline},
      ${baru.tampilkanTerakhirDilihat}, ${baru.tandaBaca}, ${baru.indikatorMengetik}, ${baru.notifikasiPesan},
      ${baru.notifikasiGrup}, ${baru.notifikasiPermintaan}, ${baru.pratinjauPesan}, ${baru.suaraNotifikasi},
      ${baru.notifikasiPush}, ${baru.emailRingkasan}, now()
    WHERE NOT EXISTS (SELECT 1 FROM v9.messages_preferences AS existing WHERE existing.user_id = ${userId})
  `;
  return baru;
}

// ===== Pemeriksaan akses =====

export async function apakahPeserta(sql: SqlV9, percakapanId: string, userId: string): Promise<boolean> {
  const rows = rowsFromResult<{ ada: boolean }>(await sql`
    SELECT EXISTS (
      SELECT 1 FROM v9.messages_participants
      WHERE thread_id = ${percakapanId} AND user_id = ${userId} AND left_at IS NULL
    ) AS ada
  `);
  return Boolean(rows[0]?.ada);
}

export async function adaBlokir(sql: SqlV9, a: string, b: string): Promise<boolean> {
  const rows = rowsFromResult<{ ada: boolean }>(await sql`
    SELECT EXISTS (
      SELECT 1 FROM v9.messages_blocks
      WHERE (blocker_id = ${a} AND blocked_id = ${b})
         OR (blocker_id = ${b} AND blocked_id = ${a})
    ) AS ada
  `);
  return Boolean(rows[0]?.ada);
}

export async function sudahMengikuti(sql: SqlV9, pengikutId: string, targetId: string): Promise<boolean> {
  const rows = rowsFromResult<{ ada: boolean }>(await sql`
    SELECT EXISTS (
      SELECT 1 FROM v9.community_user_follows
      WHERE follower_id = ${pengikutId} AND followed_id = ${targetId}
    ) AS ada
  `);
  return Boolean(rows[0]?.ada);
}

// ===== Pemuat data =====

interface KotakRow {
  id: string;
  jenis: "pribadi" | "grup" | "komunitas";
  judul: string | null;
  foto_asset_id: string | null;
  lawan_user_id: string | null;
  lawan_nama: string | null;
  lawan_avatar: string | null;
  pratinjau: string | null;
  pratinjau_jenis: string | null;
  waktu: string | null;
  pengirim_terakhir: string | null;
  belum_baca: number;
  bisu_pada: string | null;
  arsip_pada: string | null;
  mengetik: boolean;
}

export async function muatKotakMasuk(
  userId: string,
  opsi: { tab?: "semua" | "belum" | "pribadi" | "grup" | "arsip"; cari?: string; sertakanArsip?: boolean } = {},
): Promise<PercakapanRingkas[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<KotakRow>(await sql`
    SELECT
      c.id, c.kind AS jenis, c.title AS judul, c.photo_asset_id::text AS foto_asset_id,
      p_lawan.user_id::text AS lawan_user_id,
      COALESCE(person.full_name, akun.email) AS lawan_nama,
      profil.avatar_asset_id::text AS lawan_avatar,
      terakhir.isi AS pratinjau,
      terakhir.jenis AS pratinjau_jenis,
      COALESCE(c.last_message_at, c.created_at) AS waktu,
      terakhir.pengirim_id::text AS pengirim_terakhir,
      (
        SELECT count(*)::int FROM v9.messages AS m
        WHERE m.thread_id = c.id
          AND m.sender_id <> ${userId}
          AND m.created_at > COALESCE(saya.last_read_at, ${KURSOR_EPOCH}::timestamptz)
          AND m.withdrawn_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM v9.messages_hidden AS sm WHERE sm.message_id = m.id AND sm.user_id = ${userId})
      ) AS belum_baca,
      saya.muted_at AS bisu_pada, saya.archived_at AS arsip_pada,
      EXISTS (
        SELECT 1 FROM v9.messages_participants AS t
        WHERE t.thread_id = c.id AND t.user_id <> ${userId}
          AND t.left_at IS NULL AND t.typing_at > now() - interval '8 seconds'
      ) AS mengetik
    FROM v9.messages_threads AS c
    INNER JOIN v9.messages_participants AS saya
      ON saya.thread_id = c.id AND saya.user_id = ${userId} AND saya.left_at IS NULL
    LEFT JOIN v9.messages_participants AS p_lawan
      ON p_lawan.thread_id = c.id AND p_lawan.user_id <> ${userId} AND p_lawan.left_at IS NULL
    LEFT JOIN v9.user_accounts AS akun ON akun.id = p_lawan.user_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    LEFT JOIN v9.person_profiles AS profil ON profil.person_id = person.id
    LEFT JOIN LATERAL (
      SELECT m.content AS isi, m.kind AS jenis, m.sender_id AS pengirim_id
      FROM v9.messages AS m
      WHERE m.thread_id = c.id
        AND NOT EXISTS (SELECT 1 FROM v9.messages_hidden AS sm WHERE sm.message_id = m.id AND sm.user_id = ${userId})
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 1
    ) AS terakhir ON true
    WHERE c.last_message_at IS NOT NULL
    ORDER BY COALESCE(c.last_message_at, c.created_at) DESC
    LIMIT 200
  `);

  let hasil = rows.map<PercakapanRingkas>((row) => ({
    id: row.id,
    jenis: row.jenis,
    judul: row.judul,
    fotoUrl: row.foto_asset_id ? `/api/files/${row.foto_asset_id}?disposition=inline` : null,
    lawanUserId: row.lawan_user_id,
    lawanNama: row.lawan_nama,
    pratinjau: row.pratinjau == null ? "Riwayat dikosongkan" : pratinjauTeks(row.pratinjau, row.pratinjau_jenis, row.pengirim_terakhir, userId, row.jenis, row.lawan_nama),
    waktu: waktuIso(row.waktu),
    belumBaca: Number(row.belum_baca ?? 0),
    pengirimTerakhirId: row.pengirim_terakhir,
    bisu: Boolean(row.bisu_pada),
    arsip: Boolean(row.arsip_pada),
    mengetik: Boolean(row.mengetik),
  }));

  if (opsi.tab === "arsip") {
    hasil = hasil.filter((p) => p.arsip);
  } else if (!opsi.sertakanArsip) {
    hasil = hasil.filter((p) => !p.arsip);
  }
  if (opsi.tab === "belum") hasil = hasil.filter((p) => p.belumBaca > 0);
  if (opsi.tab === "pribadi") hasil = hasil.filter((p) => p.jenis === "pribadi");
  if (opsi.tab === "grup") hasil = hasil.filter((p) => p.jenis === "grup" || p.jenis === "komunitas");
  if (opsi.cari) {
    const q = opsi.cari.toLowerCase();
    hasil = hasil.filter(
      (p) =>
        (p.judul ?? p.lawanNama ?? "").toLowerCase().includes(q) ||
        p.pratinjau.toLowerCase().includes(q),
    );
  }
  return hasil;
}

function pratinjauTeks(
  isi: string | null,
  jenis: string | null,
  pengirimTerakhir: string | null,
  userId: string,
  percakapanJenis: string,
  lawanNama: string | null,
): string {
  if (isi === null && jenis === null) return "Belum ada pesan";
  const teks =
    jenis === "gambar"
      ? "📷 Foto"
      : jenis === "dokumen"
        ? "📄 Berkas"
        : jenis === "suara"
          ? "🎤 Pesan suara"
          : jenis === "sistem"
            ? isi ?? ""
            : isi ?? "";
  if ((percakapanJenis === "grup" || percakapanJenis === "komunitas") && pengirimTerakhir && pengirimTerakhir !== userId) {
    return `${lawanNama ?? "Anggota"}: ${teks}`.replace(/^(.*?): /, (c) => c);
  }
  return teks;
}

export async function hitungBelumBaca(userId: string): Promise<{
  percakapan: number;
  pesan: number;
  permintaan: number;
}> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ percakapan: number; pesan: number; permintaan: number }>(await sql`
    SELECT
      (
        SELECT count(*)::int FROM v9.messages_threads AS c
        INNER JOIN v9.messages_participants AS s ON s.thread_id = c.id AND s.user_id = ${userId}
          AND s.left_at IS NULL AND s.archived_at IS NULL
        WHERE c.last_message_at IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM v9.messages AS m
            WHERE m.thread_id = c.id AND m.sender_id <> ${userId}
              AND m.created_at > COALESCE(s.last_read_at, ${KURSOR_EPOCH}::timestamptz)
              AND m.withdrawn_at IS NULL
          )
      ) AS percakapan,
      (
        SELECT count(*)::int FROM v9.messages AS m
        INNER JOIN v9.messages_participants AS s ON s.thread_id = m.thread_id AND s.user_id = ${userId}
          AND s.left_at IS NULL
        WHERE m.sender_id <> ${userId}
          AND m.created_at > COALESCE(s.last_read_at, ${KURSOR_EPOCH}::timestamptz)
          AND m.withdrawn_at IS NULL
      ) AS pesan,
      (
        SELECT count(*)::int FROM v9.messages_requests
        WHERE recipient_id = ${userId} AND status = 'menunggu'
      ) AS permintaan
  `);
  return {
    percakapan: Number(rows[0]?.percakapan ?? 0),
    pesan: Number(rows[0]?.pesan ?? 0),
    permintaan: Number(rows[0]?.permintaan ?? 0),
  };
}

export interface DetailPercakapan {
  id: string;
  jenis: "pribadi" | "grup" | "komunitas";
  judul: string | null;
  fotoUrl: string | null;
  dibuatPada: string;
  anggota: AnggotaPercakapan[];
  lawan: {
    userId: string;
    nama: string;
    avatarUrl: string | null;
    online: boolean;
    terakhirDilihat: string | null;
    mengetik: boolean;
    tampilkanOnline: boolean;
    tampilkanTerakhirDilihat: boolean;
  } | null;
  permintaanStatus: "menunggu" | "diterima" | "ditolak" | "diblokir" | null;
  sayaArsip: boolean;
  sayaBisu: boolean;
  sayaPeran: "anggota" | "admin";
}

export async function muatDetailPercakapan(userId: string, percakapanId: string): Promise<DetailPercakapan | null> {
  const sql = getV9Sql();
  const perca = rowsFromResult<{
    id: string;
    jenis: "pribadi" | "grup";
    judul: string | null;
    foto_asset_id: string | null;
    dibuat_pada: string;
  }>(await sql`
    SELECT id, kind AS jenis, title AS judul, photo_asset_id::text AS foto_asset_id, created_at AS dibuat_pada
    FROM v9.messages_threads WHERE id = ${percakapanId} LIMIT 1
  `);
  const c = perca[0];
  if (!c) return null;
  if (!(await apakahPeserta(sql, percakapanId, userId))) return null;

  const anggotaRows = rowsFromResult<{
    user_id: string;
    nama: string;
    avatar: string | null;
    peran: "anggota" | "admin";
    keluar: string | null;
    terakhir_baca_pada: string | null;
    aktif_pada: string | null;
  }>(await sql`
    SELECT
      p.user_id::text AS user_id,
      COALESCE(person.full_name, akun.email) AS nama,
      profil.avatar_asset_id::text AS avatar,
      p.role AS peran,
      p.left_at::text AS keluar,
      p.last_read_at::text AS terakhir_baca_pada,
      p.active_at::text AS aktif_pada
    FROM v9.messages_participants AS p
    INNER JOIN v9.user_accounts AS akun ON akun.id = p.user_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    LEFT JOIN v9.person_profiles AS profil ON profil.person_id = person.id
    WHERE p.thread_id = ${percakapanId}
    ORDER BY p.joined_at ASC
  `);

  const anggota: AnggotaPercakapan[] = anggotaRows.map((row) => ({
    userId: row.user_id,
    nama: row.nama,
    avatarUrl: row.avatar ? `/api/files/${row.avatar}?disposition=inline` : null,
    peran: row.peran,
    keluar: Boolean(row.keluar),
    terakhirBacaPada: waktuIso(row.terakhir_baca_pada),
    aktifPada: waktuIso(row.aktif_pada),
  }));

  const permintaanRows = rowsFromResult<{ status: string }>(await sql`
    SELECT status FROM v9.messages_requests
    WHERE thread_id = ${percakapanId} AND (recipient_id = ${userId} OR sender_id = ${userId})
    ORDER BY created_at DESC LIMIT 1
  `);

  const sayaRows = rowsFromResult<{ arsip_pada: string | null; bisu_pada: string | null; peran: string }>(await sql`
    SELECT archived_at::text AS arsip_pada, muted_at::text AS bisu_pada, role AS peran FROM v9.messages_participants
    WHERE thread_id = ${percakapanId} AND user_id = ${userId} LIMIT 1
  `);
  const saya = sayaRows[0];

  let lawan: DetailPercakapan["lawan"] = null;
  if (c.jenis === "pribadi") {
    const pihak = anggota.find((a) => a.userId !== userId && !a.keluar);
    if (pihak) {
      const pref = await muatPreferensi(pihak.userId);
      const aktifSekarang = pihak.aktifPada ? Date.now() - Date.parse(pihak.aktifPada) < 45_000 : false;
      const mengetikRows = rowsFromResult<{ mengetik_pada: string | null }>(await sql`
        SELECT typing_at::text AS mengetik_pada FROM v9.messages_participants
        WHERE thread_id = ${percakapanId} AND user_id = ${pihak.userId} LIMIT 1
      `);
      lawan = {
        userId: pihak.userId,
        nama: pihak.nama,
        avatarUrl: pihak.avatarUrl,
        online: aktifSekarang,
        terakhirDilihat: waktuIso(pihak.aktifPada),
        mengetik: pref.indikatorMengetik && Boolean(mengetikRows[0]?.mengetik_pada) &&
          Date.now() - Date.parse(mengetikRows[0]?.mengetik_pada ?? "") < 8_000,
        tampilkanOnline: pref.tampilkanStatusOnline,
        tampilkanTerakhirDilihat: pref.tampilkanTerakhirDilihat,
      };
    }
  }

  return {
    id: c.id,
    jenis: c.jenis,
    judul: c.judul,
    fotoUrl: c.foto_asset_id ? `/api/files/${c.foto_asset_id}?disposition=inline` : null,
    dibuatPada: waktuIso(c.dibuat_pada) ?? "",
    anggota,
    lawan,
    permintaanStatus: (permintaanRows[0]?.status as DetailPercakapan["permintaanStatus"]) ?? null,
    sayaArsip: Boolean(saya?.arsip_pada),
    sayaBisu: Boolean(saya?.bisu_pada),
    sayaPeran: (saya?.peran as "anggota" | "admin") ?? "anggota",
  };
}

interface BarisPesan {
  id: string;
  percakapan_id: string;
  pengirim_id: string;
  pengirim_nama: string;
  jenis: "teks" | "gambar" | "dokumen" | "sistem" | "suara";
  isi: string;
  dibuat_pada: string;
  diubah_pada: string | null;
  dihapus_pada: string | null;
  ditarik_pada: string | null;
  balas_ke_id: string | null;
  balas_isi: string | null;
  balas_pengirim: string | null;
  teruskan_dari_nama: string | null;
}

export async function muatRiwayat(
  userId: string,
  percakapanId: string,
  opsi: { sebelum?: string | null; batas?: number } = {},
): Promise<{ pesan: PesanChatItem[]; kursor: string | null; adaLagi: boolean }> {
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, percakapanId, userId))) return { pesan: [], kursor: null, adaLagi: false };
  const batas = Math.min(Math.max(opsi.batas ?? 40, 1), 100);
  const kursor = pisahKursor(opsi.sebelum);

  const rows = rowsFromResult<BarisPesan>(await sql`
    SELECT
      m.id, m.thread_id AS percakapan_id, m.sender_id AS pengirim_id,
      COALESCE(person.full_name, akun.email) AS pengirim_nama,
      m.kind AS jenis, m.content AS isi,
      m.created_at::text AS dibuat_pada,
      m.edited_at::text AS diubah_pada,
      m.deleted_at::text AS dihapus_pada,
      m.withdrawn_at::text AS ditarik_pada,
      m.reply_to_id::text AS balas_ke_id,
      balas.content AS balas_isi,
      COALESCE(balas_person.full_name, balas_akun.email) AS balas_pengirim,
      m.forwarded_from_name AS teruskan_dari_nama,
      EXISTS (SELECT 1 FROM v9.messages_pins AS pn WHERE pn.message_id = m.id) AS dipin
    FROM v9.messages AS m
    INNER JOIN v9.user_accounts AS akun ON akun.id = m.sender_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    LEFT JOIN v9.messages AS balas ON balas.id = m.reply_to_id
    LEFT JOIN v9.user_accounts AS balas_akun ON balas_akun.id = balas.sender_id
    LEFT JOIN v9.people AS balas_person ON balas_person.id = balas_akun.person_id
    WHERE m.thread_id = ${percakapanId}
      AND NOT EXISTS (SELECT 1 FROM v9.messages_hidden AS sm WHERE sm.message_id = m.id AND sm.user_id = ${userId})
      AND (m.created_at, m.id) < ((${kursor?.waktu ?? "9999-12-31T00:00:00Z"})::timestamptz, (${kursor?.id ?? "ffffffff-ffff-ffff-ffff-ffffffffffff"})::uuid)
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT ${batas + 1}
  `);

  const adaLagi = rows.length > batas;
  const potong = rows.slice(0, batas);

  const lampiranRows = rowsFromResult<{ pesan_id: string; asset_id: string; nama_berkas: string; mime_type: string; ukuran: number }>(
    await sql`
      SELECT message_id::text AS pesan_id, asset_id::text, file_name AS nama_berkas, mime_type, size_bytes AS ukuran
      FROM v9.messages_attachments WHERE message_id::text = ANY(string_to_array(${potong.map((r) => r.id).join(",")}, ','))
    `,
  );
  const lampiranPerPesan = new Map<string, LampiranPesan[]>();
  for (const row of lampiranRows) {
    const daftar = lampiranPerPesan.get(row.pesan_id) ?? [];
    daftar.push({
      id: row.asset_id,
      nama: row.nama_berkas,
      mime: row.mime_type,
      ukuran: Number(row.ukuran),
      url: `/api/files/${row.asset_id}`,
      pratinjau: row.mime_type.startsWith("image/") || row.mime_type === "application/pdf",
    });
    lampiranPerPesan.set(row.pesan_id, daftar);
  }

  const idList = potong.map((r) => r.id).join(",");
  const reaksiRows = idList
    ? rowsFromResult<{ pesan_id: string; emoji: string; user_id: string }>(await sql`
        SELECT message_id::text AS pesan_id, emoji, user_id::text FROM v9.messages_reactions
        WHERE message_id::text = ANY(string_to_array(${idList}, ','))
      `)
    : [];
  const reaksiPerPesan = new Map<string, ReaksiItem[]>();
  for (const r of reaksiRows) {
    const daftar = reaksiPerPesan.get(r.pesan_id) ?? [];
    const ada = daftar.find((x) => x.emoji === r.emoji);
    if (ada) {
      ada.jumlah += 1;
      if (r.user_id === userId) ada.olehSaya = true;
    } else {
      daftar.push({ emoji: r.emoji, jumlah: 1, olehSaya: r.user_id === userId });
    }
    reaksiPerPesan.set(r.pesan_id, daftar);
  }

  // Status baca pesan milik saya — dari terakhir_baca_pada peserta lain (agregat ringan).
  const pesertaRows = rowsFromResult<{ user_id: string; terakhir_baca_pada: string | null }>(await sql`
    SELECT user_id::text, last_read_at::text AS terakhir_baca_pada FROM v9.messages_participants
    WHERE thread_id = ${percakapanId} AND user_id <> ${userId} AND left_at IS NULL
  `);
  const lawanBaca = pesertaRows.map((p) => p.terakhir_baca_pada).filter(Boolean) as string[];
  const semuaSudahBaca = (waktu: string) =>
    pesertaRows.length > 0 && lawanBaca.length === pesertaRows.length && lawanBaca.every((t) => Date.parse(t) >= Date.parse(waktu));

  const pesan: PesanChatItem[] = potong
    .map((row) => ({
      id: row.id,
      percakapanId: row.percakapan_id,
      pengirimId: row.pengirim_id,
      pengirimNama: row.pengirim_nama,
      jenis: row.jenis,
      isi: row.ditarik_pada ? "" : row.isi,
      dibuatPada: waktuIso(row.dibuat_pada) ?? "",
      diubahPada: waktuIso(row.diubah_pada),
      dihapus: Boolean(row.dihapus_pada),
      ditarik: Boolean(row.ditarik_pada),
      balasKe: row.balas_ke_id
        ? {
            id: row.balas_ke_id,
            isi: row.dihapus_pada || row.ditarik_pada ? "Pesan tidak tersedia" : (row.balas_isi ?? ""),
            pengirimNama: row.balas_pengirim ?? "",
          }
        : null,
      lampiran: lampiranPerPesan.get(row.id) ?? [],
      milikSaya: row.pengirim_id === userId,
      statusSaya: null as PesanChatItem["statusSaya"],
      reaksi: reaksiPerPesan.get(row.id) ?? [],
      dipin: Boolean((row as unknown as { dipin?: boolean }).dipin),
      teruskanDari: row.teruskan_dari_nama,
    }))
    .map((item): PesanChatItem => ({
      ...item,
      statusSaya: item.milikSaya && item.jenis !== "sistem" ? (semuaSudahBaca(item.dibuatPada) ? "dibaca" : "terkirim") : null,
    }))
    .reverse();

  const terlama = potong[potong.length - 1];
  return {
    pesan,
    kursor: terlama ? kursorPesan(terlama.dibuat_pada, terlama.id) : null,
    adaLagi,
  };
}

export async function muatPermintaan(userId: string): Promise<PermintaanPesanItem[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    id: string;
    percakapan_id: string;
    pengirim_id: string;
    pengirim_nama: string;
    pengirim_avatar: string | null;
    status: "menunggu" | "diterima" | "ditolak" | "diblokir";
    dibuat_pada: string;
    pratinjau: string | null;
    diikuti: boolean;
  }>(await sql`
    SELECT
      r.id, r.thread_id::text AS percakapan_id,
      r.sender_id::text AS pengirim_id,
      COALESCE(person.full_name, akun.email) AS pengirim_nama,
      profil.avatar_asset_id::text AS pengirim_avatar,
      r.status, r.created_at::text AS dibuat_pada,
      (SELECT m.content FROM v9.messages AS m WHERE m.thread_id = r.thread_id
        ORDER BY m.created_at ASC LIMIT 1) AS pratinjau,
      EXISTS (
        SELECT 1 FROM v9.community_user_follows AS f
        WHERE f.follower_id = ${userId} AND f.followed_id = r.sender_id
      ) AS diikuti
    FROM v9.messages_requests AS r
    INNER JOIN v9.user_accounts AS akun ON akun.id = r.sender_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    LEFT JOIN v9.person_profiles AS profil ON profil.person_id = person.id
    WHERE r.recipient_id = ${userId}
    ORDER BY r.created_at DESC
    LIMIT 100
  `);
  return rows.map((row) => ({
    id: row.id,
    percakapanId: row.percakapan_id,
    pengirimId: row.pengirim_id,
    pengirimNama: row.pengirim_nama,
    pengirimAvatarUrl: row.pengirim_avatar ? `/api/files/${row.pengirim_avatar}?disposition=inline` : null,
    status: row.status,
    dibuatPada: waktuIso(row.dibuat_pada) ?? "",
    pratinjau: row.pratinjau ?? "",
    kategori:
      row.status === "ditolak"
        ? "ditolak"
        : row.status === "diblokir"
          ? "diblokir"
          : row.diikuti
            ? "diikuti"
            : "lainnya",
  }));
}

/** Denyut kehadiran + indikator mengetik — dipanggil oleh polling status. */
export async function perbaruiDenyut(
  userId: string,
  percakapanId: string,
  opsi: { mengetik?: boolean } = {},
): Promise<void> {
  const sql = getV9Sql();
  await sql`
    UPDATE v9.messages_participants
    SET active_at = now(),
      typing_at = CASE WHEN ${opsi.mengetik ?? false} THEN now() ELSE typing_at END
    WHERE thread_id = ${percakapanId} AND user_id = ${userId} AND left_at IS NULL
  `;
}

// ===== Interaksi tambahan (sematan & kehadiran) =====

/** Pesan yang disematkan pada percakapan (untuk baris pin di puncak chat). */
export async function muatPinnedPercakapan(percakapanId: string): Promise<PinnedPesan | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    pesan_id: string;
    isi: string;
    pengirim_nama: string;
    oleh_nama: string;
    dibuat_pada: string;
  }>(await sql`
    SELECT
      m.id::text AS pesan_id,
      m.content AS isi,
      COALESCE(person.full_name, akun.email) AS pengirim_nama,
      COALESCE(oleh_person.full_name, oleh_akun.email) AS oleh_nama,
      m.created_at::text AS dibuat_pada
    FROM v9.messages_pins AS p
    INNER JOIN v9.messages AS m ON m.id = p.message_id
    INNER JOIN v9.user_accounts AS akun ON akun.id = m.sender_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    INNER JOIN v9.user_accounts AS oleh_akun ON oleh_akun.id = p.pinned_by
    LEFT JOIN v9.people AS oleh_person ON oleh_person.id = oleh_akun.person_id
    WHERE p.thread_id = ${percakapanId}
    ORDER BY p.created_at DESC
    LIMIT 1
  `);
  const row = rows[0];
  if (!row) return null;
  return {
    pesanId: row.pesan_id,
    isi: row.isi.slice(0, 140),
    pengirimNama: row.pengirim_nama,
    olehNama: row.oleh_nama,
    dibuatPada: waktuIso(row.dibuat_pada) ?? "",
  };
}

export interface StatusKehadiran {
  userId: string;
  online: boolean;
  terakhirAktif: string | null;
}

/**
 * Status kehadiran nyata (denyut v9.messages_presence, jendela 45 detik) —
 * hormati preferensi privasi pemilik sebelum ditampilkan.
 */
export async function muatKehadiran(
  untukUserId: string,
  targetIds: string[],
): Promise<Record<string, StatusKehadiran>> {
  const hasil: Record<string, StatusKehadiran> = {};
  if (targetIds.length === 0) return hasil;
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    user_id: string;
    aktif_pada: string | null;
    tampilkan_status_online: boolean;
    tampilkan_terakhir_dilihat: boolean;
  }>(await sql`
    SELECT
      k.user_id::text AS user_id,
      k.active_at::text AS aktif_pada,
      COALESCE(pref.show_online_status, true) AS tampilkan_status_online,
      COALESCE(pref.show_last_seen, true) AS tampilkan_terakhir_dilihat
    FROM v9.messages_presence AS k
    LEFT JOIN v9.messages_preferences AS pref ON pref.user_id = k.user_id
    WHERE k.user_id::text = ANY(string_to_array(${targetIds.join(",")}, ','))
  `);
  for (const row of rows) {
    const aktif = row.aktif_pada ? Date.now() - Date.parse(row.aktif_pada) < 45_000 : false;
    hasil[row.user_id] = {
      userId: row.user_id,
      online: row.tampilkan_status_online ? aktif : false,
      terakhirAktif:
        row.tampilkan_terakhir_dilihat && row.aktif_pada ? waktuIso(row.aktif_pada) : null,
    };
  }
  for (const id of targetIds) {
    if (!hasil[id]) hasil[id] = { userId: id, online: false, terakhirAktif: null };
  }
  return hasil;
}

/** Denyut kehadiran — dipanggil saat SSE terhubung & setiap ~20 detik. */
export async function denyutKehadiran(userId: string, percakapanId?: string | null): Promise<void> {
  const sql = getV9Sql();
  await sql`
    WITH updated AS (
      UPDATE v9.messages_presence SET active_at = now(), thread_id = ${percakapanId ?? null}
      WHERE user_id = ${userId}
      RETURNING 1
    )
    INSERT INTO v9.messages_presence (user_id,active_at,thread_id)
    SELECT ${userId}::uuid, now(), ${percakapanId ?? null}::uuid
    WHERE NOT EXISTS (SELECT 1 FROM v9.messages_presence AS existing WHERE existing.user_id = ${userId}::uuid)
  `;
}


// ===== Asisten Srikandi Buana (bot penjawab lokal — tanpa API berbayar) =====

/** Id akun sistem asisten (null bila migrasi 0081 belum diterapkan). */
export async function idAsisten(): Promise<string | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ id: string }>(await sql`
    SELECT id::text AS id FROM v9.user_accounts WHERE email = ${EMAIL_ASISTEN} LIMIT 1
  `);
  return rows[0]?.id ?? null;
}

/**
 * Sapaan otomatis pengguna baru: pastikan percakapan asisten (satu per pengguna,
 * kunci_unik 'asisten:{userId}') ada dengan pesan pembuka. Idempoten — sapaan
 * hanya dikirim sekali. Mengembalikan null bila akun asisten belum tersedia.
 */
export async function pastikanPercakapanAsisten(
  userId: string,
): Promise<{ percakapanId: string; baru: boolean } | null> {
  const sql = getV9Sql();
  const botId = await idAsisten();
  if (!botId) return null;

  const kunci = `asisten:${userId}`;
  const dibuat = rowsFromResult<{ id: string }>(await sql`
    INSERT INTO v9.messages_threads (kind,unique_key,created_by)
    SELECT 'pribadi', ${kunci}, ${botId}
    WHERE NOT EXISTS (SELECT 1 FROM v9.messages_threads AS existing
      WHERE existing.unique_key = ${kunci} AND existing.kind = 'pribadi')
    RETURNING id
  `);
  let percakapanId = dibuat[0]?.id;
  const baru = Boolean(percakapanId);
  if (!percakapanId) {
    const lama = rowsFromResult<{ id: string }>(await sql`
      SELECT id::text AS id FROM v9.messages_threads WHERE unique_key = ${kunci} AND kind = 'pribadi' LIMIT 1
    `);
    percakapanId = lama[0]?.id;
  }
  if (!percakapanId) return null;

  await sql`
    INSERT INTO v9.messages_participants (thread_id,user_id)
    SELECT v.percakapan_id, v.user_id FROM (
      SELECT ${percakapanId}::uuid AS percakapan_id, ${userId}::uuid AS user_id
      UNION ALL
      SELECT ${percakapanId}::uuid, ${botId}::uuid
    ) AS v
    WHERE NOT EXISTS (SELECT 1 FROM v9.messages_participants AS existing
      WHERE existing.thread_id = v.percakapan_id AND existing.user_id = v.user_id)
  `;

  // Sapaan pembuka — hanya saat percakapan baru atau masih kosong.
  const jumlah = rowsFromResult<{ jumlah: number }>(await sql`
    SELECT count(*)::int AS jumlah FROM v9.messages WHERE thread_id = ${percakapanId}
  `);
  if (Number(jumlah[0]?.jumlah ?? 0) === 0) {
    const sapa = sapaanPertama().slice(0, 4000);
    const pesan = rowsFromResult<{ id: string }>(await sql`
      INSERT INTO v9.messages (thread_id, sender_id, kind, content)
      VALUES (${percakapanId}, ${botId}, 'teks', ${sapa})
      RETURNING id
    `);
    const pesanId = pesan[0]?.id;
    if (pesanId) {
      await sql`
        INSERT INTO v9.messages_reads (message_id,user_id)
        SELECT ${pesanId}::uuid, ${botId}::uuid
        WHERE NOT EXISTS (SELECT 1 FROM v9.messages_reads AS existing
          WHERE existing.message_id = ${pesanId}::uuid AND existing.user_id = ${botId}::uuid)
      `;
    }
    await sql`
      UPDATE v9.messages_threads SET last_message_at = now(), updated_at = now()
      WHERE id = ${percakapanId}
    `;
    return { percakapanId, baru: true };
  }
  return { percakapanId, baru };
}
