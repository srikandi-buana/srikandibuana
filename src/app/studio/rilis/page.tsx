import Link from "next/link";
import type { Metadata } from "next";
import { ArrowUpRight, GitBranch, ShieldCheck } from "lucide-react";
import { Badge, Card, CardHeader, Notice, PageHeader, ComingSoonBadge } from "@/components/ui";

import { getStudioConfigHistory } from "@/lib/studio-history";
import { ConfigHistory } from "@/components/studio/config-history";

export const metadata: Metadata = { title: "Rilis & Riwayat" };

const releaseSystems = [
  {
    name: "GitHub Actions",
    purpose: "Pemeriksaan TypeScript, validasi build, dan alur kerja CI",
    href: "https://github.com/teknik-informer/Srikandi-Buana/actions",
    status: "Sumber CI",
  },
  {
    name: "Vercel Project",
    purpose: "Penerapan pratinjau, penerapan produksi, dan domain",
    href: "https://vercel.com/teknik-informer/admin-dashboard",
    status: "Sumber deployment",
  },
];

export default async function RilisStudio({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const history = await getStudioConfigHistory(await searchParams);
  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Pengelola Rilis"
        title="Rilis, pratinjau & riwayat"
        description="Status build dan deployment diperiksa pada pipeline rilis. Halaman ini tidak menampilkan riwayat rilis contoh atau mengklaim publikasi yang belum dikonfirmasi."
        actions={<div className="flex flex-wrap items-center gap-2"><Badge tone="success">Integrasi CI/CD</Badge><ComingSoonBadge label="Persetujuan & pengembalian versi" /></div>}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {releaseSystems.map((system) => (
          <Card key={system.name}>
            <CardHeader title={system.name} action={<Badge tone="info">{system.status}</Badge>} />
            <div className="px-4 pb-4">
              <p className="text-[11.5px] leading-relaxed text-muted">{system.purpose}</p>
              <Link href={system.href} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary-700">
                Buka sumber rilis <ArrowUpRight size={13} />
              </Link>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Gerbang rilis" action={<ShieldCheck size={16} className="text-muted2" />} />
          <ol className="space-y-3 px-4 py-4 text-[11.5px]">
            {[
              ["1", "Pemeriksaan kode", "TypeScript dan lint/build harus lulus pada commit yang akan dirilis."],
              ["2", "Pratinjau", "Penerapan pratinjau harus SIAP (READY) pada commit cabang yang sama."],
              ["3", "Uji fungsional", "Masuk akun, RBAC, transaksi baca/tulis, dan alur kritis diuji pada pratinjau."],
              ["4", "Uji perangkat", "Tata letak diperiksa pada desktop, tablet, dan ponsel tanpa melimpah (overflow)."],
              ["5", "Persetujuan Production", "Backup, preflight database, dan persetujuan eksplisit sebelum deployment atau perpindahan domain."],
            ].map(([step, title, detail]) => (
              <li key={step} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper text-[10px] font-bold text-ink2">{step}</span>
                <span className="min-w-0">
                  <strong className="block text-ink">{title}</strong>
                  <span className="mt-0.5 block text-muted">{detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-4">
          <Notice tone="warning" title={<span className="inline-flex flex-wrap items-center gap-2"><ComingSoonBadge label="Persetujuan & pengembalian versi" /> Persetujuan dan pengembalian versi belum dikelola Studio</span>}>
            Riwayat perubahan konfigurasi ditampilkan dari audit di bawah. Persetujuan rilis, pengembalian versi konfigurasi, dan riwayat penerapan belum dikelola oleh Studio. Riwayat commit dan deployment tetap diperiksa pada GitHub dan Vercel; catatan konfigurasi bukan bukti rilis.
          </Notice>
          <Notice tone="info" title="Pengembalian versi berbeda dari migrasi data">
            Pengembalian versi penerapan mengembalikan versi aplikasi. Migrasi basis data dan data memerlukan cadangan (backup), evaluasi kompatibilitas, dan prosedur pemulihan terpisah.
          </Notice>
        </div>
      </div>
      <ConfigHistory result={history} />
    </div>
  );
}
