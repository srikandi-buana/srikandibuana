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
    SELECT m.id, m.percakapan_id, m.pengirim_id,
      COALESCE(person.full_name, akun.email) AS pengirim_nama,
      m.jenis, m.isi, m.dibuat_pada::text AS dibuat_pada,
      m.diubah_pada::text AS diubah_pada, m.dihapus_pada::text AS dihapus_pada,
      m.ditarik_pada::text AS ditarik_pada, m.balas_ke_id::text AS balas_ke_id,
      balas.isi AS balas_isi, COALESCE(bp.full_name, ba.email) AS balas_pengirim,
      m.teruskan_dari_nama
    FROM pesan.pesan AS m
    INNER JOIN v9.user_accounts AS akun ON akun.id = m.pengirim_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    LEFT JOIN pesan.pesan AS balas ON balas.id = m.balas_ke_id
    LEFT JOIN v9.user_accounts AS ba ON ba.id = balas.pengirim_id
    LEFT JOIN v9.people AS bp ON bp.id = ba.person_id
    WHERE m.percakapan_id = ${id}
      AND NOT EXISTS (SELECT 1 FROM pesan.sembunyi AS sm WHERE sm.pesan_id = m.id AND sm.user_id = ${identity.userId})
      AND (m.dibuat_pada, m.id) > ((${kursor?.waktu ?? "1970-01-01T00:00:00Z"})::timestamptz, (${kursor?.id ?? "00000000-0000-0000-0000-000000000000"})::uuid)
    ORDER BY m.dibuat_pada ASC, m.id ASC
    LIMIT 50
  `);

  const ids = pesanRows.map((r) => r.id);
  const lampiranRows = ids.length
    ? rowsFromResult<{ pesan_id: string; asset_id: string; nama_berkas: string; mime_type: string; ukuran: number }>(
        await sql`
          SELECT pesan_id::text, asset_id::text, nama_berkas, mime_type, ukuran
          FROM pesan.lampiran WHERE pesan_id::text = ANY(string_to_array(${ids.join(",")}, ','))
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
    SELECT user_id::text, aktif_pada::text, mengetik_pada::text, terakhir_baca_pada::text
    FROM pesan.peserta
    WHERE percakapan_id = ${id} AND user_id <> ${identity.userId} AND keluar_pada IS NULL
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
    SELECT count(*)::int AS jumlah FROM pesan.pesan AS m
    INNER JOIN pesan.peserta AS s ON s.percakapan_id = m.percakapan_id AND s.user_id = ${identity.userId}
    WHERE m.percakapan_id = ${id} AND m.pengirim_id <> ${identity.userId}
      AND m.dibuat_pada > COALESCE(s.terakhir_baca_pada, '1970-01-01'::timestamptz)
      AND m.ditarik_pada IS NULL
  `);

  return jsonSukses({
    pesan,
    kursor: kursorBaru,
    hadir,
    belumBaca: Number(belumBaca[0]?.jumlah ?? 0),
  });
}
