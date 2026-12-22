/**
 * Pengiriman pesan terpusat (aturan bisnis chat) — dipakai oleh API route
 * /api/pesan/[id]/kirim. Semua keputusan otorisasi diambil dari SESI, bukan
 * input klien. Kebijakan: docs/CHAT-PRIBADI-V9.2-2026-12-10.md §4–6.
 */
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { jawabAsisten, NAMA_ASISTEN } from "@/lib/asisten-srikandi";
import {
  adaBlokir,
  apakahPeserta,
  kunciPribadi,
  muatPreferensi,
  sudahMengikuti,
} from "@/lib/pesan";
import {
  MAX_FILE_BYTES,
  isAllowedFile,
  sanitizeStoredFileName,
  sha256Hex,
  storeFileBlob,
  uploadCloudinaryAsset,
  resourceTypeForMime,
} from "@/lib/cloudinary-files";

export interface LampiranKirim {
  nama: string;
  mime: string;
  bytes: Buffer;
}

export type HasilKirim =
  | { ok: true; pesanId: string; status: "aktif" | "permintaan" }
  | { ok: false; kode: "bukan_peserta" | "diblokir" | "ditolak" | "rate_limit" | "spam" | "kosong" | "lampiran" | "tidak_ditemukan"; pesan: string };

const BATAS_PESAN_PER_MENIT = 20;

/** Cari atau buat percakapan pribadi (idempoten, anti-duplikat via kunci_unik). */
export async function cariAtauBuatPribadi(userId: string, lawanId: string): Promise<string | null> {
  if (userId === lawanId) return null;
  const sql = getV9Sql();
  const kunci = kunciPribadi(userId, lawanId);
  const ada = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM pesan.percakapan WHERE kunci_unik = ${kunci} AND jenis = 'pribadi' LIMIT 1
  `);
  if (ada[0]) return ada[0].id;

  const dibuat = rowsFromResult<{ id: string }>(await sql`
    WITH updated AS (
      UPDATE pesan.percakapan SET diperbarui_pada = now()
      WHERE kunci_unik = ${kunci} AND jenis = 'pribadi'
      RETURNING id
    ), inserted AS (
      INSERT INTO pesan.percakapan (jenis, kunci_unik, dibuat_oleh)
      SELECT 'pribadi', ${kunci}, ${userId}
      WHERE NOT EXISTS (SELECT 1 FROM pesan.percakapan AS existing
        WHERE existing.kunci_unik = ${kunci} AND existing.jenis = 'pribadi')
      RETURNING id
    )
    SELECT id FROM updated UNION ALL SELECT id FROM inserted
  `);
  const percakapanId = dibuat[0]?.id ?? null;
  if (!percakapanId) {
    const lagi = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM pesan.percakapan WHERE kunci_unik = ${kunci} AND jenis = 'pribadi' LIMIT 1
    `);
    return lagi[0]?.id ?? null;
  }
  await sql`
    INSERT INTO pesan.peserta (percakapan_id, user_id, peran)
    SELECT v.percakapan_id, v.user_id, v.peran FROM (
      SELECT ${percakapanId}::uuid AS percakapan_id, ${userId}::uuid AS user_id, 'anggota'::text AS peran
      UNION ALL
      SELECT ${percakapanId}::uuid, ${lawanId}::uuid, 'anggota'
    ) AS v
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
      WHERE existing.percakapan_id = v.percakapan_id AND existing.user_id = v.user_id)
  `;
  return percakapanId;
}

