/**
 * SATU sumber tampilan foto profil & banner/hero orang.
 *
 * Data tunggal: `v9.person_profiles` (`avatar_asset_id`, `banner_asset_id`).
 * Semua tampilan (kartu direktori, feed, forum, menu akun, hero profil & detail
 * anggota) wajib membangun URL lewat modul ini — jangan merangkai sendiri —
 * agar foto profil & hero selalu terhubung ke satu sumber yang sama.
 */

/** URL tampilan sebuah berkas (inline) dari id aset — satu-satunya pembangun. */
export function urlBerkasTampil(assetId: string | null | undefined): string | null {
  return assetId ? `/api/files/${assetId}?disposition=inline` : null;
}

/** Foto profil orang → URL tampilan; `null` bila belum ada (pemanggil memakai avatar huruf). */
export function urlFotoProfil(avatarAssetId: string | null | undefined): string | null {
  return urlBerkasTampil(avatarAssetId);
}

/** Banner/hero orang → URL tampilan; `null` bila belum ada (pemanggil memakai gambar hero bawaan). */
export function urlHeroOrang(bannerAssetId: string | null | undefined): string | null {
  return urlBerkasTampil(bannerAssetId);
}
