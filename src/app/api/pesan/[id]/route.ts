/**
 * /api/pesan/[id] — satu percakapan.
 * GET   : detail + riwayat pesan (kursor `sebelum`, pencarian `cari`).
 * PATCH : pengaturan (judul/foto grup oleh admin; arsip/bisu milik sendiri).
 * DELETE: keluar dari grup (riwayat peserta lain tidak dihapus).
 * Otorisasi: hanya peserta aktif (anti-IDOR: ganti id tidak membocorkan data).
 */
import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  apakahPeserta,
  muatDetailPercakapan,
  muatRiwayat,
  type PesanChatItem,
} from "@/lib/pesan";
import { catatPeristiwaGrup } from "@/lib/pesan-kirim";
import { jagaApi, jsonGagal, jsonSukses } from "@/lib/pesan-api";
import {
  MAX_FILE_BYTES,
  sanitizeStoredFileName,
  sha256Hex,
  storeFileBlob,
  uploadCloudinaryAsset,
} from "@/lib/cloudinary-files";
import { randomUUID } from "node:crypto";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const detail = await muatDetailPercakapan(identity.userId, id);
  if (!detail) return jsonGagal(404, "Percakapan tidak ditemukan.", "tidak_ditemukan");

  const url = new URL(request.url);
  const sebelum = url.searchParams.get("sebelum");
  const cari = url.searchParams.get("cari");

  let riwayat: { pesan: PesanChatItem[]; kursor: string | null; adaLagi: boolean };
  if (cari) {
    riwayat = await cariPesan(identity.userId, id, cari);
  } else {
    riwayat = await muatRiwayat(identity.userId, id, { sebelum });
  }

  return jsonSukses({
    percakapan: detail,
    pesan: riwayat.pesan,
    kursor: riwayat.kursor,
    adaLagi: riwayat.adaLagi,
  });
}

