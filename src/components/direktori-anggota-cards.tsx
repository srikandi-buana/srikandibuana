"use client";

import Link from "next/link";
import { Check, MapPin, Star, UserCheck, UserPlus } from "lucide-react";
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
        className={`sb-btn ${item.favoritSaya ? "sb-btn-primary" : "sb-btn-ghost"} ${compact ? "!h-8 px-2.5" : "!h-8 w-8 !px-0"} text-[11px]`}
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

/** Kartu direktori anggota — nama, wilayah, status keanggotaan, minat.
 *  Tanpa telepon/email (data pribadi tidak tampil di direktori). */
export function DirektoriKartu({ item }: { item: DirektoriItem }) {
  const lokasi = [item.desa, item.kabupaten].filter(Boolean).join(" · ") || "Wilayah belum diisi";
  return (
    <article className="flex h-full flex-col rounded-2xl border border-line bg-white p-4 shadow-[0_10px_30px_-24px_rgba(15,26,43,0.45)]">
      <div className="flex items-start gap-3">
        <Avatar name={item.nama} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-bold text-ink">{item.nama}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
            <MapPin size={11} aria-hidden /> {lokasi}
          </p>
        </div>
        {item.status === "resmi" ? (
          <Badge tone="success">
            <UserCheck size={11} aria-hidden /> Anggota resmi
          </Badge>
        ) : (
          <Badge tone="neutral">Peserta komunitas</Badge>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {item.peranPengurus ? <Badge tone="success">{item.peranPengurus}</Badge> : null}
        {item.minat.slice(0, 3).map((minat) => (
          <span key={minat} className="rounded-full border border-line bg-paper px-2 py-[2px] text-[10px] font-semibold text-muted">
            {minat}
          </span>
        ))}
        {!item.minat.length && !item.peranPengurus ? (
          <span className="text-[10.5px] text-muted2">KWT · Srikandi Buana</span>
        ) : null}
      </div>

      {item.komunitasDiikuti.length ? (
        <p className="mt-1.5 truncate text-[10.5px] text-muted">
          Komunitas diikuti: {item.komunitasDiikuti.slice(0, 2).join(", ")}
          {item.komunitasDiikuti.length > 2 ? ` +${item.komunitasDiikuti.length - 2}` : ""}
        </p>
      ) : null}
      <p className="mt-1.5 flex items-center gap-1 text-[10.5px] text-muted">
        <span
          aria-hidden
          className={`inline-block h-1.5 w-1.5 rounded-full ${item.aktivitasSosialPada && Date.now() - new Date(item.aktivitasSosialPada).getTime() < 7 * 86_400_000 ? "bg-[var(--sb-success)]" : "bg-[var(--sb-border)]"}`}
        />
        {labelAktivitas(item.aktivitasSosialPada)}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <p className="text-[10.5px] text-muted">
          {item.jumlahPengikut} pengikut <span aria-hidden>·</span> {item.jumlahMengikuti} mengikuti
        </p>
        <div className="flex items-center gap-1">
          <FavoritProfilButton item={item} />
          <IkutiPenggunaButton item={item} />
          {item.personId ? (
            <Link href={`/app/anggota/profil/${item.personId}`} className="sb-btn sb-btn-ghost !h-8 px-3 text-[11px]">
              Lihat profil
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function DirektoriGrid({ items }: { items: DirektoriItem[] }) {
  if (!items.length) {
    return (
      <p className="rounded-2xl border border-line bg-white px-5 py-10 text-center text-[12.5px] text-muted">
        Belum ada pengguna yang cocok dengan pencarian atau saringan ini.
      </p>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <DirektoriKartu key={item.userId} item={item} />
      ))}
    </div>
  );
}
