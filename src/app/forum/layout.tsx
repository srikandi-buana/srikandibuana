import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireIdentity, can } from "@/lib/session";
import { CoreShell } from "@/components/core-shell";
import { LAUNCHER_NAV, filterLauncherNav } from "@/config/launcher-nav";

export const dynamic = "force-dynamic";

/**
 * Forum Srikandi Buana — kini berada di LINGKUNGAN DASHBOARD (2026-12-09):
 * ruang percakapan bersama Beranda/Komunitas/Produk, memakai shell & navigasi
 * aplikasi yang sama dan hanya untuk pemilik akun (bukan ruang publik lagi).
 * Berkas halaman tetap di jalur ini untuk kontrak komunitas (Panel moderasi,
 * Antrean moderasi) — yang berubah adalah lingkungannya.
 */
export const metadata: Metadata = {
  title: { absolute: "Forum Srikandi Buana" },
  description:
    "Ruang diskusi, berbagi pengalaman, bertanya, dan saling mendukung antar anggota komunitas pertanian wanita di seluruh Indonesia.",
  robots: { index: false },
};

export default async function ForumLayout({ children }: { children: React.ReactNode }) {
  const identity = await requireIdentity();
  return (
    <CoreShell identity={identity} activeApp="launcher" nav={filterLauncherNav(LAUNCHER_NAV, (permission) => can(identity, permission))}>
      {children}
    </CoreShell>
  );
}
