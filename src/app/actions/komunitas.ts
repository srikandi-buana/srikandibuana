"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, getIdentity } from "@/lib/session";
import { getCurrentForumUser, buatSlugTopik, peranBolehModerasi } from "@/lib/community-forum";
import {
  MAX_FILE_BYTES, isAllowedFile, sanitizeStoredFileName,
  storeFileBlob, uploadCloudinaryAsset, verifyFileSignature, sha256Hex,
} from "@/lib/cloudinary-files";

export interface KomunitasActionState {
  ok: boolean;
  message: string;
  diikuti?: boolean;
}

const AWAL: KomunitasActionState = { ok: false, message: "" };

function bersih(value: FormDataEntryValue | null, min: number, max: number): string {
  const text = String(value ?? "").trim();
  return text.length >= min && text.length <= max ? text : "";
}

/**
 * Terbitkan kabar singkat (status) ke feed komunitas — disimpan sebagai
 * topik berjenis 'status' pada kategori Kabar Aggota, sehingga suka,
 * komentar, moderasi, dan riwayat memakai primitif komunitas yang sama.
 */
export async function buatKabar(_prev: KomunitasActionState, formData: FormData): Promise<KomunitasActionState> {
  const user = await getCurrentForumUser();
  if (!user) redirect("/masuk");
  const isi = bersih(formData.get("isi"), 1, 2000);
  if (!isi) {
    return { ...AWAL, message: "Kabar minimal 1 karakter dan maksimal 2.000 karakter." };
  }
  const judul = isi.replace(/\s+/g, " ").slice(0, 80);

  // ── Lampiran (2026-12-09): tautan (maks 1), foto (maks 4), dokumen (maks 2).
  const tautanRaw = String(formData.get("tautan") ?? "").trim().slice(0, 500);
  let tautanUrl = "";
  let tautanHost = "";
  if (tautanRaw) {
    try {
      const parsed = new URL(tautanRaw);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        tautanUrl = parsed.toString();
        tautanHost = parsed.hostname.replace(/^www\./, "");
      }
    } catch {
      return { ...AWAL, message: "Tautan belum valid. Sertakan alamat lengkap, misalnya https://contoh.org/artikel." };
    }
    if (!tautanUrl) {
      return { ...AWAL, message: "Tautan harus berupa alamat web http atau https." };
    }
  }
  const fotoFiles = formData.getAll("foto").filter((f): f is File => f instanceof File && f.size > 0);
  const dokumenFiles = formData.getAll("dokumen").filter((f): f is File => f instanceof File && f.size > 0);
  if (fotoFiles.length > 4) {
    return { ...AWAL, message: "Maksimal 4 foto dalam satu kabar." };
  }
  if (dokumenFiles.length > 2) {
    return { ...AWAL, message: "Maksimal 2 dokumen dalam satu kabar." };
  }
  const FOTO_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
  const DOKUMEN_MIMES = new Set([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ]);
  for (const file of fotoFiles) {
    if (!FOTO_MIMES.has(file.type) || file.size > MAX_FILE_BYTES) {
      return { ...AWAL, message: "Foto harus berformat JPEG, PNG, atau WebP (maksimal 3 MiB per berkas)." };
    }
  }
  for (const file of dokumenFiles) {
    if (!DOKUMEN_MIMES.has(file.type) || !isAllowedFile(file)) {
      return { ...AWAL, message: "Dokumen harus berformat PDF, DOCX, XLSX, atau PPTX (maksimal 3 MiB per berkas)." };
    }
  }
  // Verifikasi tanda tangan berkas sebelum menerbitkan apa pun.
  type BerkasSiap = { jenis: "foto" | "dokumen"; file: File; bytes: Buffer };
  let berkasSiap: BerkasSiap[] = [];
  try {
    berkasSiap = [
      ...fotoFiles.map((file) => ({ jenis: "foto" as const, file, bytes: undefined as unknown as Buffer })),
      ...dokumenFiles.map((file) => ({ jenis: "dokumen" as const, file, bytes: undefined as unknown as Buffer })),
    ];
    for (const item of berkasSiap) {
      item.bytes = await verifyFileSignature(item.file);
    }
  } catch {
    return { ...AWAL, message: "Ada berkas yang tidak dapat diverifikasi. Silakan ganti berkas lain." };
  }

  const sql = getV9Sql();
  try {
    const kategoriRows = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM v9.forum_categories WHERE slug = 'kabar-anggota' LIMIT 1
    `);
    const kategori = kategoriRows[0];
    if (!kategori) {
      return { ...AWAL, message: "Kategori Kabar Anggota belum tersedia." };
    }
    const slug = buatSlugTopik(judul) + "-" + Math.random().toString(36).slice(2, 6);
    // Kendali laju per penulis: sama dengan topik (jeda 30 detik).
    await sql`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.topik:' || ${user.userId}::text))
      ), recent AS (
        SELECT 1 FROM v9.forum_topics
        WHERE author_id = ${user.userId} AND created_at > now() - interval '30 seconds'
        LIMIT 1
      )
      INSERT INTO v9.forum_topics (category_id, author_id, slug, title, content, kind)
      SELECT ${kategori.id}, ${user.userId}, ${slug}, ${judul}, ${isi}, 'status'
      WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
    `;
    const cek = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM v9.forum_topics WHERE slug = ${slug} LIMIT 1
    `);
    if (!cek[0]) {
      return { ...AWAL, message: "Tunggu sejenak sebelum membuat topik berikutnya." };
    }
    const topikId = cek[0].id;

    // ── Simpan lampiran (kegagalan satu lampiran tidak menggagalkan kabar).
    let urutan = 0;
    if (tautanUrl) {
      await sql`
        INSERT INTO v9.forum_attachments (topic_id, kind, title, url, sort_order)
        VALUES (${topikId}::uuid, 'tautan', ${tautanHost || tautanUrl}, ${tautanUrl}, ${urutan})
      `;
      urutan += 1;
    }
    const identity = await getIdentity();
    for (const item of berkasSiap) {
      try {
        const assetId = randomUUID();
        const namaBerkas = sanitizeStoredFileName(item.file.name) || `${item.jenis}-${assetId.slice(0, 8)}`;
        const cloudinary = await uploadCloudinaryAsset({
          bytes: item.bytes,
          fileName: namaBerkas,
          mimeType: item.file.type,
          organizationId: identity?.organizationId ?? "",
          assetId,
        });
        await sql`
          INSERT INTO v9.file_assets (
            id, organization_id, uploaded_by, category, scope_kind, scope_ref,
            file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
            cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
            cloudinary_version, cloudinary_format
          )
          VALUES (
            ${assetId}::uuid, ${identity?.organizationId ?? null}, ${user.userId},
            ${item.jenis === "foto" ? "kabar_foto" : "kabar_dokumen"}, 'organization', NULL,
            ${namaBerkas}, ${item.file.type}, ${item.bytes.byteLength}, ${sha256Hex(item.bytes)},
            ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
            'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null}
          )
        `;
        if (cloudinary.asset_id === null) {
          await storeFileBlob(assetId, item.bytes);
        }
        await sql`
          INSERT INTO v9.forum_attachments (topic_id, kind, asset_id, title, sort_order)
          VALUES (${topikId}::uuid, ${item.jenis}, ${assetId}::uuid, ${namaBerkas}, ${urutan})
        `;
        urutan += 1;
      } catch {
        /* lampiran yang gagal dilewati — kabar tetap terbit */
      }
    }

    revalidatePath("/app/beranda");
    revalidatePath("/app/komunitas");
    revalidatePath("/app/profil");
    return { ok: true, message: "Kabar Anda sudah tayang di feed komunitas." };
  } catch {
    return { ...AWAL, message: "Kabar belum dapat diterbitkan. Coba kembali beberapa saat lagi." };
  }
}

