import Link from "next/link";
import type { ReactNode } from "react";
import { TONE_STYLES, toneForStatus, type Tone } from "@/lib/tone";
import { STAT_TINT } from "@/lib/stat-tints";
import { Info, Inbox, LockKeyhole } from "lucide-react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`sb-card ${className}`}>{children}</div>;
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-6">
      <div className="min-w-0">
        <div className="text-[14.5px] font-semibold text-ink 2xl:text-[15.5px]">{title}</div>
        {subtitle ? <div className="mt-0.5 text-[12.5px] text-muted 2xl:text-[13.5px]">{subtitle}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[11.5px] font-semibold ${TONE_STYLES[tone]}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={toneForStatus(status)}>{status}</Badge>;
}

/** Clear, non-interactive marker for an unfinished capability. */
export function ComingSoonBadge({ label = "Segera Hadir" }: { label?: string }) {
  return (
    <span
      role="status"
      aria-label={label === "Segera Hadir" ? label + ", fitur masih terkunci" : label + ", segera hadir, fitur masih terkunci"}
      title={label === "Segera Hadir" ? "Fitur ini belum tersedia" : label + " belum tersedia"}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--sb-border-strong)] bg-[var(--sb-surface-2)] px-2.5 py-1 text-[10px] font-semibold leading-none text-[var(--sb-muted)]"
    >
      <LockKeyhole size={11} strokeWidth={2} aria-hidden />
      <span>{label === "Segera Hadir" ? label : label + " · Segera Hadir"}</span>
    </span>
  );
}

