import type { Tone } from "@/lib/tone";

/**
 * Satu sumber palet tint untuk kartu ringkasan (StatCard, KpiStrip) dan aksen
 * kategori berwarna (tile cepat, ikon aktivitas, lencana pencarian).
 *
 * Sebelumnya palet ini terserbar di dua peta paralel (TINT di ui.tsx dan
 * KPI_TINT di dash-kit.tsx) dengan hex hardcoded per nada. Semua nilai kini
 * diturunkan dari token tema (--sb-*) lewat color-mix, sehingga setiap preset
 * tema otomatis ikut berubah tanpa menyimpan warna mentah di komponen.
 */

/** color-mix dari dua token — tetap di dalam keluarga warna tema. */
const mix = (a: string, b: string, pct: number) => `color-mix(in srgb, ${a} ${pct}%, ${b})`;

/**
 * Nada kartu ringkasan. `bg` = latar pastel, `icon` = warna ikon/label kuat,
 * `value` = warna angka yang lebih gelap.
 */
export const STAT_TINT: Record<Tone, { bg: string; icon: string; value: string }> = {
  success: {
    bg: "var(--sb-tint-green)",
    icon: "var(--sb-primary-700)",
    value: mix("var(--sb-primary-700)", "var(--sb-ink)", 42),
  },
  info: {
    bg: "var(--sb-tint-blue)",
    icon: "var(--sb-data-blue)",
    value: mix("var(--sb-data-blue)", "var(--sb-ink)", 42),
  },
  warning: {
    bg: "var(--sb-tint-amber)",
    icon: "var(--sb-accent-700)",
    value: mix("var(--sb-accent-700)", "var(--sb-ink)", 42),
  },
  accent: {
    bg: "var(--sb-tint-violet)",
    icon: "var(--sb-data-violet)",
    value: "var(--sb-data-violet-deep)",
  },
  danger: {
    bg: "var(--sb-tint-rose)",
    icon: "var(--sb-danger)",
    value: mix("var(--sb-danger)", "var(--sb-ink)", 42),
  },
  neutral: {
    bg: "var(--sb-surface-2)",
    icon: "var(--sb-muted)",
    value: "var(--sb-ink)",
  },
};

/** Nada strip KPI dashboard — sepupu STAT_TINT dengan bahasa kartu yang lebih padat. */
export type KpiTone = "green" | "blue" | "amber" | "violet" | "teal";

export const KPI_TINT: Record<KpiTone, { bg: string; ink: string; sub: string; mark: string }> = {
  green: {
    bg: "var(--sb-primary-50)",
    ink: "var(--sb-primary-800)",
    sub: mix("var(--sb-primary-700)", "var(--sb-ink-2)", 62),
    mark: "var(--sb-primary-200)",
  },
  blue: {
    bg: "var(--sb-surface-2)",
    ink: mix("var(--sb-data-blue)", "var(--sb-ink)", 40),
    sub: mix("var(--sb-data-blue)", "var(--sb-ink-2)", 60),
    mark: "var(--sb-border-strong)",
  },
  amber: {
    bg: "var(--sb-accent-50)",
    ink: mix("var(--sb-accent-700)", "var(--sb-ink)", 42),
    sub: mix("var(--sb-accent-700)", "var(--sb-ink-2)", 62),
    mark: "var(--sb-accent-200)",
  },
  violet: {
    bg: "var(--sb-surface-2)",
    ink: "var(--sb-data-violet-deep)",
    sub: "var(--sb-muted)",
    mark: "var(--sb-border-strong)",
  },
  teal: {
    bg: "var(--sb-surface-2)",
    ink: mix("var(--sb-tint-teal)", "var(--sb-ink)", 40),
    sub: mix("var(--sb-tint-teal)", "var(--sb-ink-2)", 60),
    mark: "var(--sb-border-strong)",
  },
};

/** Lencana/ikon kategori cepat — kembali ke keluarga nada yang sama. */
export const CATEGORY_INK: Record<KpiTone | "slate", string> = {
  green: "var(--sb-primary)",
  blue: "var(--sb-data-blue)",
  amber: "var(--sb-data-gold)",
  violet: "var(--sb-data-violet)",
  teal: "var(--sb-primary-700)",
  slate: "var(--sb-muted)",
};
