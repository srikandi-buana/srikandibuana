"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity, can } from "@/lib/session";
import {
  buatSlugTopik, ensureAnggotaKomunitas, getCurrentForumUser, peranBolehModerasi,
  type ForumUser,
} from "@/lib/community-forum";

/**
 * Aksi forum tunggal (docs/ARSITEKTUR-KOMUNITAS.md §7 — penyatuan forum,
 * migrasi 0069). Satu pintu masuk: Kontributor (KMT-) → Anggota Komunitas →
 * boleh berdiskusi. Kebijakan moderasi: post-moderation — konten langsung
 * terbit, pengurus dapat menolak/menyembunyikan dengan catatan, penulis
 * dapat menyunting dan menarik konten miliknya sendiri.
 */

export interface ForumActionState {
  ok: boolean;
  message: string;
}

const AWAL: ForumActionState = { ok: false, message: "" };

function bersih(text: unknown, min: number, max: number): string {
  const value = String(text ?? "").trim().slice(0, max);
  return value.length >= min ? value : "";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALASAN_LAPORAN: Record<string, string> = {
  spam: "Spam",
  pelecehan: "Pelecehan",
  data_pribadi: "Data pribadi",
  informasi_salah: "Informasi menyesatkan",
  lainnya: "Lainnya",
};

/** Hak moderasi: izin organisasi member:community:moderate ATAU peran komunitas.
 *  Pendiri (super_admin) ditandai `pendiri` — satu-satunya peran yang boleh
 *  memoderasi kontennya sendiri (keputusan pengguna 2026-12-09, migrasi 0076). */
async function moderatorForum(): Promise<{ userId: string; pendiri: boolean } | null> {
  const user = await getCurrentForumUser();
  if (!user) return null;
  const identity = await getIdentity();
  if ((identity && can(identity, "member:community:moderate")) || peranBolehModerasi(user.peran)) {
    return { userId: user.userId, pendiri: identity?.roleKey === "super_admin" };
  }
  return null;
}

/** Pastikan akun aktif; kembalikan user atau null. */
async function userAktif(): Promise<ForumUser | null> {
  return getCurrentForumUser();
}

export async function buatTopik(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const judul = bersih(formData.get("judul"), 8, 160);
  const isi = bersih(formData.get("isi"), 10, 8000);
  const kategoriSlug = bersih(formData.get("kategori"), 2, 80);
  const jenis = bersih(formData.get("jenis"), 4, 20);
  if (!judul || !isi || !kategoriSlug) {
    return { ...AWAL, message: "Judul (min. 8 karakter), isi (min. 10 karakter), dan kategori wajib diisi." };
  }
  if (!["diskusi", "pengetahuan", "kolaborasi"].includes(jenis)) {
    return { ...AWAL, message: "Jenis topik tidak dikenal." };
  }

  const sql = getV9Sql();
  try {
    // Satu pintu masuk (KMT-) — pastikan tercatat sebagai Anggota Komunitas.
    await ensureAnggotaKomunitas({ userId: user.userId });
    const kategoriRows = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM v9.forum_categories WHERE slug = ${kategoriSlug} LIMIT 1
    `);
    const kategori = kategoriRows[0];
    if (!kategori) {
      return { ...AWAL, message: "Kategori tidak ditemukan." };
    }
    const slug = buatSlugTopik(judul);
    // Kendali laju per penulis (kunci penasihat + jeda 30 detik), satu transaksi.
    await sql`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.topik:' || ${user.userId}::text))
      ), recent AS (
        SELECT 1 FROM komunitas.topik
        WHERE penulis_id = ${user.userId} AND dibuat_pada > now() - interval '30 seconds'
        LIMIT 1
      )
      INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis)
      SELECT ${kategori.id}, ${user.userId}, ${slug}, ${judul}, ${isi}, ${jenis}
      WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
    `;
    const cek = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM komunitas.topik WHERE slug = ${slug} LIMIT 1
    `);
    if (!cek[0]) {
      return { ...AWAL, message: "Tunggu sejenak sebelum membuat topik berikutnya." };
    }
    revalidatePath("/forum");
    redirect(`/forum/topik/${slug}`);
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason; // redirect
    return { ...AWAL, message: "Topik belum tersimpan. Silakan coba lagi." };
  }
}

