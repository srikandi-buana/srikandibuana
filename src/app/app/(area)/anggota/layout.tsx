import { requireIdentity } from "@/lib/session";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { MemberShell } from "@/components/member-shell";

export default async function AnggotaLayout({ children }: { children: React.ReactNode }) {
  // Area ini terbuka untuk semua pengguna terdaftar (tanpa syarat SK atau
  // keanggotaan aktif) — pintu masuk Ruang Komunitas. Setiap halaman tetap
  // hanya menampilkan data milik pengguna yang sedang masuk.
  const identity = await requireIdentity();
  const settings = await getPublicSiteSettings();
  return (
    <MemberShell
      identity={identity}
      showPublicActivities={settings.features.activities}
      showPublicProducts={settings.features.productCatalogue}
    >
      {children}
    </MemberShell>
  );
}