/** Ikuti / berhenti mengikuti komunitas (kategori), dengan status hasil yang terlihat. */
export async function toggleIkutiKategori(
  previousOrFormData: KomunitasActionState | FormData,
  suppliedFormData?: FormData,
): Promise<KomunitasActionState> {
  const previous = suppliedFormData ? previousOrFormData as KomunitasActionState : AWAL;
  const formData = suppliedFormData ?? previousOrFormData as FormData;
  const user = await getCurrentForumUser();
  if (!user) redirect("/masuk");
  const kategoriSlug = bersih(formData.get("kategori"), 2, 80);
  const mengikutiField = formData.get("ikuti");
  if (!kategoriSlug) return { ok: false, message: "Komunitas tidak valid.", diikuti: previous.diikuti };

  try {
    const sql = getV9Sql();
    const target = rowsFromResult<{ id: string; nama: string }>(await sql`
      SELECT id::text AS id, name AS nama FROM v9.forum_categories WHERE slug = ${kategoriSlug} LIMIT 1
    `)[0];
    if (!target) return { ok: false, message: "Komunitas tidak ditemukan.", diikuti: previous.diikuti };

    const current = rowsFromResult<{ diikuti: boolean }>(await sql`
      SELECT EXISTS (
        SELECT 1 FROM v9.community_category_follows
        WHERE user_id = ${user.userId} AND category_id = ${target.id}::uuid
      ) AS diikuti
    `)[0];
    const sebelumnya = Boolean(current?.diikuti);
    const diikuti = mengikutiField === null ? !sebelumnya : mengikutiField === "true";

    if (diikuti && !sebelumnya) {
      await sql`
        INSERT INTO v9.community_category_follows (user_id, category_id)
        SELECT ${user.userId}, ${target.id}::uuid
        WHERE NOT EXISTS (SELECT 1 FROM v9.community_category_follows AS existing WHERE existing.user_id = ${user.userId} AND existing.category_id = ${target.id}::uuid)
      `;
    } else if (!diikuti && sebelumnya) {
      await sql`
        DELETE FROM v9.community_category_follows
        WHERE user_id = ${user.userId} AND category_id = ${target.id}::uuid
      `;
    }

    if (diikuti !== sebelumnya) {
      await sql`
        INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id, target_label)
        VALUES (
          ${user.userId}, ${diikuti ? "ikuti_kategori" : "berhenti_ikuti_kategori"},
          'kategori', ${target.id}::uuid, ${target.nama}
        )
      `;
    }

    revalidatePath("/app/komunitas");
    revalidatePath("/app/beranda");
    revalidatePath("/forum");
    return { ok: true, diikuti, message: diikuti ? "Komunitas ditambahkan ke daftar ikuti." : "Komunitas dihapus dari daftar ikuti." };
  } catch {
    return { ok: false, diikuti: previous.diikuti, message: "Status ikuti belum tersimpan. Coba lagi." };
  }
}


