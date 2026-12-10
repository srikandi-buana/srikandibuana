"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { ArrowUpRight, CornerDownLeft, Search, X } from "lucide-react";
import { APPS } from "@/config/apps";
import { canAccessApp, canAccessAppHref } from "@/lib/app-access";
import type { AppIdentity } from "@/lib/identity";
import { AppIcon } from "@/components/brand";
import { searchAll, countHits, type SearchGroup, type SearchHit } from "@/lib/search";

const TONE: Record<SearchGroup, string> = {
  Menu: "bg-[var(--sb-surface-2)] text-[var(--sb-muted)]",
  Anggota: "bg-[var(--sb-surface-2)] text-[var(--sb-data-blue)]",
  Program: "bg-[var(--sb-surface-2)] text-[var(--sb-data-violet)]",
  Produk: "bg-[var(--sb-accent-50)] text-[var(--sb-accent-700)]",
  Dokumen: "bg-[var(--sb-success-bg)] text-[var(--sb-primary)]",
  Lahan: "bg-[var(--sb-success-bg)] text-[var(--sb-primary)]",
  Jurnal: "bg-[var(--sb-danger-bg)] text-[var(--sb-danger)]",
  Kabar: "bg-[var(--sb-surface-2)] text-[var(--sb-muted)]",
};

/** A few destinations worth reaching in one keystroke, mirroring the old
    site's "Akses cepat" row. */
const SHORTCUTS = [
  { href: "/app", label: "Beranda aplikasi", note: "Pusat kendali" },
  { href: "/app/pengurus/persetujuan", label: "Persetujuan", note: "Keputusan menunggu" },
  { href: "/app/keuangan/jurnal", label: "Jurnal keuangan", note: "Buku besar" },
  { href: "/app/sekretariat/dokumen", label: "Dokumen", note: "Arsip keputusan" },
];

/* ── shared state: one dialog, opened from the topbar or by ⌘K ───────────── */

interface SearchCtx { open: boolean; setOpen: (v: boolean) => void; identity: AppIdentity }
const Ctx = createContext<SearchCtx | null>(null);

export function SearchProvider({ children, identity }: { children: ReactNode; identity: AppIdentity }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // the dialog owns the scroll lock while it is up
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const value = useMemo(() => ({ open, setOpen, identity }), [open, identity]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <SearchDialog />
    </Ctx.Provider>
  );
}

export function useSearch() {
  const ctx = useContext(Ctx);
  // tolerate a page that renders the button outside the provider
  return ctx ?? { open: false, setOpen: () => {}, identity: { userId: "", organizationId: "", memberId: "", name: "", role: "", roleKey: "", scope: "", home: "/app", permissions: [], note: "" } };
}

/**
 * Topbar trigger. Position and shape are taken from the previous site: a
 * square icon button sitting in the right-hand action cluster, next to the
 * notifications and the account — not a wide field across the bar.
 */
export function SearchButton() {
  const { open, setOpen } = useSearch();
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Cari aplikasi, menu, dan data yang dapat diakses"
      aria-haspopup="dialog"
      aria-expanded={open}
      title="Cari · Ctrl/⌘ K"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-ink2 ring-1 ring-black/10 shadow-sm transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary)]"
    >
      <Search size={16} />
    </button>
  );
}

/* ── the dialog itself ─────────────────────────────────────────────────── */

