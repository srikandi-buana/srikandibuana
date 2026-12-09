"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getCurrentForumUser, buatSlugTopik } from "@/lib/community-forum";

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

  const sql = getV9Sql();
  try {
    const kategoriRows = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM komunitas.kategori WHERE slug = 'kabar-anggota' LIMIT 1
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
        SELECT 1 FROM komunitas.topik
        WHERE penulis_id = ${user.userId} AND dibuat_pada > now() - interval '30 seconds'
        LIMIT 1
      )
      INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis)
      SELECT ${kategori.id}, ${user.userId}, ${slug}, ${judul}, ${isi}, 'status'
      WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
    `;
    revalidatePath("/app/beranda");
    revalidatePath("/app/komunitas");
    return { ok: true, message: "Kabar Anda sudah tayang di feed komunitas." };
  } catch {
    return { ...AWAL, message: "Kabar belum dapat diterbitkan. Coba kembali beberapa saat lagi." };
  }
}

/** Ikuti / berhenti mengikuti komunitas (kategori). */
export async function toggleIkutiKategori(formData: FormData): Promise<void> {
  const user = await getCurrentForumUser();
  if (!user) redirect("/masuk");
  const kategoriSlug = bersih(formData.get("kategori"), 2, 80);
  if (!kategoriSlug) return;

  const sql = getV9Sql();
  try {
    await sql`
      WITH target AS (
        SELECT id FROM komunitas.kategori WHERE slug = ${kategoriSlug} LIMIT 1
      ), removed AS (
        DELETE FROM komunitas.ikuti_kategori
        WHERE user_id = ${user.userId}
          AND kategori_id = (SELECT id FROM target)
          AND EXISTS (SELECT 1 FROM target)
        RETURNING 1
      )
      INSERT INTO komunitas.ikuti_kategori (user_id, kategori_id)
      SELECT ${user.userId}, (SELECT id FROM target)
      WHERE EXISTS (SELECT 1 FROM target) AND NOT EXISTS (SELECT 1 FROM removed)
    `;
    revalidatePath("/app/komunitas");
    revalidatePath("/app/beranda");
    revalidatePath("/forum");
  } catch {
    /* kegagalan mengikuti tidak merusak halaman — pengguna dapat mencoba lagi */
  }
}