/** Sunting kabar milik sendiri — penulis boleh mengedit dan menyimpan
 *  kontennya sendiri (keputusan pengguna 2026-12-09). Judul ikut mengikuti
 *  isi (pola kabar), lampiran tidak disentuh. */
export async function ubahKabar(_prev: KomunitasActionState, formData: FormData): Promise<KomunitasActionState> {
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  const topikId = bersih(formData.get("topik_id"), 4, 40);
  const isi = bersih(formData.get("isi"), 1, 2000);
  if (!topikId || !isi) {
    return { ...AWAL, message: "Isi kabar wajib diisi." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      UPDATE v9.forum_topics
      SET content = ${isi}, title = ${isi.slice(0, 80)}, updated_at = now()
      WHERE id = ${topikId}::uuid AND author_id = ${user.userId}
        AND kind = 'status' AND status <> 'dihapus'
      RETURNING id
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menyunting kabar ini." };
    }
    revalidatePath("/app/beranda");
    revalidatePath("/app/komunitas");
    revalidatePath("/app/profil");
    return { ok: true, message: "Kabar diperbarui." };
  } catch {
    return { ...AWAL, message: "Kabar belum tersimpan. Silakan coba lagi." };
  }
}

/** Hapus kabar milik sendiri (status 'dihapus') — permanen dari feed. */
export async function hapusKabar(_prev: KomunitasActionState, formData: FormData): Promise<KomunitasActionState> {
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  const topikId = bersih(formData.get("topik_id"), 4, 40);
  if (!topikId) {
    return { ...AWAL, message: "Kabar tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE v9.forum_topics SET status = 'dihapus', updated_at = now()
        WHERE id = ${topikId}::uuid AND author_id = ${user.userId}
          AND kind = 'status' AND status <> 'dihapus'
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${user.userId}, 'komunitas.kabar.dihapus_penulis', 'komunitas_topik', id::text, '{"status":"dihapus"}'::jsonb
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menghapus kabar ini." };
    }
    revalidatePath("/app/beranda");
    revalidatePath("/app/komunitas");
    revalidatePath("/app/profil");
    return { ok: true, message: "Kabar dihapus." };
  } catch {
    return { ...AWAL, message: "Kabar belum terhapus. Silakan coba lagi." };
  }
}