/** Buat grup baru (judul + anggota). Pembuat menjadi admin pertama. */
export async function buatGrup(userId: string, judul: string, anggota: string[]): Promise<string | null> {
  const bersih = judul.trim().slice(0, 120);
  if (!bersih) return null;
  const sql = getV9Sql();
  const unik = [...new Set(anggota.filter((id) => id && id !== userId))].slice(0, 100);
  const dibuat = rowsFromResult<{ id: string }>(await sql`
    INSERT INTO pesan.percakapan (jenis, judul, dibuat_oleh)
    VALUES ('grup', ${bersih}, ${userId}) RETURNING id
  `);
  const percakapanId = dibuat[0]?.id;
  if (!percakapanId) return null;
  await sql`
    INSERT INTO pesan.peserta (percakapan_id, user_id, peran)
    SELECT ${percakapanId}::uuid, ${userId}::uuid, 'admin'
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
      WHERE existing.percakapan_id = ${percakapanId}::uuid AND existing.user_id = ${userId}::uuid)
  `;
  for (const anggotaId of unik) {
    await sql`
      INSERT INTO pesan.peserta (percakapan_id, user_id, peran)
      SELECT ${percakapanId}::uuid, ${anggotaId}::uuid, 'anggota'
      WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
        WHERE existing.percakapan_id = ${percakapanId}::uuid AND existing.user_id = ${anggotaId}::uuid)
    `;
  }
  await sql`
    INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi)
    VALUES (${percakapanId}, ${userId}, 'sistem', ${`Grup "${bersih}" dibuat`})
  `;
  await sql`UPDATE pesan.percakapan SET terakhir_pesan_pada = now() WHERE id = ${percakapanId}`;
  return percakapanId;
}

/**
 * Kirim pesan dengan seluruh aturan: peserta, blokir, izin permintaan pesan,
 * rate-limit, anti-spam, lampiran tervalidasi. Satu transaksi per pesan.
 */
/**
 * Sanitasi konten pesan (perlindungan XSS): teks dirender React (auto-escape),
 * namun karakter kontrol disembunyikan dan panjang dibatasi. Tanda kutip/tag
 * TIDAK di-escape agar teks asli pengguna tersimpan utuh; dilarang render HTML.
 */
export function sanitizeKonten(isi: string | null | undefined): string {
  return (isi ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 4000);
}

