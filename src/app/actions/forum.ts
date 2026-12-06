"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  buatSlugTopik, ensureAnggotaKomunitas, getCurrentForumUser,
} from "@/lib/community-forum";

/**
 * Aksi forum (Rumah Komunitas — docs/ARSITEKTUR-KOMUNITAS.md).
 * Satu pintu masuk: Kontributor (KMT-) → Anggota Komunitas → boleh berdiskusi.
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

export async function buatTopik(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  const judul = bersih(formData.get("judul"), 8, 160);
  const isi = bersih(formData.get("isi"), 10, 8000);
  const kategoriSlug = bersih(formData.get("kategori"), 2, 80);
  if (!judul || !isi || !kategoriSlug) {
    return { ...AWAL, message: "Judul (min. 8 karakter), isi (min. 10 karakter), dan kategori wajib diisi." };
  }

  const sql = getV9Sql();
  try {
    // Satu pintu masuk (KMT-) — pastikan tercatat sebagai Anggota Komunitas.
    await ensureAnggotaKomunitas({ userId: user.userId });
    const kategoriRows = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM komunitas.kategori WHERE slug = ${kategoriSlug} LIMIT 1
    `);
    const kategori = kategoriRows[0];
    if (!kategori) {
      return { ...AWAL, message: "Kategori tidak ditemukan." };
    }
    const slug = buatSlugTopik(judul);
    await sql`
      INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi)
      VALUES (${kategori.id}, ${user.userId}, ${slug}, ${judul}, ${isi})
    `;
    revalidatePath("/forum");
    redirect(`/forum/topik/${slug}`);
  } catch (reason) {
    if (reason && typeof reason === "object" && "digest" in reason) throw reason; // redirect
    return { ...AWAL, message: "Topik belum tersimpan. Silakan coba lagi." };
  }
}

export async function buatBalasan(_prev: ForumActionState, formData: FormData): Promise<ForumActionState> {
  const user = await getCurrentForumUser();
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
      SELECT id FROM komunitas.topik WHERE slug = ${topikSlug} AND status = 'aktif' LIMIT 1
    `);
    const topik = topikRows[0];
    if (!topik) {
      return { ...AWAL, message: "Topik tidak ditemukan atau sudah ditutup." };
    }
    await sql`
      INSERT INTO komunitas.balasan (topik_id, penulis_id, isi)
      VALUES (${topik.id}, ${user.userId}, ${isi})
    `;
    await sql`
      UPDATE komunitas.topik
      SET jumlah_balasan = jumlah_balasan + 1, diperbarui_pada = now()
      WHERE id = ${topik.id}
    `;
    revalidatePath(`/forum/topik/${topikSlug}`);
    return { ok: true, message: "Balasan terkirim." };
  } catch {
    return { ...AWAL, message: "Balasan belum tersimpan. Silakan coba lagi." };
  }
}
