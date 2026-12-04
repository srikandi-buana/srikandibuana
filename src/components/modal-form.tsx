"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * ModalForm — pola baku input data dashboard: tombol pemicu membuka dialog
 * berisi formulir (children dapat dirender server dengan server action).
 * Satu pintu untuk semua kasus serupa; jangan menambah formulir inline panjang
 * di dalam daftar.
 */
export function ModalForm({
  title,
  subtitle,
  triggerLabel,
  triggerIcon,
  triggerTone = "outline",
  triggerClassName,
  size = "lg",
  children,
}: {
  title: string;
  subtitle?: string;
  triggerLabel: string;
  triggerIcon?: ReactNode;
  triggerTone?: "primary" | "outline" | "ghost";
  triggerClassName?: string;
  size?: "md" | "lg";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={triggerClassName ?? `sb-btn sb-btn-${triggerTone}`}
      >
        {triggerIcon} {triggerLabel}
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-[95] flex items-start justify-center overflow-y-auto bg-ink/45 p-4 sm:p-8"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={`w-full ${size === "lg" ? "max-w-3xl" : "max-w-lg"} rounded-2xl border border-line bg-white shadow-2xl outline-none`}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <h2 id={titleId} className="font-display text-[16px] font-semibold text-ink">
                  {title}
                </h2>
                {subtitle ? (
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{subtitle}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup formulir"
                className="shrink-0 rounded-[9px] border border-line px-2 py-1 text-[11px] text-muted hover:border-ink2/40 hover:text-ink"
              >
                <X size={14} />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
          </div>
        </div>
      ) : null}
    </>
  );
}
