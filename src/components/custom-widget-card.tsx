import Link from "next/link";
import { ExternalLink, Link2 } from "lucide-react";
import type { CustomWidget } from "@/lib/dashboard-layout-schema";

/**
 * Kartu widget bebas (Dashboard Builder) — tautan kustom yang disusun admin di
 * tata letak dashboard. Hanya tautan: kueri data dan pembatasan akses tetap
 * diperiksa oleh halaman tujuan.
 */
export function CustomWidgetCard({ widget }: { widget: CustomWidget }) {
  const external = /^https:\/\//.test(widget.href);
  return (
    <Link
      href={widget.href}
      data-custom-widget={widget.id}
      className="group flex items-start gap-3 rounded-sb-sm border border-line bg-white p-3 transition hover:border-primary-300 hover:bg-primary-50/40"
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--sb-accent-300)]/15 text-[var(--sb-accent-200)]">
        {external ? <ExternalLink size={16} /> : <Link2 size={16} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink group-hover:text-primary-800">
          <span className="truncate">{widget.label}</span>
          <span className="shrink-0 rounded-full bg-[var(--sb-border)] px-2 py-0.5 text-[9px] font-semibold text-muted">
            Widget bebas
          </span>
        </span>
        {widget.description ? (
          <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">{widget.description}</span>
        ) : null}
        <span className="mt-1 block truncate text-[10.5px] text-muted2">{widget.href}</span>
      </span>
    </Link>
  );
}
