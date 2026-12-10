import type { Metadata } from "next";
import { requireIdentity } from "@/lib/session";
import { loadSelfProfile, loadSelfProfileCv } from "@/lib/self-profile";
import { loadAktivitasSaya, loadProfilKomunitas, loadHubunganSosial } from "@/lib/member-aktivitas";
import { loadLampiranTopik, type FeedItem } from "@/lib/komunitas-feed";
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
      // Tab Postingan memakai kartu feed yang sama dengan komunitas (sumber tunggal).
      const lampiran = await loadLampiranTopik(aktivitas.topik.map((item) => item.id));
      const nama = profile?.preferredName || profile?.legalName || "Anggota";
      posts = aktivitas.topik.map((item): FeedItem => ({
        id: item.id,
        slug: item.slug,
        judul: item.judul,
        isi: item.isi,
        jenis: item.jenis,
        penulis: nama,
        penulisId: identity.userId,
        penulisAvatarAssetId: identity.avatarAssetId ?? null,
        kategori: item.kategori,
        kategoriSlug: item.kategoriSlug,
        waktu: item.waktu,
        jumlahBalasan: item.jumlahBalasan,
        jumlahSuka: item.jumlahSuka,
        disukaiSaya: item.disukaiSaya,
        dilihat: item.dilihat,
        lampiran: lampiran.get(item.id) ?? [],
      }));
    } catch {
      posts = undefined;
    }
    try {
      komunitas = await loadProfilKomunitas(identity.userId);
    } catch {
      komunitas = undefined;
    }
    let social: Awaited<ReturnType<typeof loadHubunganSosial>> | null = null;
    try {
      social = await loadHubunganSosial(identity.userId);
    } catch {
      social = null;
    }
    return (
      <ProfilClient
        profile={profile}
        loadError={false}
        cv={cv}
        posts={posts}
        komunitas={komunitas}
        social={social}
      />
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
