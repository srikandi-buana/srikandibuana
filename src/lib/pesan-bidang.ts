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
    SELECT id FROM v9.messages_threads WHERE sector = ${fieldKey}
  `);
  if (ada[0]?.id) {
    await sql`
      INSERT INTO v9.messages_participants (thread_id, user_id, role)
      SELECT ${ada[0].id}::uuid, ${userId}::uuid, 'anggota'
      WHERE NOT EXISTS (SELECT 1 FROM v9.messages_participants AS existing
        WHERE existing.thread_id = ${ada[0].id}::uuid AND existing.user_id = ${userId}::uuid)
    `;
    return ada[0].id;
  }

  let percakapanId: string | null = null;
  let sayaMembuat = false;
  try {
    const dibuat = rowsFromResult<{ id: string }>(await sql`
      INSERT INTO v9.messages_threads (kind, title, sector, created_by)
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
      SELECT id FROM v9.messages_threads WHERE sector = ${fieldKey}
    `);
    percakapanId = ulang[0]?.id ?? null;
  }
  if (!percakapanId) return null;

  await sql`
    INSERT INTO v9.messages_participants (thread_id, user_id, role)
    SELECT ${percakapanId}::uuid, ${userId}::uuid, ${sayaMembuat ? 'admin' : 'anggota'}
    WHERE NOT EXISTS (SELECT 1 FROM v9.messages_participants AS existing
      WHERE existing.thread_id = ${percakapanId}::uuid AND existing.user_id = ${userId}::uuid)
  `;
  if (sayaMembuat) {
    await sql`
      INSERT INTO v9.messages (thread_id, sender_id, kind, content)
      VALUES (${percakapanId}, ${userId}, 'sistem', ${`Grup "${judul}" dibuat untuk koordinasi bidang`})
    `;
    await sql`UPDATE v9.messages_threads SET last_message_at = now() WHERE id = ${percakapanId}`;
  }
  return percakapanId;
}
