"use client";

import Link from "next/link";
import { Check, Leaf, MapPin, Star, UserCheck, UserPlus, Wrench } from "lucide-react";
import { Avatar, Badge } from "@/components/ui";
import { toggleIkutiPengguna, toggleFavoritProfil } from "@/app/actions/komunitas";
import type { DirektoriItem } from "@/lib/direktori-anggota";

/** Status aktivitas sosial publik (kabar/topik/balasan/apresiasi) — kasar demi
 *  privasi kehadiran, dan BUKAN waktu login: login ≠ aktivitas sosial. */
function labelAktivitas(aktivitasSosial: string | null): string {
  if (!aktivitasSosial) return "Belum ada aktivitas publik";
  const selisih = Date.now() - new Date(aktivitasSosial).getTime();
  if (selisih < 86_400_000) return "Aktif berkomunitas hari ini";
  if (selisih < 7 * 86_400_000) return "Aktif berkomunitas minggu ini";
  if (selisih < 30 * 86_400_000) return "Aktif berkomunitas bulan ini";
  return "Jarang beraktivitas di komunitas";
}

/** Penanda favorit profil — pribadi, terpisah dari follow & keanggotaan. */
export function FavoritProfilButton({ item, compact }: { item: DirektoriItem; compact?: boolean }) {
  return (
    <form action={toggleFavoritProfil} className="inline-flex">
      <input type="hidden" name="target_id" value={item.userId} />
      <button
        type="submit"
        className={`sb-btn ${item.favoritSaya ? "sb-btn-primary" : "sb-btn-outline"} !h-8 w-8 !rounded-full !px-0 text-[11px]`}
        aria-label={item.favoritSaya ? `Hapus ${item.nama} dari favorit` : `Simpan ${item.nama} ke favorit`}
        title={item.favoritSaya ? "Favorit" : "Simpan ke favorit"}
      >
        <Star size={13} aria-hidden fill={item.favoritSaya ? "currentColor" : "none"} />
        {compact ? <span className="ml-1">{item.favoritSaya ? "Favorit" : "Simpan"}</span> : null}
      </button>
    </form>
  );
}

/** Ikuti / berhenti mengikuti pengguna — TERPISAH dari keanggotaan ("Bergabung")
 *  dan dari ikut komunitas (keputusan pengguna 2026-12-09). */
export function IkutiPenggunaButton({ item }: { item: DirektoriItem }) {
  return (
    <form action={toggleIkutiPengguna} className="inline-flex">
      <input type="hidden" name="diikuti_id" value={item.userId} />
      <button
        type="submit"
        className={`sb-btn ${item.diikutiSaya ? "sb-btn-outline" : "sb-btn-primary"} !h-8 px-3 text-[11px]`}
        aria-label={item.diikutiSaya ? `Berhenti mengikuti ${item.nama}` : `Ikuti ${item.nama}`}
      >
        {item.diikutiSaya ? <><Check size={12} aria-hidden /> Mengikuti</> : <><UserPlus size={12} aria-hidden /> Ikuti</>}
      </button>
    </form>
  );
}

function Chip({ value }: { value: string }) {
  return (
    <span className="rounded-full border border-line bg-paper px-2.5 py-[2px] text-[10.5px] font-semibold text-muted">
      {value}
    </span>
  );
}

function DeretanData({
  icon,
  label,
  values,
}: {
  icon: React.ReactNode;
  label: string;
  values: string[];
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="flex shrink-0 items-center gap-1 pt-[3px] text-[10.5px] font-semibold text-muted">
        <span className="text-primary-700" aria-hidden>{icon}</span> {label}
      </span>
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {values.slice(0, 3).map((value) => (
          <Chip key={value} value={value} />
        ))}
        {values.length > 3 ? <Chip value={`+${values.length - 3}`} /> : null}
        {!values.length ? <span className="text-[10.5px] text-muted2">Belum diisi</span> : null}
      </div>
    </div>
  );
}

