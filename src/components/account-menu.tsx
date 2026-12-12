"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, CircleHelp, LayoutDashboard, LogOut, Settings, User } from "lucide-react";
import { logout, switchIdentityContext } from "@/app/actions/auth";
import type { IdentityContext } from "@/lib/identity";
import { urlFotoProfil } from "@/lib/foto-orang";
import { Avatar } from "@/components/ui";

/** Data identitas yang dibutuhkan menu akun (serializable dari server). */
export interface AccountMenuIdentity {
  name: string;
  role: string;
  scope: string;
  avatarAssetId?: string | null;
  note: string;
  home: string;
  field?: string;
  assignmentId?: string;
  contexts?: IdentityContext[];
}

/**
 * Menu akun — SATU elemen identitas untuk seluruh aplikasi (topbar dashboard
 * maupun header publik): pil avatar+nama+peran, dropdown berisi info identitas,
 * pengalih konteks peran, tautan akun, dan Keluar. Perilakunya sama di mana
 * pun dipasang; `showHomeLink` menambah item "Buka dasbor" saat dipakai di
 * luar ruang kerja.
 */
export function AccountMenu({
  identity,
  showHomeLink = false,
  onOpen,
}: {
  identity: AccountMenuIdentity;
  showHomeLink?: boolean;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => { setOpen((v) => !v); onOpen?.(); }}
        className="inline-flex items-center gap-1.5 rounded-xl bg-white py-1 pl-1 pr-1 ring-1 ring-black/10 shadow-sm transition hover:ring-[var(--sb-primary-300)] sm:pr-2.5"
        aria-expanded={open}
        aria-label="Menu akun"
      >
        <Avatar name={identity.name} size={28} photoSrc={urlFotoProfil(identity.avatarAssetId)} className="bg-[var(--sb-primary-700)] text-white ring-2 ring-[var(--sb-primary-200)]" />
        <span className="hidden text-left sm:block">
          <span className="block text-[11.5px] font-semibold leading-tight text-ink">{identity.name}</span>
          <span className="block text-[9.5px] leading-tight text-muted2">{identity.role}</span>
        </span>
        <ChevronDown size={12} className="hidden text-muted2 sm:block" />
      </button>
      {open && (
        <div className="fixed inset-x-3 top-[76px] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(92vw,300px)]">
          <div className="overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_28px_60px_-24px_rgba(15,26,43,0.4)] animate-rise">
            <div className="border-b border-line px-4 py-3">
              <div className="text-[12.5px] font-semibold text-ink">{identity.name}</div>
              <div className="text-[11px] text-muted">{identity.role} · {identity.scope}</div>
              <div className="mt-1.5 text-[10.5px] leading-snug text-muted2">{identity.note}</div>
            </div>
            {(identity.contexts?.length ?? 0) > 1 ? (
              <div className="border-b border-line px-2 py-2">
                <div className="px-2 pb-1 pt-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-muted2">
                  Ganti konteks peran
                </div>
                {identity.contexts?.map((ctx) => {
                  const active = ctx.assignmentId === identity.assignmentId;
                  return (
                    <form key={ctx.assignmentId} action={switchIdentityContext}>
                      <input type="hidden" name="assignment_id" value={ctx.assignmentId} />
                      <button
                        type="submit"
                        className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left text-[11px] hover:bg-surface2 ${active ? "bg-surface2 font-semibold text-primary-700" : "text-ink2"}`}
                      >
                        <span>
                          {ctx.role}
                          {ctx.field ? ` · ${ctx.field}` : ""} — {ctx.scope}
                        </span>
                        {active ? <span aria-hidden="true">✓</span> : null}
                      </button>
                    </form>
                  );
                })}
              </div>
            ) : null}
            <div className="border-t border-line px-2 py-2">
              {showHomeLink ? (
          <Link href={identity.home} className="flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11.5px] font-semibold text-primary-700 hover:bg-surface2"><LayoutDashboard size={13} /> Buka dasbor</Link>
        ) : null}
        <Link href="/app/profil" className="flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11.5px] text-ink2 hover:bg-surface2"><User size={13} className="text-muted2" /> Profil Saya</Link>
        <Link href="/app/pengaturan" className="flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11.5px] text-ink2 hover:bg-surface2"><Settings size={13} className="text-muted2" /> Pengaturan</Link>
              <Link href="/bantuan" className="flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11.5px] text-ink2 hover:bg-surface2"><CircleHelp size={13} className="text-muted2" /> Pusat bantuan</Link>
              <form action={logout}>
                <button
                  type="submit"
                  className="flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[11.5px] font-semibold text-[var(--sb-danger)] hover:bg-[var(--sb-danger-bg)]"
                >
                  <LogOut size={13} /> Keluar
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>  );
}
