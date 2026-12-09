import type { Metadata } from "next";
import Link from "next/link";
import { Users, Sparkles, ArrowRight } from "lucide-react";
import { requireIdentity } from "@/lib/session";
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
      {/* Hero — gaya mockup "Komunitas Srikandi Buana" */}
      <section className="relative mb-5 overflow-hidden rounded-3xl bg-[var(--sb-primary-900)] text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/komunitas.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[var(--sb-primary-900)] via-[var(--sb-primary-900)]/85 to-transparent" />
        <div className="relative p-6 sm:p-9">
          <h1 className="max-w-2xl font-display text-2xl font-semibold leading-tight sm:text-4xl">
            Komunitas Srikandi Buana
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/85">
            Bergabung, berbagi, dan tumbuh bersama dalam satu ekosistem pemberdayaan.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            {(statistik
              ? [
                  { label: "Anggota", value: statistik.totalAnggota },
                  { label: "Komunitas", value: statistik.totalKomunitas },
                  { label: "Topik diskusi", value: statistik.totalTopik },
                ]
              : []
            ).map((chip) => (
              <span key={chip.label} className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs">
                <Users size={13} aria-hidden />
                <b className="text-[13px]">{chip.value}</b> {chip.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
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
