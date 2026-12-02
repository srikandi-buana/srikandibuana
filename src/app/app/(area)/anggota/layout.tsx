import { redirect } from "next/navigation";
import { can, requireIdentity } from "@/lib/session";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { MemberShell } from "@/components/member-shell";

export default async function AnggotaLayout({ children }: { children: React.ReactNode }) {
  const identity = await requireIdentity();
  // Ruang komunitas dimoderasi lewat izin "member:community:moderate" (mis.
  // Sekretaris). Izinkan moderator membuka area anggota meski konteks perannya
  // tidak memegang "member:self"; halaman tetap hanya menampilkan data milik
  // pengguna yang sedang masuk.
  if (!can(identity, "member:self") && !can(identity, "member:community:moderate")) redirect("/app");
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
