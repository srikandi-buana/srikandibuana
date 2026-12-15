"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, Leaf, MapPin, MoreHorizontal, Star, UserCheck, UserPlus, Wrench } from "lucide-react";
import { Avatar, Badge } from "@/components/ui";
import { urlFotoProfil } from "@/lib/foto-orang";
import { toggleIkutiPengguna, toggleFavoritProfil, type KomunitasActionState } from "@/app/actions/komunitas";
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
  const [state, action, pending] = useActionState<KomunitasActionState, FormData>(
    toggleIkutiPengguna,
    { ok: true, message: "", diikuti: item.diikutiSaya },
  );
  const sedangDiikuti = state.diikuti ?? item.diikutiSaya;
  return (
    <form action={action} className="inline-flex flex-col items-start gap-1" aria-busy={pending}>
      <input type="hidden" name="diikuti_id" value={item.userId} />
      <input type="hidden" name="ikuti" value={sedangDiikuti ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending}
        aria-pressed={sedangDiikuti}
        aria-label={sedangDiikuti ? `Berhenti mengikuti ${item.nama}` : `Ikuti ${item.nama}`}
        className={`sb-btn ${sedangDiikuti ? "sb-btn-outline" : "sb-btn-primary"} !h-8 px-3 text-[11px] disabled:cursor-wait disabled:opacity-60`}
      >
        {pending ? "Menyimpan…" : sedangDiikuti ? <><Check size={12} aria-hidden /> Mengikuti</> : <><UserPlus size={12} aria-hidden /> Ikuti</>}
      </button>
      {state.message ? (
        <span role="status" className={state.ok ? "sr-only" : "max-w-48 text-[10px] leading-snug text-[var(--sb-danger)]"}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

/** Hiasan gelombang lembut di sudut kanan-atas kartu grid (dekoratif murni). */
function HiasanGelombang() {
  return (
    <svg
      className="pointer-events-none absolute right-0 top-0 h-24 w-48"
      viewBox="0 0 192 96"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden
    >
      <path d="M192 0v96H36C78 70 104 42 92 0z" fill="var(--sb-primary-50)" />
      <path d="M192 0v96h-84c34-28 54-58 46-96z" fill="var(--sb-primary-100)" />
      <path d="M192 0v56c-18-12-30-32-28-56z" fill="var(--sb-primary-200)" opacity=".45" />
    </svg>
  );
}

/** Menu titik-tiga kartu: lihat profil & salin tautan profil. */
function MenuKartu({ item, profil }: { item: DirektoriItem; profil: string | null }) {
  const [buka, setBuka] = useState(false);
  const [tersalin, setTersalin] = useState(false);
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setBuka((v) => !v)}
        className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-white hover:text-ink"
        aria-label={`Menu ${item.nama}`}
        aria-expanded={buka}
      >
        <MoreHorizontal size={15} aria-hidden />
      </button>
      {buka ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-10 cursor-default"
            aria-hidden
            tabIndex={-1}
            onClick={() => setBuka(false)}
          />
          <div className="absolute right-0 top-8 z-20 w-44 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-lg">
            <Link
              href={`/app/pesan?kepada=${item.userId}`}
              onClick={() => setBuka(false)}
              className="block px-3 py-1.5 text-[11px] font-medium text-ink hover:bg-primary-50"
            >
              Kirim Pesan
            </Link>
            {profil ? (
              <Link
                href={profil}
                onClick={() => setBuka(false)}
                className="block px-3 py-1.5 text-[11px] font-medium text-ink hover:bg-primary-50"
              >
                Lihat profil
              </Link>
            ) : null}
            <button
              type="button"
              onClick={async () => {
                if (!profil) return;
                try {
                  await navigator.clipboard.writeText(new URL(profil, window.location.origin).toString());
                  setTersalin(true);
                  window.setTimeout(() => {
                    setTersalin(false);
                    setBuka(false);
                  }, 1400);
                } catch {
                  setBuka(false);
                }
              }}
              className="block w-full px-3 py-1.5 text-left text-[11px] font-medium text-ink hover:bg-primary-50"
            >
              {tersalin ? "Tautan disalin ✓" : "Salin tautan profil"}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Chip({ value }: { value: string }) {
  return (
    <span className="inline-flex rounded-full border border-line bg-white px-2.5 py-[2px] text-[10.5px] font-semibold text-ink">
      {value}
    </span>
  );
}

function BagianData({
  icon,
  label,
  values,
}: {
  icon: React.ReactNode;
  label: string;
  values: string[];
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 text-[10.5px] font-semibold text-muted">
        <span className="text-primary-700" aria-hidden>{icon}</span> {label}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {values.slice(0, 3).map((value) => (
          <Chip key={value} value={value} />
        ))}
        {values.length > 3 ? <Chip value={`+${values.length - 3}`} /> : null}
        {!values.length ? <span className="text-[10.5px] text-muted2">Belum diisi</span> : null}
      </div>
    </div>
  );
}

function PeranPill({ peran }: { peran: string }) {
  return (
    <span className="inline-flex rounded-full border border-primary-200 bg-white px-2.5 py-[3px] text-[10.5px] font-semibold text-primary-800">
      {peran}
    </span>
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
  const avatar = <Avatar name={item.nama} size={48} photoSrc={urlFotoProfil(item.avatarAssetId)} />;
  const badge =
    item.status === "resmi" ? (
      <Badge tone="success">
        <UserCheck size={11} aria-hidden /> Anggota resmi
      </Badge>
    ) : (
      <Badge tone="neutral">Peserta komunitas</Badge>
    );

  const kepala = (
    <div className="flex items-start gap-3">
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
      <MenuKartu item={item} profil={profil} />
    </div>
  );

  const jejakAktivitas = (
    <p className="flex items-center gap-1 text-[10px] text-muted">
      <span
        aria-hidden
        className={`inline-block h-1.5 w-1.5 rounded-full ${item.aktivitasSosialPada && Date.now() - new Date(item.aktivitasSosialPada).getTime() < 7 * 86_400_000 ? "bg-[var(--sb-success)]" : "bg-[var(--sb-border)]"}`}
      />
      {labelAktivitas(item.aktivitasSosialPada)}
    </p>
  );

  const aksi = (
    <div className="flex items-center gap-1.5">
      <FavoritProfilButton item={item} />
      <IkutiPenggunaButton item={item} />
    </div>
  );

  if (tampilan === "list") {
    return (
      <article className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm transition duration-200 hover:border-primary-200 hover:shadow-md sm:flex-row sm:items-center">
        <div className="sm:w-[300px] sm:shrink-0">{kepala}</div>
        <div className="min-w-0 flex-1 space-y-2">
          {item.peranPengurus ? <PeranPill peran={item.peranPengurus} /> : null}
          <div className="rounded-xl border border-line bg-primary-50/70">
            <div className="p-2.5">
              <BagianData icon={<Leaf size={11} />} label="Minat" values={item.minat} />
            </div>
            <div className="border-t border-line p-2.5">
              <BagianData icon={<Wrench size={11} />} label="Keterampilan" values={item.keterampilan} />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 sm:w-[220px] sm:shrink-0 sm:flex-col sm:items-end">
          {jejakAktivitas}
          {aksi}
        </div>
      </article>
    );
  }

  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition duration-200 hover:border-primary-200 hover:shadow-md">
      <HiasanGelombang />
      <div className="relative px-4 pt-4">{kepala}</div>
      <div className="flex flex-1 flex-col px-4 pb-4">
        {item.peranPengurus ? (
          <p className="mt-3">
            <PeranPill peran={item.peranPengurus} />
          </p>
        ) : null}
        <div className="mt-3 grid grid-cols-2 rounded-xl border border-line bg-primary-50/70">
          <div className="p-3">
            <BagianData icon={<Leaf size={11} />} label="Minat" values={item.minat} />
          </div>
          <div className="border-l border-line p-3">
            <BagianData icon={<Wrench size={11} />} label="Keterampilan" values={item.keterampilan} />
          </div>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
          {jejakAktivitas}
          {aksi}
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
