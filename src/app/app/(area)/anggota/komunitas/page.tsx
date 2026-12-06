import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Forum anggota lama (/app/anggota/komunitas) kini menyatu dengan forum
 * tunggal di /forum (docs/ARSITEKTUR-KOMUNITAS.md §7, migrasi 0069).
 * Rute ini dipertahankan sebagai redirect agar tautan lama tetap berfungsi.
 */
export default function KomunitasAnggotaRedirect() {
  redirect("/forum");
}