/** Pencarian isi pesan dalam satu percakapan (hanya milik peserta). */
async function cariPesan(userId: string, percakapanId: string, kata: string) {
  const sql = getV9Sql();
  const q = `%${kata.slice(0, 100).replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const rows = rowsFromResult<{
    id: string; percakapan_id: string; pengirim_id: string; pengirim_nama: string;
    jenis: PesanChatItem["jenis"]; isi: string; dibuat_pada: string;
    diubah_pada: string | null; dihapus_pada: string | null; ditarik_pada: string | null;
    balas_ke_id: string | null;
  }>(await sql`
    SELECT m.id, m.thread_id AS percakapan_id, m.sender_id AS pengirim_id,
      COALESCE(person.full_name, akun.email) AS pengirim_nama,
      m.kind AS jenis, m.content AS isi, m.created_at::text AS dibuat_pada,
      m.edited_at::text AS diubah_pada, m.deleted_at::text AS dihapus_pada,
      m.withdrawn_at::text AS ditarik_pada, m.reply_to_id::text AS balas_ke_id
    FROM v9.messages AS m
    INNER JOIN v9.user_accounts AS akun ON akun.id = m.sender_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    WHERE m.thread_id = ${percakapanId}
      AND m.content ILIKE ${q} AND m.withdrawn_at IS NULL AND m.deleted_at IS NULL
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 30
  `);
  return {
    pesan: rows.map<PesanChatItem>((row) => ({
      id: row.id,
      percakapanId: row.percakapan_id,
      pengirimId: row.pengirim_id,
      pengirimNama: row.pengirim_nama,
      jenis: row.jenis,
      isi: row.isi,
      dibuatPada: new Date(row.dibuat_pada).toISOString(),
      diubahPada: row.diubah_pada ? new Date(row.diubah_pada).toISOString() : null,
      dihapus: Boolean(row.dihapus_pada),
      ditarik: Boolean(row.ditarik_pada),
      balasKe: null,
      lampiran: [],
      milikSaya: row.pengirim_id === userId,
      statusSaya: null,
      reaksi: [],
      dipin: false,
      teruskanDari: null,
    })),
    kursor: null,
    adaLagi: false,
  };
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) return jsonGagal(404, "Percakapan tidak ditemukan.");

  const perca = rowsFromResult<{ jenis: string }>(await sql`
    SELECT kind AS jenis FROM v9.messages_threads WHERE id = ${id} LIMIT 1
  `);
  const saya = rowsFromResult<{ peran: string }>(await sql`
    SELECT role AS peran FROM v9.messages_participants WHERE thread_id = ${id} AND user_id = ${identity.userId} LIMIT 1
  `);

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const judul = typeof form.get("judul") === "string" ? String(form.get("judul")).trim() : "";
    const foto = form.get("foto");
    if (perca[0]?.jenis !== "grup" || saya[0]?.peran !== "admin") {
      return jsonGagal(403, "Hanya admin grup yang dapat mengubah informasi grup.");
    }
    if (judul) {
      if (judul.length > 120) return jsonGagal(400, "Nama grup maksimal 120 karakter.");
      await sql`UPDATE v9.messages_threads SET title = ${judul}, updated_at = now() WHERE id = ${id}`;
      await catatPeristiwaGrup(id, identity.userId, `Nama grup diubah menjadi "${judul}".`);
    }
    if (foto && typeof foto === "object" && "arrayBuffer" in foto) {
      const bytes = Buffer.from(await foto.arrayBuffer());
      if (bytes.byteLength < 1 || bytes.byteLength > MAX_FILE_BYTES) {
        return jsonGagal(400, "Foto grup maksimal 3 MB.");
      }
      const mime = (foto as File).type || "image/jpeg";
      if (!mime.startsWith("image/")) return jsonGagal(400, "Foto grup harus berupa gambar.");
      const assetId = randomUUID();
      const namaBerkas = sanitizeStoredFileName((foto as File).name || `foto-grup-${assetId.slice(0, 8)}`) || `foto-grup-${assetId.slice(0, 8)}`;
      const cloudinary = await uploadCloudinaryAsset({
        bytes, fileName: namaBerkas, mimeType: mime,
        organizationId: identity.organizationId, assetId,
      });
      await sql`
        INSERT INTO v9.file_assets (
          id, organization_id, uploaded_by, category, scope_kind, scope_ref,
          file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
          cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
          cloudinary_version, cloudinary_format
        ) VALUES (
          ${assetId}::uuid, ${identity.organizationId}, ${identity.userId},
          'chat_foto_grup', 'organization', NULL,
          ${namaBerkas}, ${mime}, ${bytes.byteLength}, ${sha256Hex(bytes)},
          ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
          'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null}
        )
      `;
      if (cloudinary.asset_id === null) await storeFileBlob(assetId, bytes);
      await sql`UPDATE v9.messages_threads SET photo_asset_id = ${assetId}::uuid, updated_at = now() WHERE id = ${id}`;
      await catatPeristiwaGrup(id, identity.userId, "Foto grup diperbarui.");
    }
    return jsonSukses({ percakapan: await muatDetailPercakapan(identity.userId, id) });
  }

  let body: { judul?: string; arsip?: boolean; bisu?: boolean };
  try {
    body = await request.json();
  } catch {
    return jsonGagal(400, "Isi permintaan tidak valid.");
  }

  // Arsip / bisu — milik sendiri, berlaku untuk semua jenis percakapan.
  if (typeof body.arsip === "boolean" || typeof body.bisu === "boolean") {
    await sql`
      UPDATE v9.messages_participants SET
        archived_at = CASE WHEN ${body.arsip === true} THEN COALESCE(archived_at, now())
                          WHEN ${body.arsip === false} THEN NULL ELSE archived_at END,
        muted_at = CASE WHEN ${body.bisu === true} THEN COALESCE(muted_at, now())
                         WHEN ${body.bisu === false} THEN NULL ELSE muted_at END
      WHERE thread_id = ${id} AND user_id = ${identity.userId}
    `;
    return jsonSukses({ percakapan: await muatDetailPercakapan(identity.userId, id) });
  }

  // Ubah judul grup — admin only.
  if (typeof body.judul === "string") {
    if (perca[0]?.jenis !== "grup" || saya[0]?.peran !== "admin") {
      return jsonGagal(403, "Hanya admin grup yang dapat mengubah informasi grup.");
    }
    const judul = body.judul.trim().slice(0, 120);
    if (!judul) return jsonGagal(400, "Nama grup wajib diisi.");
    await sql`UPDATE v9.messages_threads SET title = ${judul}, updated_at = now() WHERE id = ${id}`;
    await catatPeristiwaGrup(id, identity.userId, `Nama grup diubah menjadi "${judul}".`);
    return jsonSukses({ percakapan: await muatDetailPercakapan(identity.userId, id) });
  }

  return jsonGagal(400, "Tidak ada perubahan yang dikenal.");
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const penjaga = await jagaApi(request, { mutasi: true });
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, id, identity.userId))) return jsonGagal(404, "Percakapan tidak ditemukan.");

  const perca = rowsFromResult<{ jenis: string }>(await sql`
    SELECT kind AS jenis FROM v9.messages_threads WHERE id = ${id} LIMIT 1
  `);
  if (perca[0]?.jenis !== "grup") {
    // DM tidak dapat "dihapus" — cukup arsipkan (riwayat pihak lain tetap).
    return jsonGagal(400, "Percakapan pribadi tidak dapat ditinggalkan; arsipkan sebagai gantinya.");
  }

  const namaSaya = rowsFromResult<{ nama: string }>(await sql`
    SELECT COALESCE(person.full_name, akun.email) AS nama
    FROM v9.messages_participants AS p
    INNER JOIN v9.user_accounts AS akun ON akun.id = p.user_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    WHERE p.thread_id = ${id} AND p.user_id = ${identity.userId} LIMIT 1
  `);

  await sql`
    UPDATE v9.messages_participants SET left_at = now()
    WHERE thread_id = ${id} AND user_id = ${identity.userId}
  `;
  await catatPeristiwaGrup(id, identity.userId, `${namaSaya[0]?.nama ?? "Anggota"} keluar dari grup.`);

  // Admin terakhir keluar → serahkan ke admin aktif tertua (otomatis, tanpa grup tanpa admin).
  const adminTersisa = rowsFromResult<{ jumlah: number }>(await sql`
    SELECT count(*)::int AS jumlah FROM v9.messages_participants
    WHERE thread_id = ${id} AND role = 'admin' AND left_at IS NULL
  `);
  if (Number(adminTersisa[0]?.jumlah ?? 0) === 0) {
    await sql`
      UPDATE v9.messages_participants SET role = 'admin'
      WHERE id = (
        SELECT id FROM v9.messages_participants
        WHERE thread_id = ${id} AND left_at IS NULL
        ORDER BY joined_at ASC LIMIT 1
      )
    `;
  }
  return jsonSukses({ keluar: true });
}