export function StatCard({
  label,
  value,
  note,
  tone = "neutral",
  href,
  icon,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: Tone;
  href?: string;
  /** Optional glyph — the reference dashboard shows a large soft icon per card. */
  icon?: ReactNode;
}) {
  const t = STAT_TINT[tone] ?? STAT_TINT.neutral;
  const body = (
    <div
      className="sb-card relative h-full overflow-hidden border-0 px-4 py-3.5 transition hover:-translate-y-0.5 hover:shadow-[var(--sb-shadow-lg)]"
      style={{ background: t.bg }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-[0.1em]" style={{ color: t.icon }}>{label}</div>
        <span
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/70"
          style={{ color: t.icon }}
          aria-hidden
        >
          {icon ?? <span className="block h-2 w-2 rounded-full" style={{ background: t.icon }} />}
        </span>
      </div>
      <div className="mt-1 font-display text-[20px] leading-[1.05] font-extrabold" style={{ color: t.value }}>{value}</div>
      {note ? <div className="mt-1 text-[11.5px] text-[var(--sb-ink-2)]/75">{note}</div> : null}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

/**
 * Strip ringkas angka kerja: setiap angka adalah tautan dengan label aksi yang
 * terlihat, dipakai di bawah area kerja (aksi dulu, angka kemudian).
 */
export function SummaryStrip({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle?: string;
  items: { label: string; value: ReactNode; note?: ReactNode; href: string; action: string }[];
}) {
  return (
    <section className="mt-5 rounded-2xl border border-line bg-white">
      <CardHeader title={title} subtitle={subtitle} />
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 px-4 pb-4 sm:grid-cols-4">
        {items.map((item) => (
          <a key={item.label} href={item.href} className="group rounded-xl border border-line px-3 py-2.5 transition hover:border-primary-400">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-muted2">{item.label}</div>
            <div className="mt-1 font-display text-lg font-semibold tabular-nums text-ink">{item.value}</div>
            {item.note ? <div className="mt-0.5 text-[10px] leading-snug text-muted">{item.note}</div> : null}
            <div className="mt-1 text-[10px] font-semibold text-primary-600">{item.action} →</div>
          </a>
        ))}
      </div>
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
      <div className="min-w-0">
        {eyebrow ? <div className="sb-label mb-1.5">{eyebrow}</div> : null}
        <h1 className="font-display text-[24px] leading-tight font-semibold text-ink sm:text-[27px] min-[2560px]:text-[33px] min-[3840px]:text-[38px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-[13.5px] text-muted min-[3840px]:text-[16px]">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/**
 * Tooltip metadata teknis (sumber data, definisi, izin, …) di balik ikon (i):
 * muncul saat hover ATAU fokus keyboard; terbaca pembaca layar lewat
 * aria-describedby meski tak terlihat. Tanpa JavaScript.
 */
export function InfoTip({ id, label, children, align = "end" }: { id: string; label: string; children: ReactNode; align?: "start" | "end" }) {
  return (
    <span className="group relative inline-flex">
      <span
        tabIndex={0}
        role="note"
        aria-label={label}
        aria-describedby={id}
        className="inline-flex h-6 w-6 cursor-help items-center justify-center rounded-full text-muted2 transition hover:bg-surface2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--sb-primary-600)]"
      >
        <Info size={13} aria-hidden />
      </span>
      <span
        id={id}
        role="tooltip"
        className={`pointer-events-none absolute ${align === "start" ? "left-0" : "right-0"} top-full z-40 mt-1.5 w-[min(calc(100vw-1.5rem),300px)] translate-y-1 rounded-[12px] border border-line bg-white p-3 text-left text-[10.5px] leading-relaxed text-[var(--sb-muted)] opacity-0 shadow-[var(--sb-shadow-lg)] transition group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100`}
      >
        {children}
      </span>
    </span>
  );
}

/** Grafik mini untuk kartu KPI — hanya dirender dari data seri yang nyata. */
export function Sparkline({ points, label }: { points: number[]; label: string }) {
  const n = points.length;
  if (n < 2) return null;
  const W = 132, H = 34, PAD = 3;
  const min = Math.min(...points), max = Math.max(...points);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i * (W - PAD * 2)) / (n - 1);
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - PAD * 2);
  const line = points.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(n - 1).toFixed(1)},${H - PAD} L${x(0).toFixed(1)},${H - PAD} Z`;
  const rising = points[n - 1] >= points[0];
  const color = rising ? "var(--sb-primary)" : "var(--sb-danger)";
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-[34px] w-[132px] shrink-0"
      role="img"
      aria-label={`${label}. Nilai ${points.join(", ")}`}
    >
      <path d={area} style={{ fill: color }} opacity="0.10" />
      <path d={line} fill="none" style={{ stroke: color }} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(n - 1)} cy={y(points[n - 1])} r="2.4" style={{ fill: color }} />
    </svg>
  );
}

/** Pesan keadaan kosong ringkas untuk daftar di dalam kartu — satu kalimat
 *  di tengah. Menyeragamkan puluhan div/p inline yang sebelumnya beragam
 *  padding dan ukuran teksnya (audit interaksi 2026-12-07). */
export function EmptyInline({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-[12px] text-muted">{children}</p>;
}

export function EmptyState({
  title,
  body,
  icon,
  action,
  actionNode,
  compact = false,
}: {
  title: string;
  body: string;
  icon?: ReactNode;
  action?: { href: string; label: string };
  /** Aksi kustom (mis. tombol popup) — didahulukan di atas `action` tautan. */
  actionNode?: ReactNode;
  /** Ringkas untuk tabel/filter — tanpa kartu, cukup pesan di tengah. */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
        <div className="mb-1.5 text-muted2">{icon ?? <Inbox size={20} aria-hidden />}</div>
        <div className="text-[13px] font-semibold text-ink">{title}</div>
        <p className="mt-0.5 max-w-sm text-[12px] leading-relaxed text-muted">{body}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-line-strong bg-[var(--sb-primary-50)] px-6 py-9 text-center">
      <div className="mb-2.5 grid h-12 w-12 place-items-center rounded-full bg-white text-[var(--sb-primary-600)] shadow-[var(--sb-shadow)]">
        {icon ?? <Inbox size={20} aria-hidden />}
      </div>
      <div className="font-display text-[15px] font-semibold text-ink">{title}</div>
      <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-muted">{body}</p>
      {actionNode ? (
        <div className="mt-3.5">{actionNode}</div>
      ) : action ? (
        <Link href={action.href} className="sb-btn sb-btn-primary mt-3.5 !h-9 px-4 text-[12px]">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

export function Notice({
  tone = "info",
  title,
  children,
}: {
  tone?: Tone;
  title?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`rounded-sb-sm border px-3.5 py-3 text-[13px] break-words ${TONE_STYLES[tone]}`}>
      {title ? <div className="mb-0.5 font-semibold">{title}</div> : null}
      <div className="opacity-95">{children}</div>
    </div>
  );
}

export function Progress({ value, tone = "primary" }: { value: number; tone?: "primary" | "accent" | "danger" }) {
  const color =
    tone === "danger" ? "bg-[var(--sb-danger)]" : tone === "accent" ? "bg-[var(--sb-accent)]" : "bg-[var(--sb-primary-500)]";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-surface2">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
      <span className="text-[11.5px] font-semibold text-muted tabular-nums">{value}%</span>
    </div>
  );
}

/** Avatar orang — SATU komponen tampilan foto profil. photoSrc dari
 *  urlFotoProfil() (lib/foto-orang); tanpa foto → avatar huruf. */
export function Avatar({ name, size = 32, photoSrc, className }: { name: string; size?: number; photoSrc?: string | null; className?: string }) {
  if (photoSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoSrc}
        alt=""
        aria-hidden
        className={`inline-flex shrink-0 rounded-full object-cover ${className ?? "bg-primary-100"}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const init = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${className ?? "bg-primary-100 text-primary-800"}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden
    >
      {init}
    </span>
  );
}

export function Tabs({
  tabs,
  active,
}: {
  tabs: { key: string; label: string; href: string }[];
  active: string;
}) {
  return (
    <nav className="hide-scrollbar flex gap-1 overflow-x-auto border-b border-line pb-px">
      {tabs.map((t) => {
        const isActive = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            className={`whitespace-nowrap rounded-t-md border-b-2 px-3 py-2 text-[13px] font-semibold transition ${
              isActive
                ? "border-primary-600 text-primary-800"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="font-display text-[19px] font-semibold text-ink">{children}</h2>
      {action}
    </div>
  );
}
