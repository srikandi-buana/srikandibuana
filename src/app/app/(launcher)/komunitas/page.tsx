import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare, CalendarDays, Users } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { WorkspaceHero, HeroStat } from "@/components/workspace-hero";
import {
  loadKomunitasDirectory, loadStatistikKomunitas, loadTopikPopuler,
} from "@/lib/komunitas-feed";
import { KomunitasDirectory, TopikPopulerRail } from "@/components/komunitas-cards";

export const metadata: Metadata = { title: "Komunitas" };

/**
 * Hub komunitas — mengikuti struktur tab Komunitas pada aplikasi Android:
 * statistik nyata (Komunitas · Partisipan · Topik), pintasan Forum dan Agenda,
 * daftar komunitas yang dapat diikuti, serta diskusi populer.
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
      loadTopikPopuler(identity.userId, 5),
    ]);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[komunitas-directory] Source unavailable", errorType);
  }

  return (
    <div className="pb-10">
      <WorkspaceHero
        image="/images/komunitas.jpg"
        eyebrow="Ruang Partisipasi"
        title="Komunitas Srikandi Buana"
        description="Temukan ruang belajar, kegiatan, dan kolaborasi. Untuk percakapan topik, gunakan Forum."
        chips={(statistik
          ? [
              { label: "Komunitas", value: statistik.totalKomunitas },
              { label: "Partisipan", value: statistik.totalAnggota },
              { label: "Topik", value: statistik.totalTopik },
            ]
          : []
        ).map((chip) => (
          <HeroStat key={chip.label} label={chip.label} value={chip.value} icon={<Users size={13} aria-hidden />} />
        ))}
      />

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Link
          href="/forum"
          className="flex min-h-[84px] items-start gap-3 rounded-2xl border border-line bg-white p-4 transition hover:border-primary-300 hover:bg-paper"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
            <MessagesSquare size={17} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-bold text-ink">Buka Forum</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">Diskusi dan berbagi pengetahuan.</span>
          </span>
        </Link>
        <Link
          href="/app/agenda"
          className="flex min-h-[84px] items-start gap-3 rounded-2xl border border-line bg-white p-4 transition hover:border-primary-300 hover:bg-paper"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
            <CalendarDays size={17} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-bold text-ink">Agenda</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">Kegiatan dan pelatihan.</span>
          </span>
        </Link>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-ink">Semua komunitas</h2>
          <span className="text-[11px] font-bold text-primary-700">{items.length}</span>
        </div>
        <KomunitasDirectory items={items} />
      </section>

      {populer.length ? (
        <section className="mt-6">
          <TopikPopulerRail items={populer} title="Diskusi populer" linkLabel="Lihat forum" linkHref="/forum?tab=populer" />
        </section>
      ) : null}
    </div>
  );
}
