"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import { logout, switchIdentityContext } from "@/app/actions/auth";
import type { IdentityContext } from "@/lib/identity";

/** Data identitas yang dibutuhkan menu akun (serializable dari server). */
export interface AccountMenuIdentity {
  name: string;
  role: string;
  scope: string;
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
  const pathname = usePathname();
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
    <div className="relative">
      <button
        type="button"
        onClick={() => { setOpen((v) => !v); onOpen?.(); }}
        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sb-primary-950)]/55 py-1 pl-1 pr-2.5 ring-1 ring-inset ring-white/20 hover:bg-[var(--sb-primary-950)]/80"
        aria-expanded={open}
        aria-label="Menu akun"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--sb-accent-300)] text-[11px] font-bold text-[var(--sb-on-accent)]">
          {identity.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
        </span>
        <span className="hidden text-left sm:block" data-contrast-bg="var(--sb-primary-950)">
          <span className="block text-[11.5px] font-semibold leading-tight text-white">{identity.name}</span>
          <span className="block text-[9.5px] leading-tight text-[var(--sb-primary-200)]">{identity.role}</span>
        </span>
        <ChevronDown size={12} className="hidden text-white/70 sm:block" />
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
          <Link href={identity.home} className="flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11.5px] font-semibold text-primary-700 hover:bg-surface2">Buka dasbor</Link>
        ) : null}
        <Link href="/app/profil" className="flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11.5px] text-ink2 hover:bg-surface2">Profil &amp; preferensi</Link>
              <Link href="/bantuan" className="flex items-center gap-2 rounded-[7px] px-2 py-1.5 text-[11.5px] text-ink2 hover:bg-surface2">Pusat bantuan</Link>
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