export async function buatBalasan(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const isi = bersih(formData.get("isi"), 2, 8000);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  if (!isi || !topikSlug) {
    return { ...AWAL, message: "Balasan tidak boleh kosong." };
  }

  const sql = getV9Sql();
  try {
    await ensureAnggotaKomunitas({ userId: user.userId });
    const topikRows = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM komunitas.topik WHERE slug = ${topikSlug} AND status IN ('aktif', 'terkunci') LIMIT 1
    `);
    const topik = topikRows[0];
    if (!topik) {
      return { ...AWAL, message: "Topik tidak ditemukan atau sudah ditutup." };
    }
    await sql`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.balasan:' || ${user.userId}::text))
      ), recent AS (
        SELECT 1 FROM komunitas.balasan
        WHERE penulis_id = ${user.userId} AND dibuat_pada > now() - interval '15 seconds'
        LIMIT 1
      ), inserted AS (
        INSERT INTO komunitas.balasan (topik_id, penulis_id, isi)
        SELECT ${topik.id}, ${user.userId}, ${isi}
        WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
        RETURNING id
      )
      UPDATE komunitas.topik
      SET jumlah_balasan = jumlah_balasan + 1, diperbarui_pada = now()
      WHERE id = ${topik.id} AND EXISTS (SELECT 1 FROM inserted)
    `;
    revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Balasan terkirim." };
  } catch {
    return { ...AWAL, message: "Balasan belum tersimpan. Silakan coba lagi." };
  }
}

/** Sunting topik milik sendiri; sekaligus ajukan ulang bila status non-aktif. */
export async function ubahTopik(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const topikId = bersih(formData.get("topik_id"), 4, 40);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  const judul = bersih(formData.get("judul"), 8, 160);
  const isi = bersih(formData.get("isi"), 10, 8000);
  const ajukanUlang = String(formData.get("ajukan_ulang") ?? "") === "1";
  if (!UUID_RE.test(topikId) || !judul || !isi) {
    return { ...AWAL, message: "Perubahan belum lengkap. Judul dan isi wajib diisi." };
  }

  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string; status: string }>(await sql`
      UPDATE komunitas.topik
      SET judul = ${judul}, isi = ${isi}, diperbarui_pada = now(),
          status = CASE WHEN ${ajukanUlang} AND status IN ('ditarik', 'ditolak', 'disembunyikan')
                        THEN 'aktif' ELSE status END
      WHERE id = ${topikId}::uuid AND penulis_id = ${user.userId}
        AND status <> 'dihapus'
      RETURNING id, status
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menyunting topik ini." };
    }
    revalidatePath("/forum");
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: ajukanUlang ? "Topik diperbarui dan diterbitkan ulang." : "Topik diperbarui." };
  } catch {
    return { ...AWAL, message: "Topik belum tersimpan. Silakan coba lagi." };
  }
}

/** Tarik topik milik sendiri (status 'ditarik') — konten tetap tersimpan. */
export async function tarikTopik(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const topikId = bersih(formData.get("topik_id"), 4, 40);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  if (!UUID_RE.test(topikId)) {
    return { ...AWAL, message: "Topik tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      UPDATE komunitas.topik SET status = 'ditarik', diperbarui_pada = now()
      WHERE id = ${topikId}::uuid AND penulis_id = ${user.userId} AND status IN ('aktif', 'terkunci')
      RETURNING id
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menarik topik ini." };
    }
    revalidatePath("/forum");
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Topik ditarik dari forum." };
  } catch {
    return { ...AWAL, message: "Topik belum tertarik. Silakan coba lagi." };
  }
}

/** Hapus topik milik sendiri secara permanen dari forum (status 'dihapus').
 *  Penulis berhak menghapus kontennya sendiri (keputusan pengguna 2026-12-09) —
 *  tercatat di audit, berbeda dari "Tarik" yang dapat diajukan ulang. */