/**
 * Kartu direktori anggota — nama (tautan profil), wilayah (provinsi), status
 * keanggotaan, peran pengurus, minat & keterampilan, aksi favorit + ikuti.
 * Tanpa telepon/email (data pribadi tidak tampil di direktori).
 */
export function DirektoriKartu({
  item,
  tampilan = "grid",
}: {
  item: DirektoriItem;
  tampilan?: "grid" | "list";
}) {
  const profil = item.personId ? `/app/anggota/profil/${item.personId}` : null;
  const avatar = <Avatar name={item.nama} size={48} />;
  const badge =
    item.status === "resmi" ? (
      <Badge tone="success">
        <UserCheck size={11} aria-hidden /> Anggota resmi
      </Badge>
    ) : (
      <Badge tone="neutral">Peserta komunitas</Badge>
    );

  return (
    <article
      className={
        tampilan === "list"
          ? "flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-center"
          : "flex h-full flex-col rounded-2xl border border-line bg-white p-4"
      }
    >
      <div className={`flex items-start gap-3 ${tampilan === "list" ? "sm:w-[260px] sm:shrink-0" : ""}`}>
        {profil ? (
          <Link href={profil} className="shrink-0 rounded-full" aria-label={`Profil ${item.nama}`}>
            {avatar}
          </Link>
        ) : (
          avatar
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="min-w-0 truncate text-[13.5px] font-bold text-ink">
              {profil ? <Link href={profil} className="hover:text-primary-800 hover:underline">{item.nama}</Link> : item.nama}
            </p>
            {badge}
          </div>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">
            <MapPin size={11} aria-hidden /> Wilayah: {item.provinsi || "Belum diisi"}
          </p>
        </div>
      </div>

      <div className={`min-w-0 space-y-1.5 ${tampilan === "list" ? "flex-1" : "mt-2.5"}`}>
        {item.peranPengurus ? (
          <p>
            <span className="inline-flex rounded-full border border-primary-200 px-2.5 py-[3px] text-[10.5px] font-semibold text-primary-800">
              {item.peranPengurus}
            </span>
          </p>
        ) : null}
        <DeretanData icon={<Leaf size={11} />} label="Minat" values={item.minat} />
        <DeretanData icon={<Wrench size={11} />} label="Keterampilan" values={item.keterampilan} />
      </div>

      <div
        className={
          tampilan === "list"
            ? "flex items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end"
            : "mt-auto flex items-center justify-between gap-2 border-t border-line pt-3"
        }
      >
        <p className="flex items-center gap-1 text-[10px] text-muted">
          <span
            aria-hidden
            className={`inline-block h-1.5 w-1.5 rounded-full ${item.aktivitasSosialPada && Date.now() - new Date(item.aktivitasSosialPada).getTime() < 7 * 86_400_000 ? "bg-[var(--sb-success)]" : "bg-[var(--sb-border)]"}`}
          />
          {labelAktivitas(item.aktivitasSosialPada)}
        </p>
        <div className="flex items-center gap-1.5">
          <FavoritProfilButton item={item} />
          <IkutiPenggunaButton item={item} />
        </div>
      </div>
    </article>
  );
}

export function DirektoriGrid({
  items,
  tampilan = "grid",
}: {
  items: DirektoriItem[];
  tampilan?: "grid" | "list";
}) {
  if (!items.length) {
    return (
      <p className="rounded-2xl border border-line bg-white px-5 py-10 text-center text-[12.5px] text-muted">
        Belum ada pengguna yang cocok dengan pencarian atau saringan ini.
      </p>
    );
  }
  return (
    <div className={tampilan === "list" ? "grid gap-3" : "grid gap-4 sm:grid-cols-2"}>
      {items.map((item) => (
        <DirektoriKartu key={item.userId} item={item} tampilan={tampilan} />
      ))}
    </div>
  );
}
