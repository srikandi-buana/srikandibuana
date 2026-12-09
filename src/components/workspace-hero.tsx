import Link from "next/link";
import type { ReactNode } from "react";

/**
 * WorkspaceHero — satu-satunya widget hero ruang kerja (2026-12-09).
 * Semua halaman Jelajahi (Beranda, Komunitas, Forum, Produk) memakai widget
 * ini agar ukuran & posisi (padding, skala tipografi, jarak, radius, chip)
 * konsisten dari satu sumber yang sama.
 */
export function WorkspaceHero({
  eyebrow,
  title,
  description,
  image,
  leading,
  chips,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  /** Gambar latar (opacity + gradien overlay standar). Tanpa gambar: cincin dekoratif. */
  image?: string;
  /** Ikon/aksen di kiri blok teks (mis. ikon Forum). */
  leading?: ReactNode;
  /** Baris chip statistik — pakai HeroStat agar ukuran chip seragam. */
  chips?: ReactNode;
  /** Baris aksi (tautan/tombol standar sb-btn). */
  actions?: ReactNode;
}) {
  return (
    <section className="relative mb-5 overflow-hidden rounded-3xl bg-[var(--sb-primary-900)] text-white">
      {image ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[var(--sb-primary-900)] via-[var(--sb-primary-900)]/85 to-transparent" />
        </>
      ) : (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-20 h-80 w-80 rounded-full border-[40px] border-white/5" />
          <div aria-hidden="true" className="pointer-events-none absolute right-24 top-6 h-40 w-40 rounded-full border-[24px] border-[var(--sb-accent-300)]/15" />
        </>
      )}
      <div className="relative flex flex-wrap items-center gap-5 p-6 sm:p-9">
        {leading ? <div className="shrink-0">{leading}</div> : null}
        <div className="min-w-0 flex-1">
          {eyebrow ? (
            <p className="text-xs font-semibold uppercase tracking-[.22em] text-[var(--sb-accent-300)]">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="mt-2 max-w-2xl font-display text-2xl font-semibold leading-tight sm:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/80">{description}</p>
          ) : null}
          {chips ? <div className="mt-5 flex flex-wrap gap-2.5">{chips}</div> : null}
          {actions ? <div className="mt-5 flex flex-wrap gap-2.5">{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}

/** Chip statistik hero — ukuran seragam di semua hero ruang kerja. */
export function HeroStat({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs">
      {icon}
      <b className="text-[13px]">{value}</b> {label}
    </span>
  );
}

/** Aksi hero (tautan) — pill kontras di atas banner, ukuran seragam. */
export function HeroAction({ href, children, variant = "outline" }: { href: string; children: ReactNode; variant?: "outline" | "accent" }) {
  return (
    <Link
      href={href}
      className={
        variant === "accent"
          ? "sb-btn sb-btn-accent min-h-11 px-5 text-sm font-bold"
          : "sb-btn min-h-11 border-white/30 px-5 text-sm font-semibold text-white hover:bg-white/10"
      }
    >
      {children}
    </Link>
  );
}