export async function hapusTopik(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const topikId = bersih(formData.get("topik_id"), 4, 40);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  if (!UUID_RE.test(topikId)) {
    return { ...AWAL, message: "Topik tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE komunitas.topik SET status = 'dihapus', diperbarui_pada = now()
        WHERE id = ${topikId}::uuid AND penulis_id = ${user.userId} AND status <> 'dihapus'
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${user.userId}, 'forum.topik.dihapus_penulis', 'forum_topik', id::text, '{"status":"dihapus"}'::jsonb
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menghapus topik ini." };
    }
    revalidatePath("/forum");
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Topik dihapus." };
  } catch {
    return { ...AWAL, message: "Topik belum terhapus. Silakan coba lagi." };
  }
}

export async function ubahBalasan(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const balasanId = bersih(formData.get("balasan_id"), 4, 40);
  const isi = bersih(formData.get("isi"), 2, 8000);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  const ajukanUlang = String(formData.get("ajukan_ulang") ?? "") === "1";
  if (!UUID_RE.test(balasanId) || !isi) {
    return { ...AWAL, message: "Balasan tidak boleh kosong." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      UPDATE komunitas.balasan
      SET isi = ${isi}, diubah_pada = now(),
          status = CASE WHEN ${ajukanUlang} AND status IN ('ditarik', 'ditolak', 'disembunyikan')
                        THEN 'aktif' ELSE status END
      WHERE id = ${balasanId}::uuid AND penulis_id = ${user.userId} AND status <> 'dihapus'
      RETURNING id
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menyunting balasan ini." };
    }
    revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: ajukanUlang ? "Balasan diperbarui dan diterbitkan ulang." : "Balasan diperbarui." };
  } catch {
    return { ...AWAL, message: "Balasan belum tersimpan. Silakan coba lagi." };
  }
}

export async function tarikBalasan(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const balasanId = bersih(formData.get("balasan_id"), 4, 40);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  if (!UUID_RE.test(balasanId)) {
    return { ...AWAL, message: "Balasan tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      UPDATE komunitas.balasan SET status = 'ditarik', diubah_pada = now()
      WHERE id = ${balasanId}::uuid AND penulis_id = ${user.userId} AND status = 'aktif'
      RETURNING id
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menarik balasan ini." };
    }
    revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Balasan ditarik." };
  } catch {
    return { ...AWAL, message: "Balasan belum tertarik. Silakan coba lagi." };
  }
}

/** Laporkan konten milik penulis lain → komunitas.laporan (satu laporan per sasaran). */
/** Hapus balasan milik sendiri secara permanen (keputusan pengguna 2026-12-09). */
export async function hapusBalasan(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const balasanId = bersih(formData.get("balasan_id"), 4, 40);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  if (!UUID_RE.test(balasanId)) {
    return { ...AWAL, message: "Balasan tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE komunitas.balasan SET status = 'dihapus', diubah_pada = now()
        WHERE id = ${balasanId}::uuid AND penulis_id = ${user.userId} AND status <> 'dihapus'
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${user.userId}, 'forum.balasan.dihapus_penulis', 'forum_balasan', id::text, '{"status":"dihapus"}'::jsonb
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Hanya penulis yang dapat menghapus balasan ini." };
    }
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Balasan dihapus." };
  } catch {
    return { ...AWAL, message: "Balasan belum terhapus. Silakan coba lagi." };
  }
}

