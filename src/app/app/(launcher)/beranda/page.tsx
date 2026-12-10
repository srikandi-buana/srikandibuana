import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, MapPin, Clock3, ArrowRight, Sparkles } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { loadSelfProfile } from "@/lib/self-profile";
import { loadFeedSaya, loadKomunitasDirectory, loadTopikPopuler } from "@/lib/komunitas-feed";
import { loadMemberAreaData } from "@/lib/member-area";
import { urlFotoProfil } from "@/lib/foto-orang";
import { formatDateID } from "@/lib/format";
import {
  KabarComposer, FeedCard, KomunitasRail, TopikPopulerRail, StatistikRail,
} from "@/components/komunitas-cards";
import { WorkspaceHero, HeroAction } from "@/components/workspace-hero";

export const metadata: Metadata = { title: "Beranda" };

/**
 * Beranda komunitas (mockup feed 2026-12-09): komposer kabar + feed interaksi
 * nyata (topik, kabar, suka, komentar) dengan rail komunitas pilihan dan agenda.
 */
export default async function BerandaKomunitasPage() {
  const identity = await requireIdentity();

  let nama = "Anggota";
  let feed: Awaited<ReturnType<typeof loadFeedSaya>> = [];
  let komunitas: Awaited<ReturnType<typeof loadKomunitasDirectory>> = [];
  let populer: Awaited<ReturnType<typeof loadTopikPopuler>> = [];
  let agenda: { id: string; title: string; date: string; timeLabel: string | null; location: string | null }[] = [];
  try {
    const profile = await loadSelfProfile(identity);
    nama = profile?.preferredName || profile?.legalName || nama;
  } catch {
    /* profil tidak wajib untuk menampilkan feed */
  }
  try {
    [feed, komunitas, populer] = await Promise.all([
      loadFeedSaya(identity.userId, 20),
      loadKomunitasDirectory(identity.userId),
      loadTopikPopuler(identity.userId, 3),
    ]);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[beranda-komunitas] Source unavailable", errorType);
  }
  try {
    const area = await loadMemberAreaData(identity);
    agenda = area.events.slice(0, 3);
  } catch {
    agenda = [];
  }

  const komunitasPilihan = [...komunitas]
    .sort((a, b) => Number(b.diikuti) - Number(a.diikuti) || b.jumlahTopik - a.jumlahTopik)
    .slice(0, 3);

  return (
    <div className="pb-10">
      {/* Hero banner — widget WorkspaceHero (mockup "Bersama Tumbuh, Bersama Berdaya.") */}
      <WorkspaceHero
        eyebrow="Srikandi Buana"
        title="Bersama Tumbuh, Bersama Berdaya."
        description="Ruang digital untuk organisasi, komunitas, kolaborasi, dan pemberdayaan perempuan."
        actions={
          <HeroAction href="/app/komunitas">
            Jelajahi komunitas <ArrowRight size={15} aria-hidden />
          </HeroAction>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Kolom utama — komposer + feed */}
        <div className="space-y-4">
          <KabarComposer nama={nama} fotoSrc={urlFotoProfil(identity.avatarAssetId)} />

          {feed.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center">
              <Sparkles size={20} className="mx-auto text-muted2" aria-hidden />
              <p className="mt-2 text-[13px] font-semibold text-ink">Belum ada kabar di feed</p>
              <p className="mx-auto mt-1 max-w-md text-[11.5px] leading-relaxed text-muted">
                Bagikan kabar pertama Anda, atau mulai diskusi di Forum — interaksi Anda akan
                tampil di sini.
              </p>
              <Link href="/forum" className="sb-btn sb-btn-outline mt-4 min-h-9 text-[12px]">
                Buka Forum
              </Link>
            </div>
          ) : (
            feed.map((item) => (
              <FeedCard key={item.id} item={item} bolehKelola={item.penulisId === identity.userId} />
            ))
          )}
        </div>

        {/* Rail kanan */}
        <div className="space-y-4">
          <KomunitasRail items={komunitasPilihan} title="Komunitas pilihan" href="/app/komunitas" />

          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <CalendarDays size={15} className="text-primary-700" aria-hidden /> Agenda mendatang
              <Link href="/app/anggota/agenda" className="ml-auto text-[11px] font-semibold text-primary-700 hover:underline">
                Lihat semua →
              </Link>
            </h2>
            {agenda.length ? (
              <ul className="space-y-2.5">
                {agenda.map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary-200 bg-primary-50 text-center leading-none">
                      <span className="text-[9px] font-bold uppercase text-primary-700">
                        {formatDateID(item.date).split(" ")[1]?.slice(0, 3) ?? "AGENDA"}
                      </span>
                      <span className="text-[13px] font-bold text-primary-800">
                        {Number(item.date.split("-")[2] ?? 0)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-ink">{item.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-muted">
                        {item.timeLabel ? (
                          <span className="inline-flex items-center gap-1"><Clock3 size={10} aria-hidden /> {item.timeLabel}</span>
                        ) : null}
                        {item.location ? (
                          <span className="inline-flex items-center gap-1"><MapPin size={10} aria-hidden /> {item.location}</span>
                        ) : null}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-muted">Belum ada agenda mendatang yang dibagikan kepada Anda.</p>
            )}
          </section>

          {populer.length ? <TopikPopulerRail items={populer} /> : null}
        </div>
      </div>
    </div>
  );
}