export async function kirimPesan(input: {
  userId: string;
  percakapanId: string;
  isi: string;
  jenis?: "teks" | "gambar" | "dokumen" | "suara";
  balasKeId?: string | null;
  lampiran?: LampiranKirim[];
  organizationId?: string;
}): Promise<HasilKirim> {
  const sql = getV9Sql();
  const isi = sanitizeKonten(input.isi);
  const lampiran = input.lampiran ?? [];
  if (!isi && lampiran.length === 0) return { ok: false, kode: "kosong", pesan: "Pesan masih kosong." };

  if (!(await apakahPeserta(sql, input.percakapanId, input.userId))) {
    return { ok: false, kode: "bukan_peserta", pesan: "Anda bukan peserta percakapan ini." };
  }

  const perca = rowsFromResult<{ jenis: "pribadi" | "grup"; kunci_unik: string | null }>(await sql`
    SELECT jenis, kunci_unik FROM pesan.percakapan WHERE id = ${input.percakapanId} LIMIT 1
  `);
  if (!perca[0]) return { ok: false, kode: "tidak_ditemukan", pesan: "Percakapan tidak ditemukan." };
  // Percakapan dengan Asisten Srikandi Buana (kunci_unik 'asisten:{userId}').
  const adlAsisten = (perca[0].kunci_unik ?? "").startsWith("asisten:");

  // Aturan percakapan pribadi: blokir, permintaan pesan, status permintaan.
  let status: "aktif" | "permintaan" = "aktif";
  if (perca[0].jenis === "pribadi" && !adlAsisten) {
    const pesertaRows = rowsFromResult<{ user_id: string }>(await sql`
      SELECT user_id::text FROM pesan.peserta
      WHERE percakapan_id = ${input.percakapanId} AND user_id <> ${input.userId} AND keluar_pada IS NULL
      LIMIT 1
    `);
    const lawanId = pesertaRows[0]?.user_id;
    if (!lawanId) return { ok: false, kode: "tidak_ditemukan", pesan: "Percakapan tidak ditemukan." };

    if (await adaBlokir(sql, input.userId, lawanId)) {
      return { ok: false, kode: "diblokir", pesan: "Pesan tidak dapat dikirim ke percakapan ini." };
    }

    const permintaan = rowsFromResult<{ status: string }>(await sql`
      SELECT status FROM pesan.permintaan
      WHERE percakapan_id = ${input.percakapanId}
      ORDER BY dibuat_pada DESC LIMIT 1
    `);
    const statusPermintaan = permintaan[0]?.status;

    if (statusPermintaan === "ditolak" || statusPermintaan === "diblokir") {
      return { ok: false, kode: "ditolak", pesan: "Pesan tidak dapat dikirim ke percakapan ini." };
    }

    if (!statusPermintaan || statusPermintaan === "menunggu") {
      const pref = await muatPreferensi(lawanId);
      const pesanBaruPertama = statusPermintaan === undefined;
      if (pref.izinPermintaanPesan === "tidak_ada" && pesanBaruPertama) {
        return { ok: false, kode: "ditolak", pesan: "Pengguna tidak menerima pesan baru." };
      }
      if (pref.izinPermintaanPesan === "diikuti" && !(await sudahMengikuti(sql, lawanId, input.userId)) && pesanBaruPertama) {
        return { ok: false, kode: "ditolak", pesan: "Pengguna hanya menerima pesan dari yang diikutinya." };
      }
      if (statusPermintaan === "menunggu") {
        status = "permintaan";
      } else {
        // DM pertama: langsung aktif bila penerima mengikuti pengirim; selain itu jadi permintaan.
        if (await sudahMengikuti(sql, lawanId, input.userId)) {
          await sql`
            INSERT INTO pesan.permintaan (percakapan_id, pengirim_id, penerima_id, status, diselesaikan_pada)
            VALUES (${input.percakapanId}, ${input.userId}, ${lawanId}, 'diterima', now())
          `;
        } else {
          await sql`
            INSERT INTO pesan.permintaan (percakapan_id, pengirim_id, penerima_id, status)
            VALUES (${input.percakapanId}, ${input.userId}, ${lawanId}, 'menunggu')
          `;
          status = "permintaan";
        }
      }
    }
  }

  // Rate-limit & anti-spam (server-side).
  const laju = rowsFromResult<{ jumlah: number }>(await sql`
    SELECT count(*)::int AS jumlah FROM pesan.pesan
    WHERE pengirim_id = ${input.userId} AND dibuat_pada > now() - interval '60 seconds'
  `);
  if (Number(laju[0]?.jumlah ?? 0) >= BATAS_PESAN_PER_MENIT) {
    return { ok: false, kode: "rate_limit", pesan: "Terlalu sering mengirim pesan. Tunggu sejenak." };
  }
  if (isi) {
    const kembar = rowsFromResult<{ ada: boolean }>(await sql`
      SELECT EXISTS (
        SELECT 1 FROM pesan.pesan
        WHERE pengirim_id = ${input.userId} AND percakapan_id = ${input.percakapanId}
          AND isi = ${isi} AND dibuat_pada > now() - interval '30 seconds'
      ) AS ada
    `);
    if (kembar[0]?.ada) return { ok: false, kode: "spam", pesan: "Pesan sama baru saja dikirim." };
  }

  // Validasi balasan.
  let balasKeId: string | null = null;
  if (input.balasKeId) {
    const balas = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM pesan.pesan WHERE id = ${input.balasKeId} AND percakapan_id = ${input.percakapanId} LIMIT 1
    `);
    balasKeId = balas[0]?.id ?? null;
  }

  // Validasi lampiran (jenis & ukuran) sebelum menyentuh penyimpanan.
  const MIME_BOLEH = /^(image\/|audio\/|application\/pdf$|text\/|application\/msword$|application\/vnd\.openxmlformats-officedocument|application\/vnd\.ms-excel$)/;
  for (const lamp of lampiran) {
    if (lamp.bytes.byteLength < 1 || lamp.bytes.byteLength > MAX_FILE_BYTES) {
      return { ok: false, kode: "lampiran", pesan: "Ukuran berkas maksimal 3 MB." };
    }
    if (!MIME_BOLEH.test(lamp.mime)) {
      return { ok: false, kode: "lampiran", pesan: "Jenis berkas tidak didukung." };
    }
  }

  const jenisPesan: "teks" | "gambar" | "dokumen" | "suara" =
    input.jenis === "suara"
      ? "suara"
      : lampiran.length > 0
        ? lampiran.every((l) => l.mime.startsWith("image/"))
          ? "gambar"
          : lampiran.every((l) => l.mime.startsWith("audio/"))
            ? "suara"
            : "dokumen"
        : input.jenis ?? "teks";

  const dibuat = rowsFromResult<{ id: string }>(await sql`
    INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi, balas_ke_id)
    VALUES (${input.percakapanId}, ${input.userId}, ${jenisPesan}, ${isi}, ${balasKeId})
    RETURNING id
  `);
  const pesanId = dibuat[0]?.id;
  if (!pesanId) return { ok: false, kode: "tidak_ditemukan", pesan: "Gagal menyimpan pesan." };

  await sql`
    INSERT INTO pesan.pembaca (pesan_id, user_id)
    SELECT ${pesanId}::uuid, ${input.userId}::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.pembaca AS existing
      WHERE existing.pesan_id = ${pesanId}::uuid AND existing.user_id = ${input.userId}::uuid)
  `;
  await sql`
    UPDATE pesan.percakapan SET terakhir_pesan_pada = now(), diperbarui_pada = now()
    WHERE id = ${input.percakapanId}
  `;

  // Simpan lampiran lewat layanan berkas existing (v9.file_assets).
  // Jangan pernah mengembalikan sukses jika berkas gagal dipersistenkan: pesan
  // tanpa lampiran yang tak terlihat oleh penerima tampak seperti berhasil terkirim.
  const stagedAssetIds: string[] = [];
  for (const lamp of lampiran) {
    const assetId = randomUUID();
    stagedAssetIds.push(assetId);
    try {
      const namaBerkas = sanitizeStoredFileName(lamp.nama) || `lampiran-${randomUUID().slice(0, 8)}`;
      const cloudinary = await uploadCloudinaryAsset({
        bytes: lamp.bytes,
        fileName: namaBerkas,
        mimeType: lamp.mime,
        organizationId: input.organizationId ?? "",
        assetId,
      });
      await sql`
        INSERT INTO v9.file_assets (
          id, organization_id, uploaded_by, category, scope_kind, scope_ref,
          file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
          cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
          cloudinary_version, cloudinary_format
        ) VALUES (
          ${assetId}::uuid, ${input.organizationId ?? null}, ${input.userId},
          'chat', 'self', NULL,
          ${namaBerkas}, ${lamp.mime}, ${lamp.bytes.byteLength}, ${sha256Hex(lamp.bytes)},
          ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
          'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null}
        )
      `;
      if (cloudinary.asset_id === null) {
        await storeFileBlob(assetId, lamp.bytes);
      }
      await sql`
        INSERT INTO pesan.lampiran (pesan_id, asset_id, nama_berkas, mime_type, ukuran)
        VALUES (${pesanId}, ${assetId}::uuid, ${namaBerkas}, ${lamp.mime}, ${lamp.bytes.byteLength})
      `;
    } catch (cause) {
      // Roll back the message and revoke any already-staged files. A failed
      // attachment must be reported as a failed send, never as a successful
      // text-only message that silently drops the file.
      try {
        await sql`DELETE FROM pesan.pesan WHERE id = ${pesanId}`;
      } catch {
        // Continue revoking file access even if message cleanup itself failed.
      }
      for (const stagedId of stagedAssetIds) {
        try {
          await sql`DELETE FROM pesan.lampiran WHERE pesan_id = ${pesanId} AND asset_id = ${stagedId}::uuid`;
          await sql`UPDATE v9.file_assets SET status = 'revoked' WHERE id = ${stagedId}::uuid`;
          await sql`DELETE FROM v9.file_blobs WHERE asset_id = ${stagedId}::uuid`;
        } catch {
          // Keep the API failure honest; inaccessible remnants can be reconciled separately.
        }
      }
      console.warn("[chat-attachment] Persistence failed", cause instanceof Error ? cause.name : "UnknownError");
      return { ok: false, kode: "lampiran", pesan: "Lampiran gagal disimpan. Pesan tidak terkirim; silakan coba lagi." };
    }
  }

  // Balasan otomatis Asisten Srikandi Buana — mesin lokal, tanpa API berbayar.
  if (adlAsisten) {
    const bot = rowsFromResult<{ id: string }>(await sql`
      SELECT id::text AS id FROM v9.user_accounts WHERE email = ${"asisten@srikandibuana.internal"} LIMIT 1
    `);
    const botId = bot[0]?.id;
    if (botId && input.userId !== botId) {
      const jawaban = jawabAsisten(isi || "bantuan").slice(0, 4000);
      const balas = rowsFromResult<{ id: string }>(await sql`
        INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi, balas_ke_id)
        VALUES (${input.percakapanId}, ${botId}, 'teks', ${jawaban}, ${pesanId})
        RETURNING id
      `);
      const balasId = balas[0]?.id;
      if (balasId) {
        await sql`
          INSERT INTO pesan.pembaca (pesan_id, user_id)
          SELECT ${balasId}::uuid, ${botId}::uuid
          WHERE NOT EXISTS (SELECT 1 FROM pesan.pembaca AS existing
            WHERE existing.pesan_id = ${balasId}::uuid AND existing.user_id = ${botId}::uuid)
        `;
      }
      await sql`
        UPDATE pesan.percakapan SET terakhir_pesan_pada = now(), diperbarui_pada = now()
        WHERE id = ${input.percakapanId}
      `;
    }
  }

  // Jadwalkan push setelah respons tanpa membuat client menunggu, tetapi biarkan platform menuntaskan pekerjaan.
  if (status === "aktif" && !adlAsisten) {
    after(async () => {
      try {
        const { kirimNotifikasi } = await import("@/lib/notifikasi");
        const penerima = rowsFromResult<{ user_id: string; pratinjau: boolean; jenis: string; boleh: boolean }>(await sql`
          SELECT
            p.user_id::text AS user_id,
            COALESCE(pref.pratinjau_pesan, true) AS pratinjau,
            c.jenis,
            CASE
              WHEN c.jenis = 'pribadi' THEN COALESCE(pref.notifikasi_pesan, true)
              WHEN c.jenis = 'komunitas' THEN COALESCE(pref.notifikasi_grup, true)
              ELSE COALESCE(pref.notifikasi_grup, true)
            END AS boleh
          FROM pesan.peserta AS p
          INNER JOIN pesan.percakapan AS c ON c.id = p.percakapan_id
          LEFT JOIN pesan.preferensi AS pref ON pref.user_id = p.user_id
          WHERE p.percakapan_id = ${input.percakapanId} AND p.user_id <> ${input.userId}
            AND p.keluar_pada IS NULL
        `);
        for (const orang of penerima) {
          if (!orang.boleh) continue;
          const { muatPreferensi } = await import("@/lib/pesan");
          const pref = await muatPreferensi(orang.user_id);
          const pratinjauIsi = pref.pratinjauPesan
            ? (isi || (lampiran.length ? "Mengirim lampiran" : "")).slice(0, 120)
            : "Anda menerima pesan baru.";
          // Pintu notifikasi_push global dimiliki kirimNotifikasi (web + mobile
          // konsisten, tercatat per kanal) — jenis pesan/grup dijaga di atas.
          await kirimNotifikasi({
            userId: orang.user_id,
            organizationId: input.organizationId,
            kind: "pesan.chat",
            judul: "Pesan baru · Srikandi Buana",
            isi: pratinjauIsi,
            url: `/app/pesan/${input.percakapanId}`,
            routeMobile: `/messages/${input.percakapanId}`,
          });
        }
      } catch { /* push tidak pernah menggagalkan pengiriman */ }
    });
  }
  return { ok: true, pesanId, status };
}

/** Notulen sistem (riwayat keanggotaan grup) — tanpa menyentuh isi pribadi. */
export async function catatPeristiwaGrup(percakapanId: string, pelakuId: string, teks: string): Promise<void> {
  const sql = getV9Sql();
  await sql`
    INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi)
    VALUES (${percakapanId}, ${pelakuId}, 'sistem', ${teks.slice(0, 4000)})
  `;
  await sql`UPDATE pesan.percakapan SET terakhir_pesan_pada = now() WHERE id = ${percakapanId}`;
}

export { isAllowedFile, MAX_FILE_BYTES };

// ===== Interaksi pesan: reaksi, sematan, arsip, penerusan =====

export const EMOJI_BOLEH = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

/** Set/hapus reaksi (satu emoji aktif per pengguna per pesan). */
export async function gantiReaksi(
  userId: string,
  percakapanId: string,
  pesanId: string,
  emoji: string | null,
): Promise<{ ok: boolean; pesan?: string }> {
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, percakapanId, userId))) return { ok: false, pesan: "Bukan peserta." };
  const ada = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM pesan.pesan WHERE id = ${pesanId} AND percakapan_id = ${percakapanId} LIMIT 1
  `);
  if (!ada[0]) return { ok: false, pesan: "Pesan tidak ditemukan." };
  if (emoji === null) {
    await sql`DELETE FROM pesan.reaksi WHERE pesan_id = ${pesanId} AND user_id = ${userId}`;
  } else {
    if (!(EMOJI_BOLEH as readonly string[]).includes(emoji)) return { ok: false, pesan: "Emoji tidak didukung." };
    await sql`
      WITH updated AS (
        UPDATE pesan.reaksi SET emoji = ${emoji}, dibuat_pada = now()
        WHERE pesan_id = ${pesanId} AND user_id = ${userId}
        RETURNING 1
      )
      INSERT INTO pesan.reaksi (pesan_id, user_id, emoji)
      SELECT ${pesanId}::uuid, ${userId}::uuid, ${emoji}
      WHERE NOT EXISTS (SELECT 1 FROM pesan.reaksi AS existing
        WHERE existing.pesan_id = ${pesanId}::uuid AND existing.user_id = ${userId}::uuid)
    `;
  }
  return { ok: true };
}