function SearchDialog() {
  const { open, setOpen, identity } = useSearch();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [recordState, setRecordState] = useState<{
    query: string;
    groups: { group: SearchGroup; hits: SearchHit[] }[];
    loading: boolean;
    error: boolean;
  }>({ query: "", groups: [], loading: false, error: false });
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const normalizedQuery = q.trim().replace(/\\s+/g, " ").slice(0, 80);

  useEffect(() => {
    if (!open || normalizedQuery.length < 2 || !identity.userId) {
      setRecordState({ query: normalizedQuery, groups: [], loading: false, error: false });
      return;
    }

    const controller = new AbortController();
    setRecordState({ query: normalizedQuery, groups: [], loading: true, error: false });
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(normalizedQuery)}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        if (!response.ok) {
          setRecordState({ query: normalizedQuery, groups: [], loading: false, error: true });
          return;
        }
        const payload = await response.json() as { groups?: { group: SearchGroup; hits: SearchHit[] }[] };
        setRecordState({
          query: normalizedQuery,
          groups: Array.isArray(payload.groups) ? payload.groups : [],
          loading: false,
          error: false,
        });
      } catch {
        if (!controller.signal.aborted) {
          setRecordState({ query: normalizedQuery, groups: [], loading: false, error: true });
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [normalizedQuery, open, identity.userId]);

  const groups = useMemo(() => {
    const navigation = searchAll(q)
      .map((group) => ({
        ...group,
        hits: group.hits.filter((hit) => canAccessAppHref(identity, hit.href)),
      }))
      .filter((group) => group.hits.length > 0);
    const remoteGroups = recordState.query === normalizedQuery ? recordState.groups : [];
    return [...navigation, ...remoteGroups.filter((group) => group.group !== "Menu")];
  }, [q, normalizedQuery, identity, recordState]);
  const flat = useMemo(() => groups.flatMap((g) => g.hits).slice(0, 24), [groups]);

  const query = q.trim().toLowerCase();
  const apps = useMemo(
    () =>
      APPS.filter(
        (app) =>
          canAccessApp(identity, app.key) &&
          (!query || `${app.short} ${app.name} ${app.audience} ${app.description}`.toLowerCase().includes(query)),
      ).slice(0, 6),
    [query, identity],
  );

  // Move focus into the dialog and restore it to the invoking control on close.
  useEffect(() => {
    if (!open) {
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
      return;
    }
    const active = document.activeElement;
    previousFocusRef.current = active instanceof HTMLElement ? active : null;
    setQ("");
    setCursor(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => setCursor(0), [q]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router, setOpen],
  );

  if (!open) return null;

  const shown = apps.slice(0, 4);
  const shortcuts = SHORTCUTS.filter((shortcut) => canAccessAppHref(identity, shortcut.href));
  const hits = flat.slice(0, 12);
  const isSearching = normalizedQuery.length >= 2 &&
    (recordState.query !== normalizedQuery || recordState.loading);
  const searchError = recordState.query === normalizedQuery && recordState.error;

  return (
    <div className="no-print fixed inset-0 z-[60]" role="presentation">
      {/* backdrop */}
      <button
        type="button"
        aria-label="Tutup pencarian"
        tabIndex={-1}
        onClick={() => setOpen(false)}
        className="absolute inset-0 h-full w-full cursor-default bg-ink/55 backdrop-blur-[2px]"
      />

      {/* panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-dialog-title"
        aria-describedby="search-dialog-description"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const panel = panelRef.current;
          if (!panel) return;
          const focusable = Array.from(
            panel.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((element) => element.getAttribute("aria-hidden") !== "true");
          if (!focusable.length) {
            event.preventDefault();
            inputRef.current?.focus();
            return;
          }
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const active = document.activeElement;
          if (event.shiftKey && (active === first || !panel.contains(active))) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
            event.preventDefault();
            first.focus();
          }
        }}
        className="absolute inset-x-0 top-0 flex h-dvh w-full flex-col overflow-hidden rounded-none border border-[var(--sb-border-strong)] bg-white shadow-[0_40px_90px_-30px_rgba(6,22,12,0.6)] animate-rise sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-h-[85dvh] sm:w-[min(92vw,780px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[18px]"
      >
        <div className="flex items-start justify-between gap-4 px-5 pb-1 pt-4">
          <div className="min-w-0">
            <h2 id="search-dialog-title" className="font-display text-[17px] font-bold leading-tight text-[var(--sb-primary-950)]">Pencarian</h2>
            <p id="search-dialog-description" className="mt-0.5 text-[11.5px] leading-snug text-muted">
              Cari aplikasi, menu, dan data yang tersedia sesuai hak akses akun Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup pencarian"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-[var(--sb-primary-50)] hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        {/* the field — full width, tall, first thing inside the dialog */}
        <div className="px-5 pb-3 pt-2.5">
          <label className="relative block">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--sb-search-ink)]" />
            <input
              ref={inputRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari aplikasi, jurnal, persetujuan, atau menu kerja…"
              aria-label="Cari di seluruh aplikasi"
              autoComplete="off"
              aria-controls="search-dialog-results"
              aria-describedby="search-dialog-description"
              className="h-[46px] w-full rounded-[12px] border border-[var(--sb-border-strong)] bg-[var(--sb-primary-50)] pl-10 pr-16 text-[13.5px] text-ink placeholder:text-[var(--sb-search-placeholder)] transition focus:border-[var(--sb-primary)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--sb-primary)]/15"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && hits.length) { e.preventDefault(); setCursor((c) => Math.min(c + 1, hits.length - 1)); }
                if (e.key === "ArrowUp" && hits.length) { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (hits[cursor]) go(hits[cursor].href);
                  else if (q.trim()) go(`/app/cari?q=${encodeURIComponent(q.trim())}`);
                }
              }}
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-[var(--sb-border-strong)] bg-white px-1.5 py-0.5 font-sans text-[10px] text-muted">
              Esc
            </kbd>
          </label>
        </div>

        <div
          id="search-dialog-results"
          aria-live="polite"
          aria-busy={isSearching}
          className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--sb-primary-100)] sm:max-h-[min(60dvh,520px)] sm:flex-none"
        >
          {/* applications first — the same hierarchy the old dialog used */}
          {shown.length > 0 && (
            <section className="px-3.5 pt-3" aria-label="Aplikasi">
              <p className="px-1 pb-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted2">Aplikasi</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {shown.map((a) => (
                  <Link
                    key={a.key}
                    href={a.href}
                    onClick={() => setOpen(false)}
                    className="group flex items-center gap-2.5 rounded-[10px] border border-[var(--sb-primary-100)] bg-[var(--sb-canvas)] px-2.5 py-2 transition hover:border-[var(--sb-primary-200)] hover:bg-white"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] bg-[var(--sb-success-bg)] text-[var(--sb-primary)]">
                      <AppIcon name={a.icon} size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-semibold text-ink">{a.short}</span>
                      <span className="block truncate text-[10px] text-muted">{a.audience}</span>
                    </span>
                    <ArrowUpRight size={13} className="shrink-0 text-muted2 transition group-hover:text-[var(--sb-primary)]" />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* live results */}
          {q.trim().length >= 2 ? (
            hits.length ? (
              groups.map((g) => {
                const inGroup = g.hits.filter((h) => hits.includes(h));
                if (!inGroup.length) return null;
                return (
                  <section key={g.group} className="px-3.5 pt-3" aria-label={`Hasil ${g.group}`}>
                    <p className="px-1 pb-1 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted2">{g.group}</p>
                    <ul>
                      {inGroup.map((h) => {
                        const idx = hits.indexOf(h);
                        return (
                          <li key={h.group + h.label + h.href}>
                            <Link
                              href={h.href}
                              onClick={() => setOpen(false)}
                              onMouseEnter={() => setCursor(idx)}
                              className={`flex items-center gap-2.5 rounded-[8px] px-2 py-1.5 transition ${idx === cursor ? "bg-[var(--sb-primary-50)]" : "hover:bg-[var(--sb-primary-50)]"}`}
                            >
                              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${TONE[h.group]}`}>{h.group}</span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[12.5px] font-medium text-ink">{h.label}</span>
                                <span className="block truncate text-[10.5px] text-muted2">{h.meta}</span>
                              </span>
                              {idx === cursor ? <CornerDownLeft size={12} className="shrink-0 text-muted2" /> : null}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })
            ) : (
              <div className="px-4 py-8 text-center">
                {isSearching ? (
                  <>
                    <p className="text-[12.5px] font-semibold text-ink">Mencari data yang dapat diakses…</p>
                    <p className="mt-1 text-[11px] text-muted2">Hasil akan tampil setelah pencarian selesai.</p>
                  </>
                ) : searchError ? (
                  <>
                    <p className="text-[12.5px] font-semibold text-ink">Data operasional belum dapat dimuat</p>
                    <p className="mt-1 text-[11px] text-muted2">Menu yang cocok tetap dapat dibuka. Coba lagi beberapa saat.</p>
                  </>
                ) : (
                  <>
                    <p className="text-[12.5px] font-semibold text-ink">Tidak ada hasil untuk “{q.trim()}”</p>
                    <p className="mt-1 text-[11px] text-muted2">Coba nama aplikasi, menu, atau tujuan kerja lain.</p>
                  </>
                )}
              </div>
            )
          ) : null}

          {/* shortcuts — the old dialog's "Akses cepat" */}
          {q.trim().length < 2 ? (
            <section className="px-3.5 pt-3" aria-label="Akses cepat">
              <p className="px-1 pb-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted2">Akses cepat</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {shortcuts.map((s) => (
                  <Link
                    key={s.href}
                    href={s.href}
                    onClick={() => setOpen(false)}
                    className="group flex items-center gap-2 rounded-[8px] px-2 py-1.5 transition hover:bg-[var(--sb-primary-50)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-semibold text-ink">{s.label}</span>
                      <span className="block truncate text-[10px] text-muted2">{s.note}</span>
                    </span>
                    <ArrowUpRight size={13} className="shrink-0 text-muted2 transition group-hover:text-[var(--sb-primary)]" />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {/* footer — key help + the "lihat semua" escape hatch */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sb-primary-100)] bg-[var(--sb-primary-50)] px-5 py-2">
          <span className="text-[10.5px] text-muted2">↑↓ pilih · ↵ buka · Esc tutup · ⌘K kapan saja</span>
          {q.trim() ? (
            <Link
              href={`/app/cari?q=${encodeURIComponent(q.trim())}`}
              onClick={() => setOpen(false)}
              className="text-[11px] font-semibold text-[var(--sb-primary)] hover:underline"
            >
              Lihat semua hasil ({countHits(groups)} temuan)
            </Link>
          ) : (
            <span className="text-[10.5px] text-muted2">Hasil mengikuti hak akses akun</span>
          )}
        </div>
      </div>
    </div>
  );
}