/** Ikuti / berhenti mengikuti pengguna lain, terpisah dari keanggotaan. */
export async function toggleIkutiPengguna(
  previousOrFormData: KomunitasActionState | FormData,
  suppliedFormData?: FormData,
): Promise<KomunitasActionState> {
  const previous = suppliedFormData ? previousOrFormData as KomunitasActionState : AWAL;
  const formData = suppliedFormData ?? previousOrFormData as FormData;
  const user = await getCurrentForumUser();
  if (!user) redirect("/masuk");
  const diikutiId = bersih(formData.get("diikuti_id"), 4, 40);
  const mengikutiField = formData.get("ikuti");
  if (!diikutiId || !/^[0-9a-f-]{36}$/i.test(diikutiId) || diikutiId === user.userId) {
    return { ok: false, diikuti: previous.diikuti, message: "Akun yang dipilih tidak valid." };
  }

  try {
    const sql = getV9Sql();
    const target = rowsFromResult<{ nama: string }>(await sql`
      SELECT COALESCE(p.full_name, '') AS nama
      FROM v9.user_accounts u
      LEFT JOIN v9.people p ON p.id = u.person_id
      WHERE u.id = ${diikutiId}::uuid
      LIMIT 1
    `)[0];
    if (!target) return { ok: false, diikuti: previous.diikuti, message: "Pengguna tidak ditemukan." };

    const current = rowsFromResult<{ diikuti: boolean }>(await sql`
      SELECT EXISTS (
        SELECT 1 FROM v9.community_user_follows
        WHERE follower_id = ${user.userId} AND followed_id = ${diikutiId}::uuid
      ) AS diikuti
    `)[0];
    const sebelumnya = Boolean(current?.diikuti);
    const diikuti = mengikutiField === null ? !sebelumnya : mengikutiField === "true";

    if (diikuti && !sebelumnya) {
      // Preferensi "Siapa yang dapat mengikuti saya" tetap dihormati.
      const { muatPreferensi } = await import("@/lib/pesan");
      const prefPemilik = await muatPreferensi(diikutiId);
      if (prefPemilik.izinPengikut === "tidak_ada") {
        return { ok: false, diikuti: previous.diikuti, message: "Pengguna ini tidak menerima pengikut baru." };
      }
      await sql`
        INSERT INTO v9.community_user_follows (follower_id, followed_id)
        SELECT ${user.userId}, ${diikutiId}::uuid
        WHERE NOT EXISTS (SELECT 1 FROM v9.community_user_follows AS existing WHERE existing.follower_id = ${user.userId} AND existing.followed_id = ${diikutiId}::uuid)
      `;
    } else if (!diikuti && sebelumnya) {
      await sql`
        DELETE FROM v9.community_user_follows
        WHERE follower_id = ${user.userId} AND followed_id = ${diikutiId}::uuid
      `;
    }

    if (diikuti !== sebelumnya) {
      await sql`
        INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id, target_label)
        VALUES (
          ${user.userId}, ${diikuti ? "ikuti_pengguna" : "berhenti_ikuti_pengguna"},
          'pengguna', ${diikutiId}::uuid, ${target.nama}
        )
      `;
    }

    revalidatePath("/app/daftar-anggota");
    revalidatePath("/app/aktivitas");
    revalidatePath("/app/profil");
    return { ok: true, diikuti, message: diikuti ? "Anda mulai mengikuti pengguna ini." : "Anda berhenti mengikuti pengguna ini." };
  } catch {
    return { ok: false, diikuti: previous.diikuti, message: "Status ikuti belum tersimpan. Coba lagi." };
  }
}
/** Favorit profil — penanda pribadi pada profil pengguna lain; terpisah dari
 *  follow (ikuti_pengguna) dan dari keanggotaan. */
