import type { Metadata } from "next";
import { requireIdentity } from "@/lib/session";
import { loadSelfProfile, loadSelfProfileCv } from "@/lib/self-profile";
import { loadAktivitasSaya, loadProfilKomunitas } from "@/lib/member-aktivitas";
import { ProfilClient } from "@/app/app/(area)/anggota/profil/profil-client";

export const metadata: Metadata = { title: "Akun & profil" };

/**
 * Halaman profil mandiri kanonik untuk setiap peran yang terotentikasi —
 * murni output (identitas dan informasi). Seluruh pengisian data berada di
 * /app/pengaturan. Terpisah dari modul operasional Portal Anggota agar
 * pengguna non-anggota tetap memiliki profil tanpa memperoleh hak anggota.
 */
export default async function ProfilSayaPage() {
  const identity = await requireIdentity();

  try {
    const profile = await loadSelfProfile(identity);
    let cv;
    let posts;
    let komunitas;
    try {
      cv = await loadSelfProfileCv(identity);
    } catch {
      cv = undefined;
    }
    try {
      const aktivitas = await loadAktivitasSaya(identity.userId);
      posts = aktivitas.topik.map((item) => ({
        id: item.id,
        judul: item.judul,
        kategori: item.kategori,
        createdAt: item.waktu,
        balasan: item.jumlahBalasan,
        slug: item.slug,
      }));
    } catch {
      posts = undefined;
    }
    try {
      komunitas = await loadProfilKomunitas(identity.userId);
    } catch {
      komunitas = undefined;
    }
    return (
      <ProfilClient profile={profile} loadError={false} cv={cv} posts={posts} komunitas={komunitas} />
    );
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[self-profile] Source unavailable", errorType);
    return <ProfilClient profile={null} loadError />;
  }
}
