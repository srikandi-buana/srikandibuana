import type { Metadata } from "next";
import { Palette, ShieldCheck } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { getWorkspaceDensity } from "@/lib/workspace-density";
import { WorkspaceDensityEditor } from "@/components/studio/workspace-density-editor";
import { DesignThemeEditor } from "@/components/studio/design-theme-editor";
import { getDesignThemeHistory, getDesignThemeEditorSettings } from "@/lib/design-theme";
import { requireRoles } from "@/lib/session";

export const metadata: Metadata = { title: "Pengelola Desain & Tema" };

export default async function TemaStudio() {
  const identity = await requireRoles(["platform_admin", "organization_admin"]);
  const [theme, history, density] = await Promise.all([
    getDesignThemeEditorSettings(identity.organizationId),
    getDesignThemeHistory(identity.organizationId),
    getWorkspaceDensity(identity.organizationId),
  ]);

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Pengelola Desain & Tema"
        title="Sistem desain organisasi"
        description="Atur palet, preset, dan karakter komponen untuk seluruh situs web publik serta ruang kerja Srikandi Buana. Setiap perubahan divalidasi dan tercatat."
        actions={<div className="flex flex-wrap items-center gap-2"><Badge tone="success">Pengelola Tema aktif</Badge><Badge tone="info">Kepadatan per aplikasi</Badge></div>}
      />
      <Card>
        <CardHeader
          title="Pengelola identitas visual"
          subtitle="Pengaturan organisasi berlaku pada tampilan publik dan seluruh dasbor setelah disimpan."
          action={<Palette size={16} className="text-muted2" />}
        />
        <div className="p-3 sm:p-4">
          <DesignThemeEditor initialTheme={theme.theme} initialVersion={theme.version} history={history} />
        </div>
      </Card>
      <WorkspaceDensityEditor key={density.settings.revision} initialSettings={density.settings} available={density.available} />
      <div className="mt-4 rounded-2xl border border-line bg-white p-4 text-[11px] leading-relaxed text-muted sm:p-5">
        <div className="mb-1 flex items-center gap-2 font-semibold text-ink">
          <ShieldCheck size={14} className="text-success" /> Batas perubahan yang aman
        </div>
        Pengaturan tema hanya mengubah token visual. Hak akses, isi data, pengaturan fitur, serta status keputusan organisasi tidak berubah ketika preset atau warna disunting.
      </div>
    </div>
  );
}
