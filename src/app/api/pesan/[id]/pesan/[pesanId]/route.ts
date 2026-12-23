/**
 * /api/pesan/[id]/pesan/[pesanId] — pengelolaan pesan milik sendiri.
 * PATCH  : edit isi (batas 15 menit, hanya teks).
 * DELETE : mode "tarik" (untuk semua peserta, batas 24 jam, pesan menjadi
 *          tidak tersedia) atau mode "hapus_saya" (hanya hilang dari tampilan
 *          pengirim — riwayat peserta lain utuh).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { apakahPeserta } from "@/lib/pesan";
import { sanitizeKonten } from "@/lib/pesan-kirim";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";

const BATAS_EDIT_MS = 15 * 60_000;
const BATAS_TARIK_MS = 24 * 60 * 60_000;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; pesanId: string }> }) {
  const { id, pesanId } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) return jsonGagal(404, "Percakapan tidak ditemukan.");

  let body: { isi?: string };
  try {
    body = await request.json();
  } catch {
    return jsonGagal(400, "Isi permintaan tidak valid.");
  }
  const isi = sanitizeKonten(String(body.isi ?? ""));
  if (!isi) return jsonGagal(400, "Pesan tidak boleh kosong.");

  const rows = rowsFromResult<{ id: string; pengirim_id: string; dibuat_pada: string; jenis: string; dihapus_pada: string | null; ditarik_pada: string | null }>(
    await sql`
      SELECT id, sender_id::text AS pengirim_id, created_at::text AS dibuat_pada, kind AS jenis,
        deleted_at::text AS dihapus_pada, withdrawn_at::text AS ditarik_pada
      FROM v9.messages WHERE id = ${pesanId} AND thread_id = ${id} LIMIT 1
    `,
  );
  const pesan = rows[0];
  if (!pesan) return jsonGagal(404, "Pesan tidak ditemukan.");
  if (pesan.pengirim_id !== identity.userId) return jsonGagal(403, "Hanya pesan milik sendiri yang dapat diubah.");
  if (pesan.jenis === "sistem") return jsonGagal(400, "Pesan sistem tidak dapat diubah.");
  if (pesan.dihapus_pada || pesan.ditarik_pada) return jsonGagal(409, "Pesan sudah tidak tersedia.");
  if (Date.now() - Date.parse(pesan.dibuat_pada) > BATAS_EDIT_MS) {
    return jsonGagal(409, "Pesan hanya dapat diubah dalam 15 menit pertama.");
  }

  await sql`
    UPDATE v9.messages SET content = ${isi}, edited_at = now()
    WHERE id = ${pesanId} AND sender_id = ${identity.userId}
  `;
  return jsonSukses({ diubah: true });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string; pesanId: string }> }) {
  const { id, pesanId } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) return jsonGagal(404, "Percakapan tidak ditemukan.");

  let body: { mode?: string } = { mode: "tarik" };
  try {
    body = await request.json();
  } catch {
    /* default: tarik */
  }

  const rows = rowsFromResult<{ id: string; pengirim_id: string; dibuat_pada: string; jenis: string }>(
    await sql`
      SELECT id, sender_id::text AS pengirim_id, created_at::text AS dibuat_pada, kind AS jenis
      FROM v9.messages WHERE id = ${pesanId} AND thread_id = ${id} LIMIT 1
    `,
  );
  const pesan = rows[0];
  if (!pesan) return jsonGagal(404, "Pesan tidak ditemukan.");
  if (pesan.pengirim_id !== identity.userId) return jsonGagal(403, "Hanya pesan milik sendiri yang dapat dihapus.");

  if (body.mode === "hapus_saya") {
    await sql`
      INSERT INTO v9.messages_hidden (message_id, user_id)
      SELECT ${pesanId}::uuid, ${identity.userId}::uuid
      WHERE NOT EXISTS (SELECT 1 FROM v9.messages_hidden AS existing
        WHERE existing.message_id = ${pesanId}::uuid AND existing.user_id = ${identity.userId}::uuid)
    `;
    return jsonSukses({ disembunyikan: true });
  }

  if (Date.now() - Date.parse(pesan.dibuat_pada) > BATAS_TARIK_MS) {
    return jsonGagal(409, "Pesan hanya dapat ditarik dalam 24 jam pertama.");
  }
  await sql`UPDATE v9.messages SET withdrawn_at = now(), content = '' WHERE id = ${pesanId} AND sender_id = ${identity.userId}`;
  return jsonSukses({ ditarik: true });
}
