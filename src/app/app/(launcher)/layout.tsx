import { redirect } from "next/navigation";
import { getIdentity, can } from "@/lib/session";
import { CoreShell } from "@/components/core-shell";
import { LAUNCHER_NAV, filterLauncherNav } from "@/config/launcher-nav";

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
      nav={filterLauncherNav(LAUNCHER_NAV, (permission) => can(identity, permission))}
    >
      {children}
    </CoreShell>
  );
}
