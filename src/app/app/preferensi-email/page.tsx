import { redirect } from "next/navigation";

/**
 * Rute lama dari tautan email aktivitas ("Kelola preferensi email aktivitas").
 * Preferensi email kini bagian dari halaman Pengaturan pengguna.
 */
export default function LegacyEmailPreferencesPage() {
  redirect("/app/pengaturan");
}