export async function toggleFavoritProfil(formData: FormData): Promise<void> {
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  const targetId = bersih(formData.get("target_id"), 4, 40);
  if (!targetId || targetId === user.userId) return;
  const sql = getV9Sql();
  try {
    const existing = rowsFromResult<{ pemilik_id: string }>(await sql`
      SELECT owner_id AS pemilik_id FROM v9.community_profile_favorites
      WHERE owner_id = ${user.userId} AND target_id = ${targetId}::uuid
    `);
    if (existing[0]) {
      await sql`
        DELETE FROM v9.community_profile_favorites
        WHERE owner_id = ${user.userId} AND target_id = ${targetId}::uuid
      `;
    } else {
      await sql`
        INSERT INTO v9.community_profile_favorites (owner_id, target_id)
        SELECT ${user.userId}, ${targetId}::uuid
        WHERE NOT EXISTS (SELECT 1 FROM v9.community_profile_favorites AS existing WHERE existing.owner_id = ${user.userId} AND existing.target_id = ${targetId}::uuid)
      `;
    }
    const aksiRiwayat = existing[0] ? "hapus_favorit_profil" : "favorit_profil";
    await sql`
      INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id, target_label)
      SELECT ${user.userId}, ${aksiRiwayat}, 'pengguna', ${targetId}::uuid,
        COALESCE((SELECT p.full_name FROM v9.user_accounts u
          INNER JOIN v9.people p ON p.id = u.person_id WHERE u.id = ${targetId}::uuid), '')
    `;
    revalidatePath("/app/daftar-anggota");
  } catch {
    /* diam — halaman tetap tampil */
  }
}

const ALASAN_LAPORAN = ["spam_penipuan", "konten_tidak_pantas", "pemalsuan_identitas", "pelecehan", "lainnya"];

/** Laporkan akun pengguna lain → v9.community_account_reports — satu laporan terbuka
 *  per pasangan; pengurus yang menindaklanjuti. */
