import { redirect } from "next/navigation";

/**
 * Alamat lama profil mandiri di Portal Anggota. Profil kini satu halaman
 * kanonik di /app/profil (output) — halaman ini hanya pengalihan kompatibilitas,
 * bukan halaman profil kedua. Profil antar-anggota tetap di [personId].
 */
export default function LegacyMemberProfilePage() {
  redirect("/app/profil");
}
