import { redirect } from "next/navigation";

/**
 * Alamat lama Buku Induk Anggota. Halaman kini kanonik di
 * /app/sekretariat/keanggotaan (putusan pengguna 2026-12-11) — halaman ini
 * hanya pengalihan kompatibilitas URL, bukan halaman kedua.
 */
export default function LegacySekretariatAnggotaPage() {
  redirect("/app/sekretariat/keanggotaan");
}