export async function laporkanAkun(_prev: KomunitasActionState, formData: FormData): Promise<KomunitasActionState> {
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  const terlaporId = bersih(formData.get("terlapor_id"), 4, 40);
  const alasan = bersih(formData.get("alasan"), 3, 40);
  const detail = String(formData.get("detail") ?? "").trim().slice(0, 500);
  if (!terlaporId || terlaporId === user.userId) {
    return { ...AWAL, message: "Tidak dapat melaporkan akun sendiri." };
  }
  if (!ALASAN_LAPORAN.includes(alasan)) {
    return { ...AWAL, message: "Laporan belum lengkap." };
  }
  const sql = getV9Sql();
  try {
    // Kendali laju per pelapor (jeda 30 detik) + satu laporan terbuka per sasaran.
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.laporan_akun:' || ${user.userId}::text))
      ), recent AS (
        SELECT 1 FROM v9.community_account_reports
        WHERE reporter_id = ${user.userId} AND created_at > now() - interval '30 seconds'
        LIMIT 1
      ), inserted AS (
        INSERT INTO v9.community_account_reports (reporter_id, reported_id, reason, detail)
        SELECT ${user.userId}, ${terlaporId}::uuid, ${alasan}, ${detail}
        WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
          AND NOT EXISTS (SELECT 1 FROM v9.community_account_reports AS existing
            WHERE existing.reporter_id = ${user.userId} AND existing.reported_id = ${terlaporId}::uuid
              AND existing.status <> 'selesai')
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${user.userId}, 'komunitas.laporan_akun.dibuat', 'komunitas_laporan_akun', id::text,
          jsonb_build_object('alasan', ${alasan}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      const ada = rowsFromResult<{ id: string }>(await sql`
        SELECT id FROM v9.community_account_reports
        WHERE reporter_id = ${user.userId} AND reported_id = ${terlaporId}::uuid AND status <> 'selesai'
        LIMIT 1
      `);
      return { ...AWAL, message: ada[0]
        ? "Laporan Anda untuk akun ini sudah terkirim dan sedang ditanggani."
        : "Tunggu sejenak sebelum mengirim laporan berikutnya." };
    }
    await sql`
      INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id, target_label)
      SELECT ${user.userId}, 'lapor_akun', 'akun', ${terlaporId}::uuid,
        COALESCE((SELECT p.full_name FROM v9.user_accounts u
          INNER JOIN v9.people p ON p.id = u.person_id WHERE u.id = ${terlaporId}::uuid), '')
    `;
    revalidatePath("/app/pengurus/laporan-akun");
    return { ok: true, message: "Laporan terkirim. Pengurus akan menindaklanjuti." };
  } catch {
    return { ...AWAL, message: "Laporan belum terkirim. Silakan coba lagi." };
  }
}

/** Tindak laporan akun — hanya pengurus moderasi; pelapor tidak boleh meninjau
 *  laporannya sendiri (mengikuti aturan tindakLaporan forum). */
