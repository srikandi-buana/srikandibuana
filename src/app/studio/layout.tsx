import { redirect } from "next/navigation";
import { requireIdentity } from "@/lib/session";
import { CoreShell } from "@/components/core-shell";
import { getWorkspaceDensity } from "@/lib/workspace-density";
import { WorkspaceDensityBoundary } from "@/components/workspace-density-boundary";

// Studio memuat data dan identitas per permintaan; jangan diprarender statis.
export const dynamic = "force-dynamic";

const STUDIO_NAV = [
  { label: "Studio Pengelola", items: [

    { label: "Beranda Studio", href: "/studio" },
    { label: "Studio Situs Web", href: "/studio/website" },
    { label: "Studio Aplikasi", href: "/studio/aplikasi" },
    { label: "Penyusun Data & Formulir", href: "/studio/data" },
    { label: "Penyusun Dasbor", href: "/studio/dashboard" },
    { label: "Penyusun Alur Kerja", href: "/studio/workflow" },
  ] },
  { label: "Tata kelola", items: [
    { label: "Studio Organisasi", href: "/studio/organisasi" },
    { label: "Design & Theme", href: "/studio/tema" },
    { label: "Surel & Notifikasi", href: "/studio/email" },
    { label: "Modul & Ekstensi", href: "/studio/modul" },
    { label: "Rilis & Riwayat", href: "/studio/rilis" },
  ] },
  { label: "Pintasan", items: [
    { label: "Kembali ke aplikasi", href: "/app" },
    { label: "Lihat situs web", href: "/" },
  ] },
];

const SECRETARY_STUDIO_NAV = [
  { label: "Publikasi", items: [
    { label: "Studio Situs Web", href: "/studio/website" },
  ] },
  { label: "Pintasan", items: [
    { label: "Kembali ke Sekretariat", href: "/app/sekretariat" },
    { label: "Lihat situs web", href: "/" },
  ] },
];

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const identity = await requireIdentity();
  const isAdministrator = identity.roleKey === "platform_admin" || identity.roleKey === "organization_admin" || identity.roleKey === "super_admin";
  const isSecretary = identity.roleKey === "secretary";
  if (!isAdministrator && !isSecretary) redirect("/app");
  const nav = isSecretary ? SECRETARY_STUDIO_NAV : STUDIO_NAV;
  const density = await getWorkspaceDensity(identity.organizationId);
  return (
    <WorkspaceDensityBoundary {...density}>
      <CoreShell identity={identity} activeApp="studio" nav={nav}>
        {children}
      </CoreShell>
    </WorkspaceDensityBoundary>
  );
}
