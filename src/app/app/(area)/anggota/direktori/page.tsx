import { redirect } from "next/navigation";

/**
 * Alamat lama direktori anggota. Direktori kini SATU pengalaman kanonik di
 * /app/daftar-anggota (tab, filter wilayah, follow/favorit, pagination).
 * Halaman ini hanya pengalihan kompatibilitas URL — bukan direktori kedua.
 */
export default function LegacyDirektoriAnggotaPage() {
  redirect("/app/daftar-anggota");
}
