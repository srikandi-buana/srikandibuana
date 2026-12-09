import type { Metadata } from "next";
import Link from "next/link";
import { PencilLine, MessageCircle, Eye, Search, Flame, Megaphone, Lightbulb, MessagesSquare } from "lucide-react";
import { getIdentity } from "@/lib/session";
import {
  loadTopikDiskusi, loadKomunitasDirectory, loadTopikPopuler, loadStatistikKomunitas,
} from "@/lib/komunitas-feed";
import { gambarKategori } from "@/lib/komunitas-media";
import { Avatar, Badge, EmptyState, Notice } from "@/components/ui";
import { ForumSukaForm } from "@/components/forum-aksi";
import { TopikPopulerRail, IkutiButton } from "@/components/komunitas-cards";

/**
 * Forum Srikandi Buana — RUANG PERCAKAPAN (docs/ARSITEKTUR-KOMUNITAS.md §7).
 * Desain mengikuti rujukan UI/UX 2026-12-09: hero, tab, komposer, kartu topik
 * dengan media kategori, dan panel rail (topik populer + kategori + promo).
 * Tetap di shell publik sesuai permintaan penyesuaian UI 2026-12-06.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Forum Diskusi",
  description:
    "Ruang percakapan Komunitas & Forum Srikandi Buana — tanya, berbagi pengalaman, dan temukan jawaban bersama Kontributor lain.",
};

const TABS: { key: "semua" | "populer" | "terbaru" | "belum" | "ikuti"; label: string }[] = [
  { key: "semua", label: "Semua Topik" },
  { key: "populer", label: "Populer" },
  { key: "terbaru", label: "Terbaru" },
  { key: "belum", label: "Belum Dijawab" },
  { key: "ikuti", label: "Saya Ikuti" },
];

export default async function ForumPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; kategori?: string; q?: string }>;
}) {
  const params = await searchParams;
  const tab = TABS.some((t) => t.key === params.tab) ? (params.tab as (typeof TABS)[number]["key"]) : "semua";
  const kategori = params.kategori?.slice(0, 80);
  const q = params.q?.slice(0, 80);

  const identity = await getIdentity();
  const userId = identity?.userId ?? null;

  let topik: Awaited<ReturnType<typeof loadTopikDiskusi>> = [];
  let komunitas: Awaited<ReturnType<typeof loadKomunitasDirectory>> = [];
  let populer: Awaited<ReturnType<typeof loadTopikPopuler>> = [];
  let statistik: Awaited<ReturnType<typeof loadStatistikKomunitas>> | null = null;
  try {
    [topik, komunitas, populer, statistik] = await Promise.all([
      loadTopikDiskusi(userId, { tab, kategori, q }),
      loadKomunitasDirectory(userId),
      loadTopikPopuler(userId, 3),
      loadStatistikKomunitas(),
    ]);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[forum] Source unavailable", errorType);
  }
  const populerSlugs = new Set(populer.map((item) => item.slug));

  const tabHref = (key: string) =>
    `/forum?${new URLSearchParams({
      ...(key !== "semua" ? { tab: key } : {}),
      ...(kategori ? { kategori } : {}),
      ...(q ? { q } : {}),
    }).toString()}`;

  return (
    <div className="sb-shell py-8">
      {/* Hero — gaya mockup "Forum Diskusi Srikandi Buana" */}
      <section className="relative mb-5 overflow-hidden rounded-3xl bg-[var(--sb-primary-900)] text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/forum/hero.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[var(--sb-primary-900)] via-[var(--sb-primary-900)]/80 to-transparent" />
        <div className="relative flex flex-wrap items-center gap-5 p-6 sm:p-8">
          <MessagesSquare size={44} className="shrink-0 text-[var(--sb-accent-300)]" aria-hidden />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">
              Forum Diskusi Srikandi Buana
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-white/85">
              Diskusi, berbagi pengetahuan, dan mencari solusi bersama komunitas.
            </p>
          </div>
        </div>
      </section>

      {/* Tab + pencarian */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((item) => (
            <Link
              key={item.key}
              href={tabHref(item.key)}
              aria-current={tab === item.key}
              className={`min-h-[38px] rounded-full border px-4 py-1.5 text-[12px] font-semibold transition ${
                tab === item.key
                  ? "border-primary-700 bg-primary-700 text-white"
                  : "border-line bg-white text-ink2 hover:border-primary-300"
              }`}
            >
              {item.key === "semua" ? <MessagesSquare size={13} className="mr-1.5 inline align-[-2px]" /> : null}
              {item.label}
            </Link>
          ))}
        </div>
        <form action="/forum" className="ml-auto flex flex-wrap items-center gap-2">
          {tab !== "semua" ? <input type="hidden" name="tab" value={tab} /> : null}
          {kategori ? <input type="hidden" name="kategori" value={kategori} /> : null}
          <div className="relative min-w-[200px]">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted2" aria-hidden />
            <input
              name="q"
              defaultValue={q ?? ""}
              placeholder="Cari topik forum…"
              className="sb-input min-h-[38px] w-full pl-9 text-[12px]"
              aria-label="Cari topik forum"
            />
          </div>
          <select
            name="kategori"
            defaultValue={kategori ?? ""}
            className="sb-input min-h-[38px] text-[12px]"
            aria-label="Saring kategori"
          >
            <option value="">Semua kategori</option>
            {komunitas.map((item) => (
              <option key={item.slug} value={item.slug}>{item.nama}</option>
            ))}
          </select>
          <button className="sb-btn sb-btn-outline min-h-9 text-[12px]">Terapkan</button>
        </form>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {/* Komposer topik */}
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-3.5">
            <Avatar name={identity ? "Pengguna" : "Tamu"} size={40} />
            <Link
              href="/forum/tulis"
              className="sb-input flex min-h-[42px] flex-1 cursor-text items-center px-3.5 text-[12.5px] text-muted"
            >
              Mulai topik diskusi baru…
            </Link>
            <span className="rounded-full border border-line px-2.5 py-1 text-[10.5px] font-semibold text-muted">
              Publik
            </span>
            <Link href="/forum/tulis" className="sb-btn sb-btn-primary min-h-9">
              <PencilLine size={14} aria-hidden /> Posting
            </Link>
          </div>

          {topik.length === 0 ? (
            <EmptyState
              icon={<MessagesSquare size={24} />}
              title={tab === "belum" ? "Semua topik sudah terjawab" : tab === "ikuti" ? "Belum ada topik dari komunitas yang Anda ikuti" : "Belum ada topik"}
              body={
                tab === "belum"
                  ? "Tidak ada topik yang menunggu jawaban saat ini."
                  : tab === "ikuti"
                    ? "Ikuti komunitas dari halaman Komunitas untuk melihat diskusinya di sini."
                    : "Jadilah yang pertama memulai percakapan di forum komunitas."
              }
              action={tab === "ikuti" ? { href: "/app/komunitas", label: "Jelajahi komunitas" } : { href: "/forum/tulis", label: "Tulis topik pertama" }}
            />
          ) : (
            <ul className="space-y-3">
              {topik.map((t) => (
                <li
                  key={t.slug}
                  className={`flex flex-wrap gap-3.5 rounded-2xl border border-line bg-white p-3.5 shadow-[0_10px_30px_-24px_rgba(15,26,43,0.45)] ${
                    populerSlugs.has(t.slug) ? "border-l-[3px] border-l-[var(--sb-accent-300)]" : ""
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={gambarKategori(t.kategoriSlug)}
                    alt=""
                    className="h-20 w-28 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-[220px] flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="success">{t.kategori}</Badge>
                      {populerSlugs.has(t.slug) ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-[2px] text-[10px] font-bold text-amber-600">
                          <Flame size={10} aria-hidden /> Populer
                        </span>
                      ) : null}
                      <span className="ml-auto text-[10.5px] text-muted">{t.waktu}</span>
                    </div>
                    <h2 className="mt-1.5 text-[14px] font-bold leading-snug text-ink">
                      <Link href={`/forum/topik/${t.slug}`} className="hover:text-primary-700 hover:underline">
                        {t.judul}
                      </Link>
                    </h2>
                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-muted">{t.isi}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10.5px] text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Avatar name={t.penulis} size={18} /> {t.penulis}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye size={11} aria-hidden /> {t.dilihat} anggota melihat
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle size={11} aria-hidden /> {t.jumlahBalasan} komentar
                      </span>
                      <span className="ml-auto">
                        <ForumSukaForm tipe="topik" targetId={t.id} topikSlug={t.slug} jumlah={t.jumlahSuka} disukai={t.disukaiSaya} />
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4">
            <Notice tone="info">
              Pengumuman resmi dan agenda kegiatan komunitas ada di{" "}
              <Link href="/komunitas" className="font-semibold underline underline-offset-2">
                Halaman Komunitas
              </Link>
              . Forum adalah ruang percakapannya.
            </Notice>
          </div>
        </div>

        {/* Rail kanan */}
        <div className="space-y-4">
          {populer.length ? <TopikPopulerRail items={populer} /> : null}

          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <Megaphone size={15} className="text-primary-700" aria-hidden /> Kategori Forum
              <Link href="/app/komunitas" className="ml-auto text-[11px] font-semibold text-primary-700 hover:underline">
                Lihat Semua →
              </Link>
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {komunitas.slice(0, 6).map((item) => (
                <Link
                  key={item.slug}
                  href={`/forum?kategori=${item.slug}`}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                    kategori === item.slug
                      ? "border-primary-700 bg-primary-700 text-white"
                      : "border-line bg-white text-ink2 hover:border-primary-300"
                  }`}
                >
                  {item.nama} ({item.jumlahTopik})
                </Link>
              ))}
            </div>
            <div className="mt-3 space-y-1.5">
              {komunitas.slice(0, 3).map((item) => (
                <div key={item.slug} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[10.5px] text-muted">Ikuti {item.nama}</span>
                  <IkutiButton slug={item.slug} diikuti={item.diikuti} compact />
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-line bg-[var(--sb-primary-900)] text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/forum/kategori-pelatihan.jpg" alt="" className="h-24 w-full object-cover opacity-55" />
            <div className="p-4">
              <h2 className="flex items-center gap-1.5 text-[13px] font-bold">
                <Lightbulb size={15} className="text-[var(--sb-accent-300)]" aria-hidden /> Ide Anda Berarti!
              </h2>
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/80">
                Mari bersama membangun komunitas yang lebih baik — mulai dari satu topik.
              </p>
              <Link
                href="/forum/tulis"
                className="sb-btn sb-btn-accent mt-3 min-h-9"
              >
                Buat Topik Sekarang <Flame size={13} aria-hidden />
              </Link>
            </div>
          </section>

          {statistik ? (
            <section className="rounded-2xl border border-line bg-white p-4">
              <h2 className="mb-2 text-[13px] font-bold text-ink">Forum dalam angka</h2>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["Topik", statistik.totalTopik],
                  ["Balasan hari ini", statistik.diskusiHariIni],
                  ["Komunitas", statistik.totalKomunitas],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-xl border border-line bg-paper px-2 py-2.5">
                    <p className="font-display text-lg font-semibold leading-none text-ink">{value}</p>
                    <p className="mt-1 text-[9.5px] text-muted">{label}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
