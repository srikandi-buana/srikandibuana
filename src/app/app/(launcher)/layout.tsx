import { redirect } from "next/navigation";
import { getIdentity } from "@/lib/session";
import { CoreShell } from "@/components/core-shell";

/**
 * Launcher shell for the shared /app pages (beranda, peta bidang, notifikasi,
 * cari, cepat). Operational areas live in the sibling (area) group and mount
 * their own shells, so a page never renders two nested sidebars.
 */
export default async function LauncherLayout({ children }: { children: React.ReactNode }) {
  const identity = await getIdentity();
  if (!identity) redirect("/masuk");
  return (
    <CoreShell
      identity={identity}
      activeApp="launcher"
      nav={[
        { label: "Jelajahi", items: [
          { label: "Beranda", href: "/app/beranda" },
          { label: "Komunitas", href: "/app/komunitas" },
          { label: "Forum", href: "/forum" },
          { label: "Pencarian", href: "/app/cari" },
        ] },
        { label: "Sosial", items: [
          { label: "Notifikasi", href: "/app/notifikasi" },
        ] },
        { label: "Ruang Pribadi", items: [
          { label: "Profil", href: "/app/profil" },
          { label: "Aktivitas", href: "/app/aktivitas" },
          { label: "Riwayat", href: "/app/riwayat" },
          { label: "Agenda & Kehadiran", href: "/app/anggota/agenda" },
          { label: "Penugasan", href: "/app/anggota/tugas" },
          { label: "Kontribusi", href: "/app/anggota/kontribusi" },
        ] },
        { label: "Preferensi", items: [
          { label: "Pengaturan", href: "/app/pengaturan" },
        ] },
        { label: "Aplikasi", items: [
          { label: "Dasbor aplikasi", href: "/app" },
          { label: "Peta bidang", href: "/app/bidang" },
          { label: "Pengurus", href: "/app/pengurus" },
          { label: "Sekretariat", href: "/app/sekretariat" },
          { label: "Keuangan", href: "/app/keuangan" },
          { label: "Portal Anggota", href: "/app/anggota" },
          { label: "POS", href: "/app/pos" },
          { label: "Studio", href: "/studio" },
        ] },
      ]}
    >
      {children}
    </CoreShell>
  );
}
