import type { Metadata } from "next";
import Link from "next/link";
import { Users, Sparkles, ArrowRight } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { WorkspaceHero, HeroStat } from "@/components/workspace-hero";
import {
  loadKomunitasDirectory, loadStatistikKomunitas, loadTopikPopuler,
} from "@/lib/komunitas-feed";
import {
  KomunitasDirectory, KomunitasRail, StatistikRail, TopikPopulerRail,
} from "@/components/komunitas-cards";

export const metadata: Metadata = { title: "Komunitas" };

/**
 * Direktori komunitas (mockup 2026-12-09): temukan, ikuti, dan ikuti perkembangan
 * komunitas (kategori diskusi) dengan statistik nyata — tanpa angka dekoratif.
 */
export default async function KomunitasPage() {
  const identity = await requireIdentity();

  let items: Awaited<ReturnType<typeof loadKomunitasDirectory>> = [];
  let statistik: Awaited<ReturnType<typeof loadStatistikKomunitas>> | null = null;
  let populer: Awaited<ReturnType<typeof loadTopikPopuler>> = [];
  try {
    [items, statistik, populer] = await Promise.all([
      loadKomunitasDirectory(identity.userId),
      loadStatistikKomunitas(),
      loadTopikPopuler(identity.userId, 3),
    ]);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[komunitas-directory] Source unavailable", errorType);
  }

  const terpopuler = [...items].sort((a, b) => b.jumlahTopik - a.jumlahTopik).slice(0, 3);

  return (
    <div className="pb-10">
      {/* Hero — widget WorkspaceHero (mockup "Komunitas Srikandi Buana") */}
      <WorkspaceHero
        image="/images/komunitas.jpg"
        eyebrow="Srikandi Buana"
        title="Komunitas Srikandi Buana"
        description="Bergabung, berbagi, dan tumbuh bersama dalam satu ekosistem pemberdayaan."
        chips={(statistik
          ? [
              { label: "Anggota", value: statistik.totalAnggota },
              { label: "Komunitas", value: statistik.totalKomunitas },
              { label: "Topik diskusi", value: statistik.totalTopik },
            ]
          : []
        ).map((chip) => (
          <HeroStat key={chip.label} label={chip.label} value={chip.value} icon={<Users size={13} aria-hidden />} />
        ))}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <KomunitasDirectory items={items} />

        <div className="space-y-4">
          {statistik ? <StatistikRail statistik={statistik} /> : null}
          {terpopuler.length ? (
            <KomunitasRail items={terpopuler} title="Komunitas Terpopuler" href="/app/komunitas" />
          ) : null}

          <section className="overflow-hidden rounded-2xl border border-line bg-[var(--sb-primary-900)] text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/forum/gabung.jpg" alt="" className="h-28 w-full object-cover opacity-60" />
            <div className="p-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold">
                <Sparkles size={15} className="text-[var(--sb-accent-300)]" aria-hidden />
                Aktif di Komunitas Lebih Bermakna
              </h2>
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/80">
                &ldquo;Bersama Srikandi Buana, kita lebih kuat.&rdquo; — bagikan pengalaman,
                ikuti diskusi, dan tumbuh bersama.
              </p>
              <Link
                href="/forum"
                className="sb-btn sb-btn-accent mt-3 min-h-9"
              >
                Gabung Sekarang <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
          </section>

          {populer.length ? <TopikPopulerRail items={populer} /> : null}
        </div>
      </div>
    </div>
  );
}
