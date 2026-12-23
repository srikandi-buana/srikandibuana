"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getCurrentForumUser } from "@/lib/community-forum";

/**
 * Aksi panel Kelola Komunitas (zona wadah — docs/ARSITEKTUR-KOMUNITAS.md §7).
 * Hanya Moderator & Pengelola Komunitas yang boleh mengelola; setiap aksi
 * memeriksa ulang peran di server.
 */

async function requirePengelola(): Promise<{ userId: string }> {
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  if (user.peran !== "pengelola" && user.peran !== "moderator") {
    redirect("/komunitas");
  }
  return { userId: user.userId };
}

function bersih(text: unknown, min: number, max: number): string {
  const value = String(text ?? "").trim().slice(0, max);
  return value.length >= min ? value : "";
}

export async function simpanPengumuman(formData: FormData): Promise<void> {
  const aktor = await requirePengelola();
  const judul = bersih(formData.get("judul"), 4, 160);
  const isi = bersih(formData.get("isi"), 4, 8000);
  if (!judul || !isi) {
    redirect("/komunitas/kelola?galat=pengumuman");
  }
  const sql = getV9Sql();
  await sql`
    INSERT INTO v9.community_announcements (author_id, title, content)
    VALUES (${aktor.userId}, ${judul}, ${isi})
  `;
  revalidatePath("/komunitas");
  revalidatePath("/komunitas/kelola");
  redirect("/komunitas/kelola?sukses=pengumuman");
}

export async function hapusPengumuman(formData: FormData): Promise<void> {
  await requirePengelola();
  const id = bersih(formData.get("id"), 8, 64);
  const sql = getV9Sql();
  await sql`UPDATE v9.community_announcements SET active = false WHERE id = ${id}`;
  revalidatePath("/komunitas");
  revalidatePath("/komunitas/kelola");
  redirect("/komunitas/kelola?sukses=pengumuman-dihapus");
}

export async function simpanAgenda(formData: FormData): Promise<void> {
  const aktor = await requirePengelola();
  const judul = bersih(formData.get("judul"), 4, 160);
  const deskripsi = bersih(formData.get("deskripsi"), 0, 4000);
  const lokasi = bersih(formData.get("lokasi"), 0, 200);
  const mulai = bersih(formData.get("mulai"), 8, 40);
  const selesai = bersih(formData.get("selesai"), 0, 40);
  if (!judul || !mulai) {
    redirect("/komunitas/kelola?galat=agenda");
  }
  const sql = getV9Sql();
  await sql`
    INSERT INTO v9.community_agenda (author_id, title, description, location, starts_at, ends_at)
    VALUES (${aktor.userId}, ${judul}, ${deskripsi || null}, ${lokasi || null},
      ${mulai}::timestamptz, ${selesai ? selesai : null}::timestamptz)
  `;
  revalidatePath("/komunitas");
  revalidatePath("/komunitas/kelola");
  redirect("/komunitas/kelola?sukses=agenda");
}

export async function hapusAgenda(formData: FormData): Promise<void> {
  await requirePengelola();
  const id = bersih(formData.get("id"), 8, 64);
  const sql = getV9Sql();
  await sql`UPDATE v9.community_agenda SET active = false WHERE id = ${id}`;
  revalidatePath("/komunitas");
  revalidatePath("/komunitas/kelola");
  redirect("/komunitas/kelola?sukses=agenda-dihapus");
}

export async function ubahPeranAnggota(formData: FormData): Promise<void> {
  await requirePengelola();
  const userId = bersih(formData.get("user_id"), 8, 64);
  const peran = bersih(formData.get("peran"), 4, 20);
  if (!userId || !["anggota", "moderator", "pengelola"].includes(peran)) {
    redirect("/komunitas/kelola?galat=peran");
  }
  const sql = getV9Sql();
  await sql`
    UPDATE v9.community_members SET role = ${peran} WHERE user_id = ${userId}
  `;
  revalidatePath("/komunitas");
  revalidatePath("/komunitas/kelola");
  redirect("/komunitas/kelola?sukses=peran");
}