export async function laporKonten(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const tipe = bersih(formData.get("target_type"), 4, 10);
  const targetId = bersih(formData.get("target_id"), 4, 40);
  const alasanKey = bersih(formData.get("alasan"), 3, 20);
  const detail = String(formData.get("detail") ?? "").trim().slice(0, 1500);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  if (!["topik", "balasan"].includes(tipe) || !UUID_RE.test(targetId) || !(alasanKey in ALASAN_LAPORAN)) {
    return { ...AWAL, message: "Laporan belum lengkap." };
  }

  const sql = getV9Sql();
  try {
    await sql`
      WITH inserted AS (
        INSERT INTO komunitas.laporan (topik_id, balasan_id, pelapor_id, alasan, detail)
        VALUES (
          CASE WHEN ${tipe} = 'topik' THEN ${targetId}::uuid ELSE NULL END,
          CASE WHEN ${tipe} = 'balasan' THEN ${targetId}::uuid ELSE NULL END,
          ${user.userId}, ${ALASAN_LAPORAN[alasanKey]}, NULLIF(${detail}, '')
        )
        RETURNING id, topik_id, balasan_id, alasan
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${user.userId}, 'forum.laporan.dibuat', 'forum_laporan', id::text,
          jsonb_build_object('topik_id', topik_id, 'balasan_id', balasan_id, 'alasan', alasan)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Laporan terkirim. Pengurus akan menindaklanjuti." };
  } catch (reason) {
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("from another author only")) {
      return { ...AWAL, message: "Anda tidak dapat melaporkan konten milik sendiri." };
    }
    if (message.includes("laporan_topik_pelapor_once") || message.includes("laporan_balasan_pelapor_once")) {
      return { ...AWAL, message: "Anda sudah melaporkan konten ini." };
    }
    return { ...AWAL, message: "Laporan belum terkirim. Silakan coba lagi." };
  }
}

/** Apresiasi (suka) pada topik atau balasan — sekali tekan untuk batal. */
export async function toggleSuka(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await userAktif();
  if (!user) {
    redirect("/masuk");
  }
  const tipe = bersih(formData.get("target_type"), 4, 10);
  const targetId = bersih(formData.get("target_id"), 4, 40);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  if (!["topik", "balasan"].includes(tipe) || !UUID_RE.test(targetId)) {
    return AWAL;
  }
  const sql = getV9Sql();
  try {
    if (tipe === "topik") {
      const dihapus = rowsFromResult<{ id: string }>(await sql`
        DELETE FROM komunitas.suka
        WHERE topik_id = ${targetId}::uuid AND pengguna_id = ${user.userId}
        RETURNING id
      `);
      if (!dihapus[0]) {
        await sql`
          INSERT INTO komunitas.suka (topik_id, pengguna_id)
          SELECT ${targetId}::uuid, ${user.userId}
          WHERE NOT EXISTS (SELECT 1 FROM komunitas.suka AS existing WHERE existing.topik_id = ${targetId}::uuid AND existing.pengguna_id = ${user.userId})
        `;
      }
    } else {
      const dihapus = rowsFromResult<{ id: string }>(await sql`
        DELETE FROM komunitas.suka
        WHERE balasan_id = ${targetId}::uuid AND pengguna_id = ${user.userId}
        RETURNING id
      `);
      if (!dihapus[0]) {
        await sql`
          INSERT INTO komunitas.suka (balasan_id, pengguna_id)
          SELECT ${targetId}::uuid, ${user.userId}
          WHERE NOT EXISTS (SELECT 1 FROM komunitas.suka AS existing WHERE existing.balasan_id = ${targetId}::uuid AND existing.pengguna_id = ${user.userId})
        `;
      }
    }
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "" };
  } catch {
    return AWAL;
  }
}

/** Moderasi topik: terbitkan/sembunyikan/tolak dengan catatan (pengurus). */
export async function moderasiTopik(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const moderator = await moderatorForum();
  if (!moderator) {
    return { ...AWAL, message: "Hanya pengurus yang dapat memoderasi." };
  }
  const topikId = bersih(formData.get("topik_id"), 4, 40);
  const keputusan = bersih(formData.get("keputusan"), 4, 20);
  const catatan = String(formData.get("catatan_moderasi") ?? "").trim().slice(0, 1000);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  const statusMap: Record<string, string> = {
    aktif: "aktif",
    disembunyikan: "disembunyikan",
    ditolak: "ditolak",
    dihapus: "dihapus",
  };
  if (!UUID_RE.test(topikId) || !(keputusan in statusMap)) {
    return { ...AWAL, message: "Keputusan moderasi tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE komunitas.topik
        SET status = ${statusMap[keputusan]},
            catatan_moderasi = NULLIF(${catatan}, ''),
            dimoderasi_oleh = ${moderator.userId},
            diperbarui_pada = now()
        WHERE id = ${topikId}::uuid AND (penulis_id <> ${moderator.userId} OR ${moderator.pendiri ? "true" : "false"}::boolean)
        RETURNING id, status, catatan_moderasi
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${moderator.userId}, 'forum.topik.dimoderasi', 'forum_topik', id::text,
          jsonb_build_object('status', status, 'catatan_moderasi', catatan_moderasi)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ...AWAL, message: moderator.pendiri ? "Konten tidak ditemukan atau sudah diproses." : "Moderator tidak boleh memoderasi konten miliknya sendiri." };
    }
    revalidatePath("/forum");
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Keputusan moderasi tersimpan." };
  } catch (reason) {
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("own community topic")) {
      return { ...AWAL, message: "Moderator tidak boleh memoderasi konten miliknya sendiri." };
    }
    return { ...AWAL, message: "Keputusan belum tersimpan. Silakan coba lagi." };
  }
}

export async function moderasiBalasan(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const moderator = await moderatorForum();
  if (!moderator) {
    return { ...AWAL, message: "Hanya pengurus yang dapat memoderasi." };
  }
  const balasanId = bersih(formData.get("balasan_id"), 4, 40);
  const keputusan = bersih(formData.get("keputusan"), 4, 20);
  const catatan = String(formData.get("catatan_moderasi") ?? "").trim().slice(0, 1000);
  const topikSlug = bersih(formData.get("topik_slug"), 2, 120);
  const statusMap: Record<string, string> = {
    aktif: "aktif",
    disembunyikan: "disembunyikan",
    ditolak: "ditolak",
    dihapus: "dihapus",
  };
  if (!UUID_RE.test(balasanId) || !(keputusan in statusMap)) {
    return { ...AWAL, message: "Keputusan moderasi tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE komunitas.balasan
        SET status = ${statusMap[keputusan]},
            catatan_moderasi = NULLIF(${catatan}, ''),
            dimoderasi_oleh = ${moderator.userId},
            diubah_pada = now()
        WHERE id = ${balasanId}::uuid AND (penulis_id <> ${moderator.userId} OR ${moderator.pendiri ? "true" : "false"}::boolean)
        RETURNING id, status, catatan_moderasi
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${moderator.userId}, 'forum.balasan.dimoderasi', 'forum_balasan', id::text,
          jsonb_build_object('status', status, 'catatan_moderasi', catatan_moderasi)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ...AWAL, message: moderator.pendiri ? "Konten tidak ditemukan atau sudah diproses." : "Moderator tidak boleh memoderasi konten miliknya sendiri." };
    }
    if (topikSlug) revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Keputusan moderasi tersimpan." };
  } catch (reason) {
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("own community reply")) {
      return { ...AWAL, message: "Moderator tidak boleh memoderasi konten miliknya sendiri." };
    }
    return { ...AWAL, message: "Keputusan belum tersimpan. Silakan coba lagi." };
  }
}

/** Tindak laporan: proses / selesaikan (pelapor tidak boleh meninjau laporannya). */
export async function tindakLaporan(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const moderator = await moderatorForum();
  if (!moderator) {
    return { ...AWAL, message: "Hanya pengurus yang dapat menindak laporan." };
  }
  const laporanId = bersih(formData.get("laporan_id"), 4, 40);
  const status = bersih(formData.get("status"), 4, 20);
  if (!UUID_RE.test(laporanId) || !["diproses", "selesai"].includes(status)) {
    return { ...AWAL, message: "Tindakan tidak dikenal." };
  }
  const sql = getV9Sql();
  try {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH updated AS (
        UPDATE komunitas.laporan
        SET status = ${status}, ditindak_pada = now(), ditindak_oleh = ${moderator.userId}
        WHERE id = ${laporanId}::uuid AND status <> 'selesai'
          AND pelapor_id <> ${moderator.userId}
          AND COALESCE(topik_id, balasan_id) NOT IN (
            SELECT id FROM komunitas.topik WHERE penulis_id = ${moderator.userId}
            UNION
            SELECT id FROM komunitas.balasan WHERE penulis_id = ${moderator.userId}
          )
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${moderator.userId}, 'forum.laporan.ditindak', 'forum_laporan', id::text,
          jsonb_build_object('status', ${status})
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) {
      return { ...AWAL, message: "Laporan tidak dapat ditindak — mungkin Anda pelapor atau penulis kontennya." };
    }
    revalidatePath("/forum/laporan");
    return { ok: true, message: status === "selesai" ? "Laporan diselesaikan." : "Laporan sedang diproses." };
  } catch (reason) {
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("own community report")) {
      return { ...AWAL, message: "Pelapor tidak boleh meninjau laporannya sendiri." };
    }
    return { ...AWAL, message: "Tindakan belum tersimpan. Silakan coba lagi." };
  }
}