/** Sematkan pesan (baris pin di puncak percakapan; semua peserta melihat). */
export async function sematkanPesan(
  userId: string,
  percakapanId: string,
  pesanId: string,
): Promise<{ ok: boolean; pesan?: string }> {
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, percakapanId, userId))) return { ok: false, pesan: "Bukan peserta." };
  const ada = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM pesan.pesan WHERE id = ${pesanId} AND percakapan_id = ${percakapanId} AND ditarik_pada IS NULL LIMIT 1
  `);
  if (!ada[0]) return { ok: false, pesan: "Pesan tidak ditemukan." };
  // Satu sematan per percakapan — sematan lama dilepas otomatis.
  await sql`DELETE FROM pesan.pin WHERE percakapan_id = ${percakapanId}`;
  await sql`
    WITH updated AS (
      UPDATE pesan.pin SET dibuat_pada = now()
      WHERE pesan_id = ${pesanId}
      RETURNING 1
    )
    INSERT INTO pesan.pin (pesan_id, percakapan_id, oleh_id)
    SELECT ${pesanId}::uuid, ${percakapanId}::uuid, ${userId}::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.pin AS existing WHERE existing.pesan_id = ${pesanId}::uuid)
  `;
  return { ok: true };
}

/** Lepas sematan (pemasang atau admin grup/komunitas). */
export async function lepasSematan(
  userId: string,
  percakapanId: string,
  pesanId: string,
): Promise<{ ok: boolean; pesan?: string }> {
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, percakapanId, userId))) return { ok: false, pesan: "Bukan peserta." };
  const pin = rowsFromResult<{ oleh_id: string }>(await sql`
    SELECT oleh_id FROM pesan.pin WHERE pesan_id = ${pesanId} AND percakapan_id = ${percakapanId} LIMIT 1
  `);
  if (!pin[0]) return { ok: true };
  const peran = rowsFromResult<{ peran: string }>(await sql`
    SELECT peran FROM pesan.peserta WHERE percakapan_id = ${percakapanId} AND user_id = ${userId} LIMIT 1
  `);
  if (pin[0].oleh_id !== userId && peran[0]?.peran !== "admin") {
    return { ok: false, pesan: "Hanya pemasang atau admin yang dapat melepas sematan." };
  }
  await sql`DELETE FROM pesan.pin WHERE pesan_id = ${pesanId} AND percakapan_id = ${percakapanId}`;
  return { ok: true };
}

/** Arsip/batal arsip percakapan — preferensi pribadi (peserta.arsip_pada). */
export async function aturArsip(
  userId: string,
  percakapanId: string,
  arsip: boolean,
): Promise<{ ok: boolean; pesan?: string }> {
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, percakapanId, userId))) return { ok: false, pesan: "Bukan peserta." };
  if (arsip) {
    await sql`
      UPDATE pesan.peserta SET arsip_pada = now()
      WHERE percakapan_id = ${percakapanId} AND user_id = ${userId}
    `;
  } else {
    await sql`
      UPDATE pesan.peserta SET arsip_pada = NULL
      WHERE percakapan_id = ${percakapanId} AND user_id = ${userId}
    `;
  }
  return { ok: true };
}

/**
 * Teruskan pesan ke percakapan lain — konten disalin dengan jejak sumber
 * (teruskan_dari_nama mempertahankan nama pengirim asli).
 */
export async function teruskanPesan(
  userId: string,
  pesanId: string,
  dariPercakapanId: string,
  kePercakapanId: string,
): Promise<{ ok: boolean; kode?: string; pesan?: string; pesanBaruId?: string }> {
  const sql = getV9Sql();
  if (!(await apakahPeserta(sql, dariPercakapanId, userId))) return { ok: false, pesan: "Bukan peserta percakapan sumber." };
  if (!(await apakahPeserta(sql, kePercakapanId, userId))) return { ok: false, pesan: "Bukan peserta percakapan tujuan." };

  const asal = rowsFromResult<{
    id: string; isi: string; jenis: string; pengirim_nama: string; ditarik_pada: string | null;
  }>(await sql`
    SELECT m.id, m.isi, m.jenis, COALESCE(person.full_name, akun.email) AS pengirim_nama, m.ditarik_pada::text
    FROM pesan.pesan AS m
    INNER JOIN v9.user_accounts AS akun ON akun.id = m.pengirim_id
    LEFT JOIN v9.people AS person ON person.id = akun.person_id
    WHERE m.id = ${pesanId} AND m.percakapan_id = ${dariPercakapanId} LIMIT 1
  `);
  const sumber = asal[0];
  if (!sumber) return { ok: false, pesan: "Pesan sumber tidak ditemukan." };
  if (sumber.ditarik_pada) return { ok: false, pesan: "Pesan yang sudah ditarik tidak dapat diteruskan." };

  const namaSumber = sumber.pengirim_nama;
  const dibuat = rowsFromResult<{ id: string }>(await sql`
    INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi, teruskan_dari_id, teruskan_dari_nama)
    VALUES (${kePercakapanId}, ${userId}, ${sumber.jenis}, ${sumber.isi}, ${sumber.id}, ${namaSumber})
    RETURNING id
  `);
  const baruId = dibuat[0]?.id;
  if (!baruId) return { ok: false, pesan: "Gagal meneruskan pesan." };

  // Lampiran ikut dirujuk (aset sama, izin unduh mengikuti peserta percakapan tujuan).
  await sql`
    INSERT INTO pesan.lampiran (pesan_id, asset_id, nama_berkas, mime_type, ukuran)
    SELECT ${baruId}, l.asset_id, l.nama_berkas, l.mime_type, l.ukuran
    FROM pesan.lampiran AS l WHERE l.pesan_id = ${sumber.id}
      AND NOT EXISTS (SELECT 1 FROM pesan.lampiran AS existing
        WHERE existing.pesan_id = ${baruId} AND existing.asset_id = l.asset_id)
  `;
  await sql`UPDATE pesan.percakapan SET terakhir_pesan_pada = now() WHERE id = ${kePercakapanId}`;
  return { ok: true, pesanBaruId: baruId };
}

// ===== Grup komunitas (jenis 'komunitas' — hanya anggota komunitas) =====

/**
 * Cari atau buat grup percakapan komunitas (idempoten lewat kunci_unik
 * 'komunitas'). HANYA dibuat saat diminta anggota komunitas (lazy) — tidak
 * otomatis saat komunitas dibentuk. Keanggotaan disinkronkan dari
 * komunitas.anggota_komunitas setiap kali dibuka.
 */
export async function cariAtauBuatKomunitas(userId: string): Promise<
  { ok: true; percakapanId: string } | { ok: false; pesan: string }
> {
  const sql = getV9Sql();
  const anggota = rowsFromResult<{ peran: string }>(await sql`
    SELECT peran FROM komunitas.anggota_komunitas WHERE user_id = ${userId} LIMIT 1
  `);
  if (!anggota[0]) return { ok: false, pesan: "Hanya anggota komunitas yang dapat membuka grup ini." };

  const dibuat = rowsFromResult<{ id: string }>(await sql`
    WITH updated AS (
      UPDATE pesan.percakapan SET diperbarui_pada = now()
      WHERE kunci_unik = 'komunitas' AND jenis = 'komunitas'
      RETURNING id
    ), inserted AS (
      INSERT INTO pesan.percakapan (jenis, kunci_unik, judul, dibuat_oleh)
      SELECT 'komunitas', 'komunitas', 'Grup Komunitas', ${userId}
      WHERE NOT EXISTS (SELECT 1 FROM pesan.percakapan AS existing
        WHERE existing.kunci_unik = 'komunitas' AND existing.jenis = 'komunitas')
      RETURNING id
    )
    SELECT id FROM updated UNION ALL SELECT id FROM inserted
  `);
  const percakapanId = dibuat[0]?.id;
  if (!percakapanId) {
    const lagi = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM pesan.percakapan WHERE kunci_unik = 'komunitas' AND jenis = 'komunitas' LIMIT 1
    `);
    if (!lagi[0]) return { ok: false, pesan: "Gagal menyiapkan grup komunitas." };
    await sinkronAnggotaKomunitas(lagi[0].id);
    return { ok: true, percakapanId: lagi[0].id };
  }
  await sinkronAnggotaKomunitas(percakapanId);
  return { ok: true, percakapanId };
}

/** Sinkronkan anggota grup komunitas dengan keanggotaan komunitas terkini. */
export async function sinkronAnggotaKomunitas(percakapanId: string): Promise<void> {
  const sql = getV9Sql();
  await sql`
    WITH updated AS (
      UPDATE pesan.peserta AS p SET keluar_pada = NULL
      FROM komunitas.anggota_komunitas AS ak
      WHERE p.percakapan_id = ${percakapanId}::uuid AND p.user_id = ak.user_id
      RETURNING 1
    )
    INSERT INTO pesan.peserta (percakapan_id, user_id, peran)
    SELECT ${percakapanId}::uuid, ak.user_id, CASE WHEN ak.peran = 'pengelola' THEN 'admin' ELSE 'anggota' END
    FROM komunitas.anggota_komunitas AS ak
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS p
      WHERE p.percakapan_id = ${percakapanId}::uuid AND p.user_id = ak.user_id)
  `;
  await sql`
    UPDATE pesan.peserta AS p SET keluar_pada = now()
    WHERE p.percakapan_id = ${percakapanId} AND p.keluar_pada IS NULL
      AND NOT EXISTS (SELECT 1 FROM komunitas.anggota_komunitas AS ak WHERE ak.user_id = p.user_id)
  `;
}
