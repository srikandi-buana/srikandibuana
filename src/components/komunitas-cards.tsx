"use client";

import Link from "next/link";
import { useMemo, useState, useActionState, useEffect, useRef } from "react";
import {
  Send, MessageCircle, Share2, Check, UserPlus, UserCheck, Search,
  MessagesSquare, Users, Flame, Clock3,
} from "lucide-react";
import { Avatar, Badge } from "@/components/ui";
import { ForumSukaForm } from "@/components/forum-aksi";
import { gambarKategori } from "@/lib/komunitas-media";
import { buatKabar, toggleIkutiKategori, type KomunitasActionState } from "@/app/actions/komunitas";
import type { FeedItem, KomunitasItem, StatistikKomunitas } from "@/lib/komunitas-feed";

const AWAL: KomunitasActionState = { ok: false, message: "" };

/* ── Komposer kabar (feed Beranda) ─────────────────────────────────── */

export function KabarComposer({ nama }: { nama: string }) {
  const [state, action, pending] = useActionState<KomunitasActionState, FormData>(buatKabar, AWAL);
  const formRef = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  return (
    <form ref={formRef} action={action} className="rounded-2xl border border-line bg-white p-4 shadow-[0_10px_30px_-24px_rgba(15,26,43,0.45)]">
      <div className="flex items-start gap-3">
        <Avatar name={nama} size={44} />
        <div className="min-w-0 flex-1">
          <textarea
            name="isi"
            rows={2}
            maxLength={2000}
            required
            placeholder="Apa yang ingin Anda bagikan kepada komunitas?"
            className="sb-input min-h-[52px] w-full resize-y text-[13px]"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10.5px] leading-relaxed text-muted2">
              Kabar tampil di feed komunitas dan tab Postingan profil Anda. Tautan, foto, dan
              dokumen menyusul pada tahap berikutnya.
            </p>
            <button className="sb-btn sb-btn-primary min-h-9" disabled={pending}>
              <Send size={14} aria-hidden /> {pending ? "Menerbitkan…" : "Terbitkan"}
            </button>
          </div>
          {state.message ? (
            <p role="status" className={`mt-2 text-[11.5px] ${state.ok ? "text-[var(--sb-success)]" : "text-[var(--sb-danger)]"}`}>
              {state.message}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}

/* ── Tombol ikuti komunitas ────────────────────────────────────────── */

export function IkutiButton({ slug, diikuti, compact = false }: { slug: string; diikuti: boolean; compact?: boolean }) {
  return (
    <form action={toggleIkutiKategori} className="inline-flex">
      <input type="hidden" name="kategori" value={slug} />
      <button
        className={`sb-btn ${diikuti ? "sb-btn-outline" : "sb-btn-primary"} ${compact ? "min-h-8 px-3 text-[11px]" : "min-h-9 px-4 text-[12px]"}`}
      >
        {diikuti ? <><Check size={13} aria-hidden /> Mengikuti</> : <><UserPlus size={13} aria-hidden /> Ikuti</>}
      </button>
    </form>
  );
}

/* ── Kartu feed ────────────────────────────────────────────────────── */

export function FeedCard({ item }: { item: FeedItem }) {
  const [disalin, setDisalin] = useState(false);
  const isStatus = item.jenis === "status";
  useEffect(() => {
    if (!disalin) return;
    const timer = setTimeout(() => setDisalin(false), 2000);
    return () => clearTimeout(timer);
  }, [disalin]);

  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-[0_10px_30px_-24px_rgba(15,26,43,0.45)]">
      <header className="flex flex-wrap items-center gap-3">
        <Avatar name={item.penulis} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-bold text-ink">{item.penulis}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            Anggota komunitas <span aria-hidden>·</span> {item.waktu} <span aria-hidden>·</span>
            <span className="rounded-full border border-line px-2 py-[1px] text-[10px] font-semibold text-muted">Publik</span>
            {!isStatus ? (
              <Link href={`/forum?kategori=${item.kategoriSlug}`} className="rounded-full border border-primary-200 bg-primary-50 px-2 py-[1px] text-[10px] font-semibold text-primary-700">
                {item.kategori}
              </Link>
            ) : null}
          </p>
        </div>
        {!isStatus ? <Badge tone="neutral">{item.jenis === "pengetahuan" ? "Pengetahuan" : item.jenis === "kolaborasi" ? "Kolaborasi" : "Diskusi"}</Badge> : null}
      </header>

      <div className="mt-3">
        {isStatus ? (
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink2">{item.isi}</p>
        ) : (
          <>
            <h3 className="text-[14px] font-bold leading-snug text-ink">
              <Link href={`/forum/topik/${item.slug}`} className="hover:text-primary-700 hover:underline">
                {item.judul}
              </Link>
            </h3>
            <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[12.5px] leading-relaxed text-muted">{item.isi}</p>
          </>
        )}
      </div>

      <footer className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
        <ForumSukaForm tipe="topik" targetId={item.id} topikSlug={item.slug} jumlah={item.jumlahSuka} disukai={item.disukaiSaya} />
        <Link
          href={`/forum/topik/${item.slug}`}
          className="sb-btn sb-btn-ghost min-h-8 px-2.5 text-[11.5px] text-muted hover:text-primary-700"
        >
          <MessageCircle size={13} aria-hidden /> {item.jumlahBalasan} Komentar
        </Link>
        <button
          type="button"
          onClick={() => {
            const url = `${window.location.origin}/forum/topik/${item.slug}`;
            void navigator.clipboard?.writeText(url).then(() => setDisalin(true));
          }}
          className="sb-btn sb-btn-ghost min-h-8 px-2.5 text-[11.5px] text-muted hover:text-primary-700"
        >
          {disalin ? <><Check size={13} aria-hidden /> Tautan disalin</> : <><Share2 size={13} aria-hidden /> Bagikan</>}
        </button>
      </footer>
    </article>
  );
}

/* ── Panel rail: komunitas pilihan / terpopuler ────────────────────── */

export function KomunitasRail({
  items,
  title,
  href,
}: {
  items: KomunitasItem[];
  title: string;
  href?: string;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <header className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
          <Users size={15} className="text-primary-700" aria-hidden /> {title}
        </h2>
        {href ? (
          <Link href={href} className="text-[11px] font-semibold text-primary-700 hover:underline">
            Lihat semua →
          </Link>
        ) : null}
      </header>
      <ul className="space-y-2.5">
        {items.map((item) => (
          <li key={item.slug} className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={gambarKategori(item.slug)} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-bold text-ink">{item.nama}</p>
              <p className="text-[10.5px] text-muted">{item.jumlahTopik} topik · {item.jumlahPengikut} pengikut</p>
            </div>
            <IkutiButton slug={item.slug} diikuti={item.diikuti} compact />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── Panel rail: statistik nyata ───────────────────────────────────── */

export function StatistikRail({ statistik }: { statistik: StatistikKomunitas }) {
  const items = [
    { label: "Total Komunitas", value: statistik.totalKomunitas, icon: <Users size={15} className="text-primary-700" /> },
    { label: "Anggota Terdaftar", value: statistik.totalAnggota, icon: <Users size={15} className="text-emerald-600" /> },
    { label: "Topik Diskusi", value: statistik.totalTopik, icon: <MessagesSquare size={15} className="text-amber-600" /> },
    { label: "Balasan Hari Ini", value: statistik.diskusiHariIni, icon: <Flame size={15} className="text-rose-500" /> },
  ];
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-ink">
        <MessagesSquare size={15} className="text-primary-700" aria-hidden /> Statistik Komunitas
      </h2>
      <div className="grid grid-cols-2 gap-2.5">
        {items.map((item) => (
          <div key={item.label} className="rounded-xl border border-line bg-paper px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              {item.icon}
              <p className="font-display text-lg font-semibold leading-none text-ink">{item.value}</p>
            </div>
            <p className="mt-1 text-[10px] text-muted">{item.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── Direktori komunitas (halaman /app/komunitas) ──────────────────── */

const TABS = [
  { key: "semua", label: "Semua Komunitas" },
  { key: "populer", label: "Populer" },
  { key: "terbaru", label: "Terbaru" },
  { key: "saya", label: "Saya Ikuti" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export function KomunitasDirectory({ items }: { items: KomunitasItem[] }) {
  const [tab, setTab] = useState<TabKey>("semua");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    let list = [...items];
    if (tab === "populer") list.sort((a, b) => b.jumlahTopik - a.jumlahTopik);
    if (tab === "terbaru") list.sort((a, b) => (b.aktivitasTerakhir ?? "").localeCompare(a.aktivitasTerakhir ?? ""));
    if (tab === "saya") list = list.filter((item) => item.diikuti);
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (item) =>
          item.nama.toLowerCase().includes(q) ||
          (item.deskripsi ?? "").toLowerCase().includes(q),
      );
    }
    return list;
  }, [items, tab, query]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              aria-pressed={tab === item.key}
              className={`min-h-[38px] rounded-full border px-4 text-[12px] font-semibold transition ${
                tab === item.key
                  ? "border-primary-700 bg-primary-700 text-white"
                  : "border-line bg-white text-ink2 hover:border-primary-300"
              }`}
            >
              {item.key === "semua" ? <Users size={13} className="mr-1.5 inline align-[-2px]" /> : null}
              {item.label}
            </button>
          ))}
        </div>
        <div className="relative ml-auto min-w-[220px] flex-1 sm:max-w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted2" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari komunitas…"
            className="sb-input min-h-[38px] w-full pl-9 text-[12px]"
            aria-label="Cari komunitas"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line bg-white px-4 py-8 text-center text-[12px] text-muted">
          {tab === "saya"
            ? "Anda belum mengikuti komunitas mana pun. Tekan Ikuti pada kartu komunitas."
            : "Tidak ada komunitas yang cocok dengan pencarian Anda."}
        </p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => {
            const badges: string[] = [];
            if (item.diikuti) badges.push("Diikuti");
            if (item.jumlahTopik > 0 && item.aktivitasTerakhir) badges.push("Aktif");
            return (
              <article key={item.slug} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_10px_30px_-24px_rgba(15,26,43,0.45)]">
                <div className="relative h-32">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={gambarKategori(item.slug)} alt="" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
                  {badges.length ? (
                    <div className="absolute right-2 top-2 flex flex-wrap gap-1.5">
                      {badges.map((badge) => (
                        <span
                          key={badge}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            badge === "Diikuti" ? "bg-primary-700 text-white" : "bg-white/95 text-primary-800"
                          }`}
                        >
                          {badge}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="text-[14px] font-bold leading-snug text-ink">{item.nama}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-muted">
                    <span className="inline-flex items-center gap-1"><Users size={11} aria-hidden /> {item.jumlahPengikut} pengikut</span>
                    <span aria-hidden>·</span>
                    <span className="inline-flex items-center gap-1"><MessagesSquare size={11} aria-hidden /> {item.jumlahTopik} topik</span>
                    <span aria-hidden>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock3 size={11} aria-hidden />
                      {item.aktivitasTerakhir ? `Aktif ${item.aktivitasTerakhir.slice(0, 10)}` : "Belum ada topik"}
                    </span>
                  </p>
                  <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-muted">
                    {item.deskripsi ?? "Komunitas diskusi Srikandi Buana."}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 pt-1">
                    <Link href={`/forum?kategori=${item.slug}`} className="sb-btn sb-btn-outline min-h-9 px-3.5 text-[11.5px]">
                      Lihat Detail
                    </Link>
                    <IkutiButton slug={item.slug} diikuti={item.diikuti} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Panel rail: topik populer (forum & feed) ──────────────────────── */

export function TopikPopulerRail({
  items,
}: {
  items: { slug: string; judul: string; kategori: string; dilihat: number; balasan: number }[];
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-ink">
        <Flame size={15} className="text-amber-500" aria-hidden /> Topik Populer
        <Link href="/forum?tab=terpopuler" className="ml-auto text-[11px] font-semibold text-primary-700 hover:underline">
          Lihat Semua →
        </Link>
      </h2>
      <ol className="space-y-2.5">
        {items.map((item, index) => (
          <li key={item.slug} className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary-50 text-[10px] font-bold text-primary-700">
              {index + 1}
            </span>
            <div className="min-w-0">
              <Link href={`/forum/topik/${item.slug}`} className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-ink hover:text-primary-700">
                {item.judul}
              </Link>
              <p className="mt-0.5 text-[10px] text-muted">
                {item.dilihat} dilihat · {item.balasan} komentar · {item.kategori}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
