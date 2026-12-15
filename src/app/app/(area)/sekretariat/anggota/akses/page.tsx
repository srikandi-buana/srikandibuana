import { redirect } from "next/navigation";

/**
 * Alamat lama kendali akses Buku Induk Anggota. Kini kanonik di
 * /app/sekretariat/keanggotaan/akses — pengalihan kompatibilitas URL saja.
 */
export default function LegacySekretariatAnggotaAksesPage() {
  redirect("/app/sekretariat/keanggotaan/akses");
}
