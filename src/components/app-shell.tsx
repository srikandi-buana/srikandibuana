"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { OfflineBanner } from "@/components/offline-banner";
import {
  Bell, ChevronRight, Menu, Plus, X, Check, MessageCircle,
  Settings, Mail, FileText, ListChecks, BarChart3, Activity, Target,
  ClipboardCheck, CalendarDays, Users, Network, SlidersHorizontal, Home, LockKeyhole,
  CircleHelp, ArrowUpRight, ArrowRight, Facebook, Instagram, Youtube,
  Grip, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { APPS, type AppKey } from "@/config/apps";
import { canAccessApp, canAccessAppHref } from "@/lib/app-access";
import { AppIcon } from "@/components/brand";
import { SearchProvider, SearchButton } from "@/components/search-dialog";
import type { DemoIdentity } from "@/lib/identity";
import { AccountMenu } from "@/components/account-menu";
import type { PercakapanRingkas } from "@/lib/pesan";

interface NavItem { label: string; href: string; badge?: number; comingSoon?: string }
interface NavGroup { label?: string; items: NavItem[] }

/* Icon per route — the reference sidebar shows a glyph on every row. */
function navIcon(href: string) {
  const tail = href.split("/").filter(Boolean).pop() ?? "";
  const MAP: Record<string, typeof Home> = {
    pengurus: Home, sekretariat: Mail, keuangan: FileText, anggota: Users, pos: Target,
    dashboard: Home, struktur: Network, anggotaorg: Users, bidang: SlidersHorizontal,
    program: Target, persetujuan: ClipboardCheck, rapat: CalendarDays, dokumen: FileText,
    tugas: ListChecks, laporan: BarChart3, indikator: Activity, pengaturan: Settings,
    profil: Users, agenda: CalendarDays, komunitas: Users, kontribusi: Target,
  };
  return MAP[tail] ?? Home;
}

export function AppShell({
  identity,
  accounts,
  activeApp,
  nav,
  notices,
  children,
}: {
  identity: DemoIdentity;
  accounts: { key: string; label: string; scope: string }[];
  activeApp: AppKey;
  nav: NavGroup[];
  notices: { id: string; title: string; date: string; href?: string; unread: boolean }[];
  children: React.ReactNode;
  fallbackNotices?: number;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [launcher, setLauncher] = useState(false);
  const [bell, setBell] = useState(false);
  const [user, setUser] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [footerShown, setFooterShown] = useState(false);
  const [sedangMengetik, setSedangMengetik] = useState(false);
  const [chatMenu, setChatMenu] = useState(false);
  const [pesanBelumBaca, setPesanBelumBaca] = useState(0);
  const [chatTerbaru, setChatTerbaru] = useState<PercakapanRingkas[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const footerShownRef = useRef(false);
  const sentuhMulai = useRef<{ x: number; y: number } | null>(null);
  const [sidebarPeek, setSidebarPeek] = useState(false);
  useEffect(() => {
    footerShownRef.current = footerShown;
  }, [footerShown]);
  // Footer menyingkir saat pengguna MENGETIK (di halaman mana pun) — ruang
  // gerak kolom tulis lebih leluasa; kembali setelah kolom ditinggalkan.
  // Hanya bidang tulis sungguhan (teks, area teks, konten sunting) yang
  // memicunya — mengetuk tombol atau pilihan tidak membuat footer meloncat
  // di layar mobile.
  useEffect(() => {
    const bidangMengetik = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true;
      if (el instanceof HTMLInputElement) {
        return !["button", "submit", "reset", "checkbox", "radio", "file", "image", "range", "color"].includes(el.type);
      }
      return false;
    };
    const fokusMasuk = (event: FocusEvent) => setSedangMengetik(bidangMengetik(event.target));
    const fokusKeluar = () => {
      window.setTimeout(() => {
        setSedangMengetik(bidangMengetik(document.activeElement));
      }, 0);
    };
    document.addEventListener("focusin", fokusMasuk);
    document.addEventListener("focusout", fokusKeluar);
    return () => {
      document.removeEventListener("focusin", fokusMasuk);
      document.removeEventListener("focusout", fokusKeluar);
    };
  }, []);
  useEffect(() => {
    const pane = scrollRef.current;
    if (!pane) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // Jarak ke dasar kanvas KERJA dihitung dengan kompensasi tinggi footer:
    // tanpa ini, kemunculan footer memendekkan pane dan mengubah hasil ukur —
    // sumber "bergetar" (ganti-ganti cepat) di mobile.
    const evaluate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const kompensasi = footerShownRef.current ? (footerRef.current?.offsetHeight ?? 0) : 0;
        const jarak = pane.scrollHeight - pane.scrollTop - pane.clientHeight - kompensasi;
        // Histeresis: tampil di < 8px, baru sembunyi di >= 56px.
        setFooterShown((lama) => (lama ? jarak < 56 : jarak < 8));
      }, 120);
    };
    evaluate();
    pane.addEventListener("scroll", evaluate, { passive: true });
    window.addEventListener("resize", evaluate);
    return () => {
      if (timer) clearTimeout(timer);
      pane.removeEventListener("scroll", evaluate);
      window.removeEventListener("resize", evaluate);
    };
  }, [pathname]);
  useEffect(() => {
    let mati = false;
    const segarkan = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/pesan/unread", { cache: "no-store" });
        const data = (await res.json()) as { ok: boolean; pesan: number };
        if (!mati && res.ok && data.ok) setPesanBelumBaca(Number(data.pesan ?? 0));
      } catch { /* diamkan */ }
    };
    void segarkan();
    const timer = setInterval(segarkan, 45000);
    window.addEventListener("focus", segarkan);
    return () => {
      mati = true;
      clearInterval(timer);
      window.removeEventListener("focus", segarkan);
    };
  }, []);
  useEffect(() => {
    if (!chatMenu) return;
    let mati = false;
    void (async () => {
      try {
        const res = await fetch("/api/pesan?tab=semua", { cache: "no-store" });
        const data = (await res.json()) as { ok: boolean; percakapan: PercakapanRingkas[] };
        if (!mati && res.ok) setChatTerbaru(data.percakapan.slice(0, 4));
      } catch { /* diamkan */ }
    })();
    return () => { mati = true; };
  }, [chatMenu]);
  const unread = notices.filter((n) => n.unread).length;
  const availableApps = APPS.filter((candidate) => canAccessApp(identity, candidate.key));
  /* Nomor kartu anggota — ditata gaya nomor kartu debit (embos). */
  const memberNo = (identity.memberId ?? "").toUpperCase();
  const cardNumber = /^[A-Z0-9]{1,6}(-[A-Z0-9]{1,6}){1,3}$/.test(memberNo)
    ? memberNo.split("-").join(" ")
    : memberNo.replace(/[^A-Z0-9]/g, "").slice(0, 12).replace(/(.{4})/g, "$1 ").trim();
  const visibleNav = nav
    .map((group) => ({ ...group, items: group.items.filter((item) => canAccessAppHref(identity, item.href)) }))
    .filter((group) => group.items.length > 0)
    .map((group) => ({
      ...group,
      items: group.items.map((item) =>
        item.href === "/app/pesan" && pesanBelumBaca > 0 ? { ...item, badge: pesanBelumBaca } : item,
      ),
    }));

  /**
   * Only one nav item may look active. A parent route like `/app/pengurus`
   * is a prefix of every child route, so the winner is the most specific
   * href that matches — exact match first, then the longest prefix.
   */
  const allHrefs = visibleNav.flatMap((g) => g.items.map((i) => i.href));
  const activeHref =
    allHrefs.find((h) => h === pathname) ??
    allHrefs
      .filter((h) => pathname.startsWith(h + "/"))
      .sort((a, b) => b.length - a.length)[0] ??
    "";

  useEffect(() => {
    setMobileOpen(false);
    setLauncher(false);
    setBell(false);
    setUser(false);
    setChatMenu(false);
    setSidebarPeek(false);
  }, [pathname]);

  useEffect(() => {
    if (!chatMenu && !bell && !launcher) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (chatRef.current?.contains(t) || bellRef.current?.contains(t) || launcherRef.current?.contains(t)) return;
      setChatMenu(false); setBell(false); setLauncher(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [chatMenu, bell, launcher]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLauncher(false); setBell(false); setUser(false); setMobileOpen(false); setChatMenu(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /**
   * Auto-hide sidebar kiri — preferensi tersimpan di localStorage; tanpa
   * preferensi, layar sempit (< 1280px) memulai dengan sidebar terlipat.
   */
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("sb-sidebar");
      if (stored === "1") setSidebarHidden(true);
      else if (stored === "0") setSidebarHidden(false);
      else if (window.innerWidth < 1280) setSidebarHidden(true);
    } catch {
      /* localStorage tidak tersedia — pakai default */
    }
  }, []);
  const setSidebar = (hidden: boolean) => {
    setSidebarHidden(hidden);
    try {
      window.localStorage.setItem("sb-sidebar", hidden ? "1" : "0");
    } catch {
      /* abaikan */
    }
  };

  // Tepi kiri (desktop): kursor didorong ke tepi kiri → sidebar muncul sebentar
  // (overlay); kursor menjauh → otomatis tersembunyi kembali.
  useEffect(() => {
    if (!sidebarHidden) {
      setSidebarPeek(false);
      return;
    }
    const gerak = (e: MouseEvent) => {
      if (window.innerWidth < 1024) return;
      if (e.clientX <= 12) setSidebarPeek(true);
      else if (e.clientX > 300) setSidebarPeek(false);
    };
    window.addEventListener("mousemove", gerak, { passive: true });
    return () => window.removeEventListener("mousemove", gerak);
  }, [sidebarHidden]);

  // Geser layar (mobile): geser dari tepi kiri ke kanan → buka sidebar;
  // geser pada sidebar (ke kiri maupun ke kanan) → sidebar menutup sendiri.
  useEffect(() => {
    const mulai = (e: TouchEvent) => {
      if (window.innerWidth >= 1024) return;
      if (asideRef.current?.contains(e.target as Node)) return;
      const t = e.touches[0];
      if (t.clientX <= 28) sentuhMulai.current = { x: t.clientX, y: t.clientY };
    };
    const akhir = (e: TouchEvent) => {
      const awal = sentuhMulai.current;
      sentuhMulai.current = null;
      if (!awal || window.innerWidth >= 1024) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - awal.x;
      const dy = t.clientY - awal.y;
      if (dx > 50 && Math.abs(dy) < 60) setMobileOpen(true);
    };
    window.addEventListener("touchstart", mulai, { passive: true });
    window.addEventListener("touchend", akhir, { passive: true });
    return () => {
      window.removeEventListener("touchstart", mulai);
      window.removeEventListener("touchend", akhir);
    };
  }, []);

  return (
    <div className="min-h-dvh bg-[var(--sb-canvas)]">
      {/* ── TOPBAR — terang, mengikuti mockup rujukan: tombol bulat (cari,
             lonceng, grid aplikasi) dan chip identitas putih di kanan. ── */}
      <header className="no-print sticky top-0 z-40 border-b border-line bg-white text-ink shadow-[0_10px_30px_-24px_rgba(15,26,43,0.45)]">
        <div className="sb-bar flex h-[68px] items-center gap-1 sm:gap-2 lg:h-[80px] lg:gap-3">
          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-ink2 transition hover:bg-paper lg:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Buka navigasi"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          {/* ONE brand, transparent, directly on the bar — the same lock-up
              the public header uses (`wordmark-alpha`), sized for the light
              topbar; the emblem keeps the organisation's own colour. */}
          <div className="flex min-w-0 shrink items-center gap-1 sm:shrink-0 lg:w-[264px]">
          <Link
            href="/app"
            aria-label="Srikandi Buana — beranda aplikasi"
            className="inline-flex min-w-0 items-center rounded-md transition hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/wordmark-alpha.png"
              alt="Srikandi Buana"
              width={900}
              height={329}
              className="h-[26px] w-auto max-w-full object-contain sm:h-[36px] lg:h-auto lg:w-[200px]"
              decoding="async"
              fetchPriority="high"
            />
          </Link>

            {/* auto-hide sidebar — lipat/lepas panel navigasi kiri */}
            <button
              type="button"
              onClick={() => setSidebar(!sidebarHidden)}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-ink2 ring-1 ring-black/10 shadow-sm transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary)] lg:inline-flex"
              aria-label={sidebarHidden ? "Tampilkan navigasi" : "Sembunyikan navigasi"}
              title={sidebarHidden ? "Tampilkan navigasi" : "Sembunyikan navigasi"}
            >
              {sidebarHidden ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>


          {/* Right cluster — create, a compact search button (also ⌘K), the
              bell, the simple app grid, and the person. White rounded chips,
              identical in shape across the cluster (mockup reference). */}
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">

            <Link href="/app/cepat" aria-label="Buat dan kelola data layanan" title="Buat dan kelola data layanan" className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-xl bg-[var(--sb-primary-300)] px-2 text-[12px] font-bold text-[var(--sb-primary-950)] shadow-[0_6px_16px_-8px_rgba(0,0,0,0.35)] transition hover:bg-[var(--sb-primary-200)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sb-primary)] sm:px-3.5">
              <Plus size={16} aria-hidden /><span className="hidden sm:inline">Buat</span>
            </Link>

            <SearchButton />

            {/* pesan — badge & akses cepat percakapan terbaru (data nyata) */}
            <div className="relative" ref={chatRef}>
              <button
                type="button"
                onClick={() => { setChatMenu((v) => !v); setBell(false); setLauncher(false); setUser(false); }}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink2 ring-1 ring-black/10 shadow-sm transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary)]"
                aria-label={`Pesan${pesanBelumBaca ? `, ${pesanBelumBaca} belum dibaca` : ""}`}
                aria-expanded={chatMenu}
              >
                <MessageCircle size={16} />
                {pesanBelumBaca > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sb-primary)] px-1 text-[9.5px] font-bold text-white">
                    {pesanBelumBaca}
                  </span>
                )}
              </button>
              {chatMenu && (
                <div className="fixed inset-x-3 top-[76px] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(92vw,320px)]">
                  <div className="overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_28px_60px_-24px_rgba(15,26,43,0.4)] animate-rise">
                    <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                      <span className="text-[12px] font-semibold text-ink">Pesan terbaru</span>
                      <Link href="/app/pesan" onClick={() => setChatMenu(false)} className="text-[11px] font-semibold text-primary-700">Buka Pesan</Link>
                    </div>
                    {chatTerbaru.length === 0 ? (
                      <p className="px-4 py-4 text-[11.5px] text-muted">Belum ada percakapan.</p>
                    ) : (
                      chatTerbaru.map((c) => (
                        <Link
                          key={c.id}
                          href={`/app/pesan/${c.id}`}
                          onClick={() => setChatMenu(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-paper"
                        >
                          <span className={`grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--sb-primary-100)] text-[11px] font-bold text-primary-900 ${c.fotoUrl ? "" : ""}`}>
                            {c.fotoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={c.fotoUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              (c.judul ?? c.lawanNama ?? "?").slice(0, 1).toUpperCase()
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11.5px] font-semibold text-ink">{c.judul ?? c.lawanNama ?? "Percakapan"}</span>
                            <span className="block truncate text-[10.5px] text-muted">{c.pratinjau}</span>
                          </span>
                          {c.belumBaca > 0 && (
                            <span className="grid min-w-[18px] place-items-center rounded-full bg-[var(--sb-primary)] px-1 text-[10px] font-bold text-white">
                              {c.belumBaca}
                            </span>
                          )}
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* notifications */}
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => { setBell((v) => !v); setLauncher(false); setUser(false); setChatMenu(false); }}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink2 ring-1 ring-black/10 shadow-sm transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary)]"
                aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ""}`}
                aria-expanded={bell}
              >
                <Bell size={16} />
                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sb-accent-500)] px-1 text-[9.5px] font-bold text-[var(--sb-on-accent)]">
                    {unread}
                  </span>
                )}
              </button>
              {bell && (
                <div className="fixed inset-x-3 top-[76px] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(92vw,360px)]">
                  <div className="overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_28px_60px_-24px_rgba(15,26,43,0.4)] animate-rise">
                    <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                      <span className="flex items-center gap-2 text-[12px] font-semibold text-ink">
                        Notifikasi

                      </span>
                      <div className="flex items-center gap-2">
                        <Link href="/app/notifikasi" className="text-[11px] font-semibold text-primary-700">Lihat semua</Link>
                      </div>
                    </div>
                    {notices.length ? (
                      <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto">
                        {notices.slice(0, 5).map((n) => (
                          <li key={n.id}>
                            <Link href={n.href ?? "/app/notifikasi"} className="block px-4 py-2.5 hover:bg-paper">
                              <div className="flex items-start gap-2">
                                {n.unread ? <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" /> : <span className="mt-1.5 h-1.5 w-1.5 shrink-0" />}
                                <div>
                                  <div className="text-[12px] font-medium leading-snug text-ink">{n.title}</div>
                                  <div className="mt-0.5 text-[10.5px] text-muted2">{n.date}</div>
                                </div>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="px-4 py-4 text-[11.5px] leading-relaxed text-muted">
                        Buka pusat notifikasi untuk memuat penugasan aktif dan status baca dari server. Ringkasan tidak dimuat di popover ini.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* aplikasi — ikon grid sederhana (gaya mockup): membuka peluncur
                aplikasi "Aplikasi Srikandi" berupa grid tile ikon+label. */}
            <div className="relative" ref={launcherRef}>
              <button
                type="button"
                onClick={() => { setLauncher((v) => !v); setBell(false); setUser(false); setChatMenu(false); }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink2 ring-1 ring-black/10 shadow-sm transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary)]"
                aria-label="Aplikasi Srikandi"
                aria-expanded={launcher}
                title="Aplikasi Srikandi"
              >
                <Grip size={16} />
              </button>
              {launcher && (
                <>
                  <button
                    type="button"
                    aria-label="Tutup daftar aplikasi"
                    onClick={() => setLauncher(false)}
                    className="fixed inset-0 z-40 cursor-default"
                  />
                  <div className="fixed inset-x-3 top-[76px] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(92vw,320px)]">
                    <div className="overflow-hidden rounded-[16px] border border-line bg-white shadow-[0_28px_60px_-24px_rgba(15,26,43,0.45)] animate-rise">
                      <div className="border-b border-line px-4 py-2.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted2">
                        Aplikasi Srikandi
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-2">
                        {availableApps.map((a) => {
                          const active = a.key === activeApp;
                          return a.comingSoon ? (
                            <div
                              key={a.key}
                              aria-disabled="true"
                              className="flex cursor-not-allowed flex-col items-center gap-1.5 rounded-[12px] px-1 py-2.5 opacity-70"
                            >
                              <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-surface2 text-muted2">
                                <AppIcon name={a.icon} size={17} />
                              </span>
                              <span className="text-center text-[9px] font-semibold leading-[1.25] text-muted2">
                                {a.short}
                                <span className="mt-0.5 flex items-center justify-center gap-0.5 text-[8px] font-medium">
                                  <LockKeyhole size={8} /> Segera
                                </span>
                              </span>
                            </div>
                          ) : (
                            <Link
                              key={a.key}
                              href={a.href}
                              onClick={() => setLauncher(false)}
                              className={`flex flex-col items-center gap-1.5 rounded-[12px] px-1 py-2.5 transition ${
                                active ? "bg-[var(--sb-primary-50)] ring-1 ring-inset ring-[var(--sb-primary-200)]" : "hover:bg-paper"
                              }`}
                            >
                              <span className={`relative grid h-10 w-10 place-items-center rounded-[12px] ${active ? "bg-[var(--sb-primary)] text-white" : "bg-[var(--sb-success-bg)] text-[var(--sb-primary)]"}`}>
                                <AppIcon name={a.icon} size={17} />
                                {active ? (
                                  <Check size={11} className="absolute -right-1 -top-1 rounded-full bg-white p-[1px] text-[var(--sb-primary)] shadow-sm" />
                                ) : null}
                              </span>
                              <span className="text-center text-[9px] font-semibold leading-[1.25] text-ink">{a.short}</span>
                            </Link>
                          );
                        })}
                      </div>
                      <div className="border-t border-line bg-paper px-4 py-2 text-[10px] leading-snug text-muted2">
                        Aplikasi muncul sesuai kewenangan.
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* user — satu elemen identitas bersama (AccountMenu) */}
            <AccountMenu identity={identity} onOpen={() => { setLauncher(false); setBell(false); setChatMenu(false); }} />
          </div>
        </div>
      </header>

      {/* Status offline/online + antrean sinkron yang jujur (UX §7.10, D5/D3). */}
      <OfflineBanner />

      <div className="flex h-[calc(100dvh-68px)] min-h-0 overflow-hidden lg:h-[calc(100dvh-80px)]">
        {/* ── SIDEBAR — the app's own navigation. Deliberately carries NO second
               logo: the brand lives once, in the topbar. This panel opens by
               saying which application you are in. ── */}
        <aside
          ref={asideRef}
          onMouseLeave={() => { if (sidebarPeek) setSidebarPeek(false); }}
          onTouchStart={(e) => {
            const t = e.touches[0];
            sentuhMulai.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const awal = sentuhMulai.current;
            sentuhMulai.current = null;
            if (!awal) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - awal.x;
            const dy = t.clientY - awal.y;
            if (Math.abs(dx) > 50 && Math.abs(dy) < 60) setMobileOpen(false);
          }}
          className={`no-print fixed inset-y-0 left-0 z-30 flex w-[264px] flex-col overflow-hidden border-r border-line bg-white pt-[68px] transition-[transform,width] duration-300 lg:top-[80px] lg:h-[calc(100dvh-80px)] lg:pt-0 lg:translate-x-0 ${
            mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"
          } ${sidebarHidden ? "lg:fixed" : "lg:sticky"} ${
            sidebarHidden && !sidebarPeek ? "lg:w-0 lg:border-r-0" : "lg:w-[264px]"
          } ${sidebarPeek ? "lg:shadow-2xl" : ""}`}
        >
          {/* ── KARTU ANGGOTA — kartu pengenal premium seimbang tema:
                 dasar hijau tua Emerald + aksen gold terkendali (chip, embos,
                 hologram), logo wordmark SAMA dengan logo utama (varian resmi
                 latar gelap). Seluruh kartu menautkan profil. — */}
          <div className="relative z-20 shrink-0 px-2.5 pb-2 pt-2.5 sm:px-3">
            <Link
              href="/app/profil"
              aria-label="Kartu anggota Srikandi Buana — buka profil saya"
              className="group relative block overflow-hidden rounded-[12px] shadow-[0_14px_28px_-16px_rgba(9,32,19,0.8)] ring-1 ring-white/10 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-16px_rgba(9,32,19,0.9)]"
            >
              {/* dasar hijau tua tema + garis guilloché halus + kilau */}
              <div className="absolute inset-0 bg-[linear-gradient(135deg,#17452f_0%,#0d2c1c_55%,#1a4a31_100%)]" aria-hidden />
              <div className="absolute inset-0 bg-[repeating-linear-gradient(115deg,rgba(255,255,255,0.05)_0px,rgba(255,255,255,0.05)_1px,transparent_1px,transparent_5px)]" aria-hidden />
              <div className="absolute -left-10 -top-16 h-32 w-40 rounded-full bg-white/10 blur-2xl transition duration-500 group-hover:translate-x-6" aria-hidden />
              <div className="pointer-events-none absolute inset-0 rounded-[12px] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),inset_0_-3px_8px_rgba(0,0,0,0.35)]" aria-hidden />

              <div className="relative px-3 pb-3 pt-2.5">
                {/* logo wordmark utama (varian latar gelap) + label produk */}
                <div className="flex items-start justify-between gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/wordmark-on-dark.png"
                    alt="Srikandi Buana"
                    width={900}
                    height={329}
                    className="h-[22px] w-auto drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
                    decoding="async"
                  />
                  <span className="rounded-[4px] border border-[#c9a34e]/60 px-1.5 py-[2px] text-[7.5px] font-bold uppercase leading-none tracking-[0.18em] text-[#e8cf8f]">Gold</span>
                </div>

                {/* chip kartu + contactless */}
                <div className="mt-3 flex items-center gap-2">
                  <span className="relative block h-[21px] w-[29px] rounded-[4px] bg-[linear-gradient(135deg,#f2dd9a,#c9a34e_45%,#e7cf8d_60%,#b8912f)] shadow-[inset_0_0_0_1px_rgba(120,85,10,0.45)]" aria-hidden>
                    <span className="absolute left-0 top-[6px] h-[9px] w-full border-y border-[#a37f2e]/70" />
                    <span className="absolute left-[9px] top-0 h-full w-px bg-[#a37f2e]/70" />
                    <span className="absolute right-[9px] top-0 h-full w-px bg-[#a37f2e]/70" />
                  </span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#e8c468" strokeWidth="2" strokeLinecap="round" className="opacity-75" aria-hidden>
                    <path d="M4 8c1.3 1.3 1.3 6.7 0 8" />
                    <path d="M8.5 5.5c2.6 2.6 2.6 10.4 0 13" />
                    <path d="M13 3c4 4 4 14 0 18" />
                  </svg>
                </div>

                {/* nomor kartu embos */}
                <div
                  className="mt-3 font-mono text-[12.5px] font-semibold leading-none tracking-[0.16em] text-[#ecdba6] [text-shadow:0_-1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.6)]"
                  data-contrast-bg="#0d2c1c"
                >
                  {cardNumber}
                </div>

                {/* nama anggota embos + hologram */}
                <div className="mt-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[6.5px] font-bold uppercase leading-none tracking-[0.22em] text-white/45">Nama anggota</div>
                    <div
                      className="mt-[3px] truncate text-[10.5px] font-bold uppercase leading-tight tracking-[0.1em] text-[#e0cf9a] [text-shadow:0_-1px_0_rgba(255,255,255,0.18),0_1px_2px_rgba(0,0,0,0.55)]"
                      data-contrast-bg="#0d2c1c"
                    >
                      {identity.name}
                    </div>
                  </div>
                  <div className="h-6 w-6 shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(255,255,255,0.75),rgba(230,205,140,0.3)_45%,rgba(255,255,255,0.12))] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.3)]" aria-hidden />
                </div>
              </div>
            </Link>
          </div>

          {/* Everything below the pinned card scrolls; the card never does. */}
          <div className="sb-nav-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <nav className="px-2.5 pb-3 pt-1 sm:px-3.5" aria-label="Navigasi aplikasi">
            {visibleNav.map((group, gi) => (
              <div key={gi} className={gi > 0 ? "mt-3 border-t border-line pt-3" : "mt-1"}>
                {group.label ? (
                  <div className="mb-1.5 px-2 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted2">{group.label}</div>
                ) : null}
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = activeHref === item.href;
                    const Icon = navIcon(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={`group flex items-center gap-2.5 rounded-[10px] px-2 py-[9px] text-[12.5px] transition sm:px-2.5 ${
                            active
                              ? "bg-[var(--sb-primary)] font-semibold text-white shadow-[0_8px_18px_-10px_rgba(18,126,47,0.9)]"
                              : "font-medium text-ink2 hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary-950)]"
                          }`}
                        >
                          <Icon size={15} strokeWidth={1.9} className={active ? "text-white" : "text-[var(--sb-search-ink)] group-hover:text-[var(--sb-primary)]"} aria-hidden />
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {(item.badge ?? 0) > 0 ? (
                            <span className={`rounded-full px-1.5 text-[10px] font-bold ${active ? "bg-white/25 text-white" : "bg-[var(--sb-accent-500)] text-[var(--sb-on-accent)]"}`}>
                              {item.badge}
                            </span>
                          ) : item.comingSoon ? (
                            <span
                              title={item.comingSoon + " · Segera Hadir"}
                              aria-label={item.comingSoon + " · Segera Hadir"}
                              className={active ? "text-white" : "text-muted2"}
                            >
                              <LockKeyhole size={12} />
                            </span>
                          ) : active ? null : (
                            <ChevronRight size={12} className="text-muted2 opacity-0 transition group-hover:opacity-100" />
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          {/* Quick actions — the reference sidebar keeps its calls to action
              above the profile block, not at the very bottom of a long scroll. */}
          <div className="px-2.5 pb-1">
            <div className="mb-1.5 px-2 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted2">Pintasan cepat</div>
            <div className="grid grid-cols-2 gap-1.5">
              <Link href="/app/pengurus/persetujuan" className="flex items-center gap-1.5 rounded-[9px] border border-line bg-white px-2 py-1.5 text-[11px] font-semibold text-ink2 transition hover:border-primary-300 hover:text-primary-800">
                <ClipboardCheck size={13} className="text-[var(--sb-primary)]" /> Persetujuan
                {(visibleNav.flatMap((g) => g.items).find((i) => i.href === "/app/pengurus/persetujuan")?.badge ?? 0) > 0 ? (
                  <span className="ml-auto rounded-full bg-[var(--sb-accent-500)] px-1.5 text-[9.5px] font-bold text-[var(--sb-on-accent)]">
                    {visibleNav.flatMap((g) => g.items).find((i) => i.href === "/app/pengurus/persetujuan")?.badge}
                  </span>
                ) : null}
              </Link>
              <Link href="/app/keuangan/jurnal" className="flex items-center gap-1.5 rounded-[9px] border border-line bg-white px-2 py-1.5 text-[11px] font-semibold text-ink2 transition hover:border-primary-300 hover:text-primary-800">
                <FileText size={13} className="text-[var(--sb-data-blue)]" /> Jurnal
              </Link>
            </div>
          </div>

          {/* help card */}
          <div className="mx-2.5 mb-3 overflow-hidden rounded-[12px] bg-[var(--sb-success-bg)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[12px] font-bold text-[var(--sb-primary-950)]">Butuh Bantuan?</div>
                <div className="text-[10.5px] text-[var(--sb-primary-800)]">Pusat Bantuan &amp; FAQ</div>
                <Link href="/bantuan" className="mt-2 inline-flex items-center gap-1 rounded-xl bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[var(--sb-primary-950)] shadow-sm ring-1 ring-[var(--sb-primary-200)] hover:bg-[var(--sb-canvas)]">
                  <CircleHelp size={11} /> Hubungi Kami
                </Link>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--sb-primary)] text-white">
                <CircleHelp size={16} />
              </span>
            </div>
          </div>

          <div className="border-t border-line px-2.5 py-2.5">
            <Link href="/app" className="flex items-center justify-between rounded-[10px] px-2.5 py-2 text-[11.5px] font-semibold text-ink2 transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary-950)]">
              Semua aplikasi <ArrowUpRight size={13} />
            </Link>
          </div>
          </div>
        </aside>

        {mobileOpen && <button type="button" className="fixed inset-0 z-20 bg-black/30 lg:hidden" aria-label="Tutup navigasi" onClick={() => setMobileOpen(false)} />}

        {/* ── MAIN ── one container, shared with the topbar, so the content
               column lines up with the brand mark above it at every width. */}
        <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div ref={scrollRef} className="sb-main-col min-h-0 flex-1 overflow-y-auto overscroll-contain pb-5 pt-5 sm:pb-6 sm:pt-2.5">{children}</div>

          {/* Workspace footer: always below the pane; revealed only when the
              scroll reaches its end so it never crowds the workspace. */}
          <div ref={footerRef} className={`sb-main-col shrink-0 overflow-hidden bg-[var(--sb-canvas)] transition-[max-height,opacity] duration-300 ${footerShown && !sedangMengetik && !pathname.startsWith("/app/pesan") ? "visible max-h-40 pb-3 pt-2 opacity-100" : "invisible max-h-0 opacity-0"}`} aria-hidden={!footerShown || sedangMengetik || pathname.startsWith("/app/pesan")}>
            <div className="flex flex-col items-center gap-2 rounded-[12px] border border-line bg-white px-4 py-2.5 text-center text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between sm:text-left">
              <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--sb-primary-500)] shadow-[0_0_0_3px_rgba(34,163,74,0.16)]" />
                <strong className="font-semibold text-ink">Sesi terverifikasi</strong>
                <span className="text-muted2">|</span>
                <span>Akun dan hak akses diperiksa melalui server</span>
              </span>
              <span className="flex flex-col items-center gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <span className="hidden sm:inline">Srikandi Buana © 2026 | Desa Ngadimulyo, Kec. Kedu, Kab. Temanggung</span>
                <span className="flex items-center gap-0.5 text-muted2">
                  <Link href="/galeri" aria-label="Dokumentasi kegiatan" className="inline-flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary-950)]"><Youtube size={14} /></Link>
                  <Link href="/kabar" aria-label="Kabar kelompok" className="inline-flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary-950)]"><Facebook size={14} /></Link>
                  <Link href="/kegiatan" aria-label="Agenda kegiatan" className="inline-flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary-950)]"><Instagram size={14} /></Link>
                  <Link href="/kontak" aria-label="Kontak" className="inline-flex h-6 w-6 items-center justify-center rounded-md transition hover:bg-[var(--sb-primary-50)] hover:text-[var(--sb-primary-950)]"><Mail size={14} /></Link>
                </span>
              </span>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
