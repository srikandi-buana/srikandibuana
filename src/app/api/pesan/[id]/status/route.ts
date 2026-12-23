/**
 * /api/pesan/[id]/status — endpoint polling adaptif (pengganti WebSocket yang
 * tidak tersedia di infra Vercel+Neon; TIDAK mengklaim real-time penuh).
 *
 * Mengembalikan sejak kursor: pesan baru (dedup di klien), status mengetik,
 * kehadiran lawan (sesuai preferensi pemilik), dan tanda baca lawan.
 * Sekaligus memperbarui denyut kehadiran pengirim permintaan (heartbeat).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  apakahPeserta,
  kursorPesan,
  muatPreferensi,
  perbaruiDenyut,
  pisahKursor,
  type PesanChatItem,
} from "@/lib/pesan";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) return jsonGagal(404, "Percakapan tidak ditemukan.");

  const url = new URL(request.url);
  const kursor = pisahKursor(url.searchParams.get("setelah"));
  const mengetik = url.searchParams.get("mengetik") === "1";

  // Heartbeat kehadiran (+ sinyal mengetik bila diminta oleh komposer).
  await perbaruiDenyut(identity.userId, id, { mengetik });

  const pesanRows = rowsFromResult<{
    id: string; percakapan_id: string; pengirim_id: string; pengirim_nama: string;
    jenis: PesanChatItem["jenis"]; isi: string; dibuat_pada: string;
    diubah_pada: string | null; dihapus_pada: string | null; ditarik_pada: string | null;
    balas_ke_id: string | null; balas_isi: string | null; balas_pengirim: string | null;
    teruskan_dari_nama: string | null;
  }>(await sql`
    SELECT m.id, m.thread_id AS percakapan_id, m.sender_id AS pengirim_id,
      COALESCE(person.full_name, akun.email) AS pengirim_nama,
      m.kind AS jenis, m.content AS isi, m.created_at::text AS dibuat_pada,
      m.edited_at::text AS diubah_pada, m.deleted_at::text AS dihapus_pada,
      m.withdrawn_at::text AS ditarik_pada, m.reply_to_id::text AS balas_ke_id,
      balas.content AS balas_isi, COALESCE(bp.full_name, ba.email) AS balas_pengirim,
      m.forwarded_from_name AS teruskan_dari_nama
    FROM v9.messages AS m
    INNER JOIN v9.user_accounts AS akun ON akun.id = m.sender_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    LEFT JOIN v9.messages AS balas ON balas.id = m.reply_to_id
    LEFT JOIN v9.user_accounts AS ba ON ba.id = balas.sender_id
    LEFT JOIN v9.people AS bp ON bp.id = ba.person_id
    WHERE m.thread_id = ${id}
      AND NOT EXISTS (SELECT 1 FROM v9.messages_hidden AS sm WHERE sm.message_id = m.id AND sm.user_id = ${identity.userId})
      AND (m.created_at, m.id) > ((${kursor?.waktu ?? "1970-01-01T00:00:00Z"})::timestamptz, (${kursor?.id ?? "00000000-0000-0000-0000-000000000000"})::uuid)
    ORDER BY m.created_at ASC, m.id ASC
    LIMIT 50
  `);

  const ids = pesanRows.map((r) => r.id);
  const lampiranRows = ids.length
    ? rowsFromResult<{ pesan_id: string; asset_id: string; nama_berkas: string; mime_type: string; ukuran: number }>(
        await sql`
          SELECT message_id::text AS pesan_id, asset_id::text, file_name AS nama_berkas, mime_type, size_bytes AS ukuran
          FROM v9.messages_attachments WHERE message_id::text = ANY(string_to_array(${ids.join(",")}, ','))
        `,
      )
    : [];
  const lampiranPerPesan = new Map<string, PesanChatItem["lampiran"]>();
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

  const pesan: PesanChatItem[] = pesanRows.map((row) => ({
    id: row.id,
    percakapanId: row.percakapan_id,
    pengirimId: row.pengirim_id,
    pengirimNama: row.pengirim_nama,
    jenis: row.jenis,
    isi: row.ditarik_pada ? "" : row.isi,
    dibuatPada: new Date(row.dibuat_pada).toISOString(),
    diubahPada: row.diubah_pada ? new Date(row.diubah_pada).toISOString() : null,
    dihapus: Boolean(row.dihapus_pada),
    ditarik: Boolean(row.ditarik_pada),
    balasKe: row.balas_ke_id
      ? {
          id: row.balas_ke_id,
          isi: row.ditarik_pada || row.dihapus_pada ? "Pesan tidak tersedia" : (row.balas_isi ?? ""),
          pengirimNama: row.balas_pengirim ?? "",
        }
      : null,
    lampiran: lampiranPerPesan.get(row.id) ?? [],
    milikSaya: row.pengirim_id === identity.userId,
    statusSaya: null,
    reaksi: [],
    dipin: false,
    teruskanDari: row.teruskan_dari_nama ?? null,
  }));

  const terakhir = pesanRows[pesanRows.length - 1];
  const kursorBaru = terakhir ? kursorPesan(terakhir.dibuat_pada, terakhir.id) : (url.searchParams.get("setelah") ?? null);

  // Kehadiran & mengetik lawan — hanya yang menampilkan dirinya (preferensi pemilik data).
  const lawanRows = rowsFromResult<{
    user_id: string; aktif_pada: string; mengetik_pada: string | null; terakhir_baca_pada: string | null;
  }>(await sql`
    SELECT user_id::text, active_at::text AS aktif_pada, typing_at::text AS mengetik_pada, last_read_at::text AS terakhir_baca_pada
    FROM v9.messages_participants
    WHERE thread_id = ${id} AND user_id <> ${identity.userId} AND left_at IS NULL
  `);

  const hadir: { userId: string; online: boolean; terakhirDilihat: string | null; mengetik: boolean; terakhirBacaPada: string | null }[] = [];
  for (const row of lawanRows) {
    const pref = await muatPreferensi(row.user_id);
    const online = Date.now() - Date.parse(row.aktif_pada) < 45_000;
    const sedangMengetik = row.mengetik_pada ? Date.now() - Date.parse(row.mengetik_pada) < 8_000 : false;
    hadir.push({
      userId: row.user_id,
      online: pref.tampilkanStatusOnline ? online : false,
      terakhirDilihat:
        pref.tampilkanTerakhirDilihat && !online ? new Date(row.aktif_pada).toISOString() : null,
      mengetik: pref.indikatorMengetik && sedangMengetik,
      terakhirBacaPada: row.terakhir_baca_pada ? new Date(row.terakhir_baca_pada).toISOString() : null,
    });
  }

  // Hitung belum dibaca ringan untuk badge yang sama.
  const belumBaca = rowsFromResult<{ jumlah: number }>(await sql`
    SELECT count(*)::int AS jumlah FROM v9.messages AS m
    INNER JOIN v9.messages_participants AS s ON s.thread_id = m.thread_id AND s.user_id = ${identity.userId}
    WHERE m.thread_id = ${id} AND m.sender_id <> ${identity.userId}
      AND m.created_at > COALESCE(s.last_read_at, '1970-01-01'::timestamptz)
      AND m.withdrawn_at IS NULL
  `);

  return jsonSukses({
    pesan,
    kursor: kursorBaru,
    hadir,
    belumBaca: Number(belumBaca[0]?.jumlah ?? 0),
  });
}
