/**
 * Obrolan grup per bidang — satu percakapan grup tetap per bidang kerja
 * (organisasi/pertanian/pelatihan/usaha). Grup dibuat malas saat pertama kali
 * dibuka oleh pengguna yang berhak; pengguna berhak lainnya bergabung saat
 * pertama membuka (percakapan yang pernah ditinggalkan tidak dimasukkan lagi).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";

const FIELD_CHAT: Record<string, string> = {
  organisasi: "Obrolan Bidang Organisasi & Keanggotaan",
  pertanian: "Obrolan Bidang Pertanian & Produksi",
  pelatihan: "Obrolan Bidang Pemberdayaan & Pelatihan",
  usaha: "Obrolan Bidang Usaha & Kemitraan",
};

export function isFieldChatKey(fieldKey: string): boolean {
  return Object.prototype.hasOwnProperty.call(FIELD_CHAT, fieldKey);
}

/**
 * Mengembalikan id percakapan grup bidang, membuatnya bila belum ada, dan
 * memastikan pemanggil menjadi peserta. Mengembalikan `null` untuk kunci
 * bidang yang tidak dikenal.
 */
export async function pastikanPercakapanBidang(fieldKey: string, userId: string): Promise<string | null> {
  const judul = FIELD_CHAT[fieldKey];
  if (!judul || !userId) return null;
  const sql = getV9Sql();

  const ada = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM pesan.percakapan WHERE bidang = ${fieldKey}
  `);
  if (ada[0]?.id) {
    await sql`
      INSERT INTO pesan.peserta (percakapan_id, user_id, peran)
      SELECT ${ada[0].id}::uuid, ${userId}::uuid, 'anggota'
      WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
        WHERE existing.percakapan_id = ${ada[0].id}::uuid AND existing.user_id = ${userId}::uuid)
    `;
    return ada[0].id;
  }

  let percakapanId: string | null = null;
  let sayaMembuat = false;
  try {
    const dibuat = rowsFromResult<{ id: string }>(await sql`
      INSERT INTO pesan.percakapan (jenis, judul, bidang, dibuat_oleh)
      VALUES ('grup', ${judul}, ${fieldKey}, ${userId})
      RETURNING id
    `);
    percakapanId = dibuat[0]?.id ?? null;
    sayaMembuat = percakapanId !== null;
  } catch {
    // Balapan pembuatan ganda — kalah dari pemegang indeks unik bidang.
    percakapanId = null;
  }
  if (!percakapanId) {
    // Kekalahan balapan: exception unique_violation ATAU RETURNING kosong
    // (view menelan duplikat) — keduanya jatuh ke pemegang indeks unik bidang.
    const ulang = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM pesan.percakapan WHERE bidang = ${fieldKey}
    `);
    percakapanId = ulang[0]?.id ?? null;
  }
  if (!percakapanId) return null;

  await sql`
    INSERT INTO pesan.peserta (percakapan_id, user_id, peran)
    SELECT ${percakapanId}::uuid, ${userId}::uuid, ${sayaMembuat ? 'admin' : 'anggota'}
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
      WHERE existing.percakapan_id = ${percakapanId}::uuid AND existing.user_id = ${userId}::uuid)
  `;
  if (sayaMembuat) {
    await sql`
      INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi)
      VALUES (${percakapanId}, ${userId}, 'sistem', ${`Grup "${judul}" dibuat untuk koordinasi bidang`})
    `;
    await sql`UPDATE pesan.percakapan SET terakhir_pesan_pada = now() WHERE id = ${percakapanId}`;
  }
  return percakapanId;
}
