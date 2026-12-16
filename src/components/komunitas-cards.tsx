"use client";

import Link from "next/link";
import { WorkspaceTabs } from "@/components/workspace-tabs";
import { useMemo, useState, useActionState, useEffect, useRef } from "react";
import {
  Send, MessageCircle, Share2, Check, UserPlus, UserCheck, Search,
  MessagesSquare, Users, Flame, Clock3, Image as ImageIcon, Paperclip,
  Link2, FileText, X,
} from "lucide-react";
import { Avatar, Badge } from "@/components/ui";
import { urlFotoProfil } from "@/lib/foto-orang";
import { ForumSukaForm } from "@/components/forum-aksi";
import { gambarKategori } from "@/lib/komunitas-media";
import { buatKabar, ubahKabar, hapusKabar, toggleIkutiKategori, type KomunitasActionState } from "@/app/actions/komunitas";
import { ModalForm } from "@/components/modal-form";
import { ConfirmButton } from "@/components/confirm-button";
import type { FeedItem, KomunitasItem, LampiranItem, StatistikKomunitas } from "@/lib/komunitas-feed";

const AWAL: KomunitasActionState = { ok: false, message: "" };

/* ── Komposer kabar (feed Beranda) ─────────────────────────────────── */

export function KabarComposer({ nama, fotoSrc }: { nama: string; fotoSrc?: string | null }) {
  const [state, action, pending] = useActionState<KomunitasActionState, FormData>(buatKabar, AWAL);
  const formRef = useRef<HTMLFormElement | null>(null);
  const fotoInputRef = useRef<HTMLInputElement | null>(null);
  const dokInputRef = useRef<HTMLInputElement | null>(null);
  const [fotoFiles, setFotoFiles] = useState<File[]>([]);
  const [dokFiles, setDokFiles] = useState<File[]>([]);
  const [fotoUrls, setFotoUrls] = useState<string[]>([]);
  const [tautanOpen, setTautanOpen] = useState(false);

  // Pratinjau foto dibuat saat dipilih, dilepas saat dihapus/reset.
  useEffect(() => {
    const urls = fotoFiles.map((file) => URL.createObjectURL(file));
    setFotoUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [fotoFiles]);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setFotoFiles([]);
      setDokFiles([]);
      setTautanOpen(false);
    }
  }, [state.ok]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.delete("foto");
    data.delete("dokumen");
    for (const file of fotoFiles) data.append("foto", file);
    for (const file of dokFiles) data.append("dokumen", file);
    action(data);
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      aria-busy={pending}
      className="rounded-2xl border border-line bg-white p-4 shadow-[0_10px_30px_-24px_rgba(15,26,43,0.45)]"
    >
      <div className="flex items-start gap-3">
        <Avatar name={nama} size={44} photoSrc={fotoSrc} />
        <div className="min-w-0 flex-1">
          <textarea
            name="isi"
            rows={2}
            maxLength={2000}
            required
            placeholder="Apa yang ingin Anda bagikan kepada komunitas?"
            className="sb-input min-h-[52px] w-full resize-y text-[13px]"
          />

          {fotoUrls.length || dokFiles.length ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {fotoUrls.map((url, index) => (
                <span key={url} className="relative inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Pratinjau foto ${index + 1}`} className="h-16 w-16 rounded-lg border border-line object-cover" />
                  <button
                    type="button"
                    aria-label={`Hapus foto ${index + 1}`}
                    onClick={() => setFotoFiles((prev) => prev.filter((_, i) => i !== index))}
                    className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-ink text-white"
                  >
                    <X size={11} aria-hidden />
                  </button>
                </span>
              ))}
              {dokFiles.map((file, index) => (
                <span key={`${file.name}-${index}`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-[10.5px] font-semibold text-ink2">
                  <FileText size={11} aria-hidden /> {file.name}
                  <button
                    type="button"
                    aria-label={`Hapus dokumen ${file.name}`}
                    onClick={() => setDokFiles((prev) => prev.filter((_, i) => i !== index))}
                    className="text-muted hover:text-ink"
                  >
                    <X size={11} aria-hidden />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {tautanOpen ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Link2 size={13} className="text-muted" aria-hidden />
              <input
                name="tautan"
                type="url"
                maxLength={500}
                placeholder="https://contoh.org/artikel"
                className="sb-input min-h-9 min-w-[220px] flex-1 text-[12px]"
                aria-label="Alamat tautan"
              />
              <button type="button" onClick={() => setTautanOpen(false)} className="sb-btn sb-btn-ghost !h-8 px-2 text-[11px] text-muted">
                Hapus tautan
              </button>
            </div>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fotoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(event) => {
                  const dipilih = Array.from(event.target.files ?? []).slice(0, Math.max(0, 4 - fotoFiles.length));
                  setFotoFiles((prev) => [...prev, ...dipilih].slice(0, 4));
                  event.target.value = "";
                }}
              />
              <input
                ref={dokInputRef}
                type="file"
                accept="application/pdf,.docx,.xlsx,.pptx"
                multiple
                className="hidden"
                onChange={(event) => {
                  const dipilih = Array.from(event.target.files ?? []).slice(0, Math.max(0, 2 - dokFiles.length));
                  setDokFiles((prev) => [...prev, ...dipilih].slice(0, 2));
                  event.target.value = "";
                }}
              />
              <button type="button" onClick={() => fotoInputRef.current?.click()} className="sb-btn sb-btn-ghost !h-8 px-2.5 text-[11.5px]">
                <ImageIcon size={13} aria-hidden /> Foto
              </button>
              <button type="button" onClick={() => dokInputRef.current?.click()} className="sb-btn sb-btn-ghost !h-8 px-2.5 text-[11.5px]">
                <Paperclip size={13} aria-hidden /> Dokumen
              </button>
              <button type="button" onClick={() => setTautanOpen((v) => !v)} className="sb-btn sb-btn-ghost !h-8 px-2.5 text-[11.5px]">
                <Link2 size={13} aria-hidden /> Tautan
              </button>
            </div>
            <button className="sb-btn sb-btn-primary min-h-9" disabled={pending}>
              <Send size={14} aria-hidden /> {pending ? "Menerbitkan…" : "Terbitkan"}
            </button>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted2">
            Kabar tampil di feed komunitas dan tab Postingan profil Anda — lengkap dengan
            tautan, foto (maks 4), dan dokumen (maks 2, 3 MiB per berkas).
          </p>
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
  const [state, action, pending] = useActionState<KomunitasActionState, FormData>(
    toggleIkutiKategori,
    { ok: true, message: "", diikuti },
  );
  const sedangDiikuti = state.diikuti ?? diikuti;
  return (
    <form action={action} className="inline-flex flex-col items-start gap-1" aria-busy={pending}>
      <input type="hidden" name="kategori" value={slug} />
      <input type="hidden" name="ikuti" value={sedangDiikuti ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending}
        aria-pressed={sedangDiikuti}
        className={`sb-btn ${sedangDiikuti ? "sb-btn-outline" : "sb-btn-primary"} ${compact ? "min-h-8 px-3 text-[11px]" : "min-h-9 px-4 text-[12px]"} disabled:cursor-wait disabled:opacity-60`}
      >
        {pending ? "Menyimpan…" : sedangDiikuti ? <><Check size={13} aria-hidden /> Mengikuti</> : <><UserPlus size={13} aria-hidden /> Ikuti</>}
      </button>
      {state.message ? (
        <span role="status" className={state.ok ? "sr-only" : "max-w-44 text-[10px] leading-snug text-[var(--sb-danger)]"}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

function ukuranBerkas(bytes: number | null): string {
  if (!bytes) return "Berkas";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Lampiran kabar pada kartu feed — foto (kisi), tautan (kartu), dokumen (berkas). */
function LampiranKabar({ items }: { items: LampiranItem[] }) {
  const foto = items.filter((item) => item.jenis === "foto" && item.assetId);
  const tautan = items.filter((item) => item.jenis === "tautan" && item.url);
  const dokumen = items.filter((item) => item.jenis === "dokumen" && item.assetId);
  if (!foto.length && !tautan.length && !dokumen.length) return null;
  return (
    <div className="mt-3 space-y-2">
      {foto.length ? (
        <div className={`grid gap-1.5 overflow-hidden rounded-xl border border-line ${foto.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {foto.map((item) => (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={item.id}
              src={`/api/files/${item.assetId}?disposition=inline`}
              alt={item.judul}
              className="aspect-[3/2] w-full bg-paper object-cover"
            />
          ))}
        </div>
      ) : null}
      {tautan.map((item) => (
        <a
          key={item.id}
          href={item.url ?? "#"}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 rounded-xl border border-line bg-paper px-3 py-2.5 transition hover:border-primary-300"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-700">
            <Link2 size={14} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[12px] font-semibold text-ink">{item.judul}</span>
            <span className="block truncate text-[10.5px] text-muted">{item.url}</span>
          </span>
        </a>
      ))}
      {dokumen.map((item) => (
        <a
          key={item.id}
          href={`/api/files/${item.assetId}`}
          className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2 transition hover:border-primary-300"
        >
          <FileText size={16} className="shrink-0 text-primary-700" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink">{item.judul}</span>
          <span className="shrink-0 text-[10.5px] text-muted">{ukuranBerkas(item.sizeBytes)}</span>
          <span className="shrink-0 text-[11px] font-semibold text-primary-700">Unduh</span>
        </a>
      ))}
    </div>
  );
}

/** Aksi penulis pada kabar miliknya sendiri: sunting (popup) + hapus (konfirmasi). */
function KabarAksiPenulis({ item }: { item: FeedItem }) {
  const [stateHapus, actionHapus, pendingHapus] = useActionState<KomunitasActionState, FormData>(hapusKabar, AWAL);
  return (
    <div className="flex items-center gap-1">
      <ModalForm
        title="Sunting kabar"
        subtitle="Perubahan tersimpan untuk pembaca berikutnya."
        size="md"
        renderTrigger={(open) => (
          <button type="button" onClick={open} className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted">
            Sunting
          </button>
        )}
      >
        {(close) => <FormUbahKabar topikId={item.id} isi={item.isi} close={close} />}
      </ModalForm>
      <form action={actionHapus} className="inline-flex">
        <input type="hidden" name="topik_id" value={item.id} />
        <ConfirmButton
          title="Hapus kabar?"
          body="Kabar akan dihapus dari feed dan tidak dapat dipulihkan. Lanjutkan?"
          confirmLabel="Ya, hapus"
          className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted"
          disabled={pendingHapus}
        >
          {pendingHapus ? "Menghapus…" : "Hapus"}
        </ConfirmButton>
        {stateHapus.message ? (
          <span role="status" className={`ml-1 text-[10px] ${stateHapus.ok ? "text-[var(--sb-success)]" : "text-[var(--sb-danger)]"}`}>
            {stateHapus.message}
          </span>
        ) : null}
      </form>
    </div>
  );
}

function FormUbahKabar({ topikId, isi, close }: { topikId: string; isi: string; close: () => void }) {
  const [state, action, pending] = useActionState<KomunitasActionState, FormData>(ubahKabar, AWAL);
  useEffect(() => {
    if (state.ok) close();
  }, [state.ok, close]);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="topik_id" value={topikId} />
      <label className="block text-[11.5px] font-bold text-ink">
        Isi kabar
        <textarea name="isi" required minLength={1} maxLength={2000} rows={5} defaultValue={isi} className="sb-input mt-1 w-full resize-y text-[13px]" />
      </label>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary">
        {pending ? "Menyimpan…" : "Simpan perubahan"}
      </button>
      {state.message ? (
        <p role="status" className={`text-[11.5px] ${state.ok ? "text-[var(--sb-success)]" : "text-[var(--sb-danger)]"}`}>{state.message}</p>
      ) : null}
    </form>
  );
}

/* ── Kartu feed ────────────────────────────────────────────────────── */

export function FeedCard({ item, bolehKelola = false }: { item: FeedItem; bolehKelola?: boolean }) {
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
        <Avatar name={item.penulis} size={44} photoSrc={urlFotoProfil(item.penulisAvatarAssetId)} />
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
        <div className="flex items-center gap-2">
          {bolehKelola && isStatus ? <KabarAksiPenulis item={item} /> : null}
          {!isStatus ? <Badge tone="neutral">{item.jenis === "pengetahuan" ? "Pengetahuan" : item.jenis === "kolaborasi" ? "Kolaborasi" : "Diskusi"}</Badge> : null}
        </div>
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

      {item.lampiran.length ? <LampiranKabar items={item.lampiran} /> : null}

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
        <WorkspaceTabs
          ariaLabel="Tab direktori komunitas"
          items={TABS.map((item) => ({
            key: item.key,
            label: item.label,
            active: tab === item.key,
            onSelect: () => setTab(item.key),
            icon: item.key === "semua" ? <Users size={13} /> : undefined,
          }))}
        />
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
  title = "Topik Populer",
  linkLabel = "Lihat Semua →",
  linkHref = "/forum?tab=populer",
}: {
  items: { slug: string; judul: string; kategori: string; dilihat: number; balasan: number }[];
  title?: string;
  linkLabel?: string;
  linkHref?: string;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-ink">
        <Flame size={15} className="text-amber-500" aria-hidden /> {title}
        <Link href={linkHref} className="ml-auto text-[11px] font-semibold text-primary-700 hover:underline">
          {linkLabel}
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