export async function tindakLaporanAkun(_prev: KomunitasActionState, formData: FormData): Promise<KomunitasActionState> {
  const user = await getCurrentForumUser();
  const identity = await getIdentity();
  const boleh = Boolean(user && ((identity && can(identity, "member:community:moderate")) || peranBolehModerasi(user.peran)));
  if (!user || !boleh) {
    return { ...AWAL, message: "Hanya pengurus yang dapat menindak laporan." };
  }
  const laporanId = bersih(formData.get("laporan_id"), 4, 40);
  const status = bersih(formData.get("status"), 4, 20);
  if (!laporanId || !["diproses", "selesai"].includes(status)) {
    return { ...AWAL, message: "Tindakan tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE v9.community_account_reports SET status = ${status}, handled_at = now(), handled_by = ${user.userId}
        WHERE id = ${laporanId}::uuid AND status <> 'selesai' AND reporter_id <> ${user.userId}
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${user.userId}, 'komunitas.laporan_akun.ditindak', 'komunitas_laporan_akun', id::text,
          jsonb_build_object('status', ${status}::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Laporan tidak dapat ditindak (mungkin sudah selesai atau milik Anda)." };
    }
    revalidatePath("/app/pengurus/laporan-akun");
    return { ok: true, message: status === "selesai" ? "Laporan ditandai selesai." : "Laporan sedang diproses." };
  } catch {
    return { ...AWAL, message: "Keputusan belum tersimpan. Silakan coba lagi." };
  }
}

export interface HasilSosialMassal {
  ok: boolean;
  message: string;
  dihapus: number;
}

/**
 * Hapus massal hubungan sosial pribadi (ikuti pengguna/komunitas, favorit
 * profil) dari Pengaturan → 08. Sosial. Setiap penghapusan dicatat pada
 * riwayat sosial; data akun lain tidak tersentuh.
 */
export async function hapusHubunganSosialMassal(input: { target?: unknown }): Promise<HasilSosialMassal> {
  const user = await getCurrentForumUser();
  if (!user) redirect("/masuk");
  const mentah = Array.isArray(input?.target) ? input.target.slice(0, 200) : [];
  const ikuti: string[] = [];
  const favorit: string[] = [];
  const kategori: string[] = [];
  for (const butir of mentah) {
    const [jenis, targetId] = String(butir ?? "").split(":");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId ?? "")) continue;
    if (jenis === "ikuti" && ikuti.length < 200) ikuti.push(targetId);
    else if (jenis === "favorit" && favorit.length < 200) favorit.push(targetId);
    else if (jenis === "kategori" && kategori.length < 200) kategori.push(targetId);
  }
  if (!ikuti.length && !favorit.length && !kategori.length) {
    return { ok: false, message: "Belum ada hubungan sosial yang dipilih.", dihapus: 0 };
  }
  const sql = getV9Sql();
  let dihapus = 0;
  try {
    if (ikuti.length) {
      const rows = rowsFromResult<{ n: number }>(await sql`
        WITH dihapus AS (
          DELETE FROM v9.community_user_follows
          WHERE follower_id = ${user.userId} AND followed_id = ANY(${ikuti}::uuid[])
          RETURNING followed_id AS target_id
        ), riwayat AS (
          INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id, target_label)
          SELECT ${user.userId}, 'berhenti_ikuti_pengguna', 'pengguna', d.target_id,
            COALESCE((SELECT p.full_name FROM v9.user_accounts u
              INNER JOIN v9.people p ON p.id = u.person_id WHERE u.id = d.target_id), '')
          FROM dihapus d
          RETURNING id
        )
        SELECT count(*)::int AS n FROM dihapus
      `);
      dihapus += rows[0]?.n ?? 0;
    }
    if (favorit.length) {
      const rows = rowsFromResult<{ n: number }>(await sql`
        WITH dihapus AS (
          DELETE FROM v9.community_profile_favorites
          WHERE owner_id = ${user.userId} AND target_id = ANY(${favorit}::uuid[])
          RETURNING target_id
        ), riwayat AS (
          INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id, target_label)
          SELECT ${user.userId}, 'hapus_favorit_profil', 'pengguna', d.target_id,
            COALESCE((SELECT p.full_name FROM v9.user_accounts u
              INNER JOIN v9.people p ON p.id = u.person_id WHERE u.id = d.target_id), '')
          FROM dihapus d
          RETURNING id
        )
        SELECT count(*)::int AS n FROM dihapus
      `);
      dihapus += rows[0]?.n ?? 0;
    }
    if (kategori.length) {
      const rows = rowsFromResult<{ n: number }>(await sql`
        WITH dihapus AS (
          DELETE FROM v9.community_category_follows
          WHERE user_id = ${user.userId} AND category_id = ANY(${kategori}::uuid[])
          RETURNING category_id AS target_id
        ), riwayat AS (
          INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id, target_label)
          SELECT ${user.userId}, 'berhenti_ikuti_kategori', 'kategori', d.target_id,
            COALESCE((SELECT k.name FROM v9.forum_categories k WHERE k.id = d.target_id), '')
          FROM dihapus d
          RETURNING id
        )
        SELECT count(*)::int AS n FROM dihapus
      `);
      dihapus += rows[0]?.n ?? 0;
    }
    revalidatePath("/app/pengaturan");
    revalidatePath("/app/daftar-anggota");
    revalidatePath("/app/riwayat");
    return {
      ok: true,
      message: `${dihapus} hubungan sosial dihapus dari daftar Anda dan tercatat di riwayat.`,
      dihapus,
    };
  } catch (reason) {
    const name = reason instanceof Error ? reason.name : "UnknownError";
    console.warn("[komunitas] mass social removal failed", name);
    return { ok: false, message: "Penghapusan belum berhasil. Periksa koneksi lalu coba kembali.", dihapus: 0 };
  }
}
