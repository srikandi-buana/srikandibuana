import Link from "next/link";
import type { ReactNode } from "react";
import {
  CalendarDays,
  ClipboardList,
  FileText,
  LineChart,
  ShoppingBag,
  Timer,
  Users,
  Wallet,
} from "lucide-react";

import { Card, CardHeader, InfoTip, Sparkline } from "@/components/ui";
import type { DashboardSpec, WidgetSpec } from "@/lib/dashboard-spec";
import type { WidgetData } from "@/lib/dashboard-data";

/* Nuansa per domain — membantu pembacaan cepat tanpa membaca teks panjang. */
const WIDGET_TINT: Record<string, { bg: string; fg: string }> = {
  amber: { bg: "var(--sb-accent-50)", fg: "var(--sb-accent-700)" },
  green: { bg: "var(--sb-success-bg)", fg: "var(--sb-primary)" },
  violet: { bg: "var(--sb-surface-2)", fg: "var(--sb-data-violet)" },
  teal: { bg: "var(--sb-border)", fg: "#0d6b70" },
  blue: { bg: "var(--sb-surface-2)", fg: "var(--sb-data-blue)" },
  rose: { bg: "var(--sb-danger-bg)", fg: "var(--sb-danger)" },
};

function visualFor(key: string): { tone: keyof typeof WIDGET_TINT; icon: ReactNode } {
  if (/^(ringkasan-keuangan|arus-|anggaran-)/.test(key)) return { tone: "green", icon: <Wallet size={16} /> };
  if (/^(pengajuan-|laporan-tertunda|notulen-|verifikasi-|jurnal-)/.test(key)) return { tone: "amber", icon: <Timer size={16} /> };
  if (/^dokumen-/.test(key)) return { tone: "violet", icon: <FileText size={16} /> };
  if (/^(rapat-|agenda-|kegiatan-|pelatihan-)/.test(key)) return { tone: "teal", icon: <CalendarDays size={16} /> };
  if (/^(tugas-|rencana-|program-)/.test(key)) return { tone: "blue", icon: <ClipboardList size={16} /> };
  if (/^(pesanan-|produk-)/.test(key)) return { tone: "rose", icon: <ShoppingBag size={16} /> };
  if (/^(tim-|status-|profil-)/.test(key)) return { tone: "green", icon: <Users size={16} /> };
  return { tone: "blue", icon: <LineChart size={16} /> };
}

function WidgetCard({ spec, data }: { spec: WidgetSpec; data: WidgetData }) {
  const visual = visualFor(spec.key);
  const tint = WIDGET_TINT[visual.tone];
  return (
    <Card>
      <div className="flex items-start gap-3 px-5 pt-4 pb-4 2xl:px-6 2xl:pt-5 2xl:pb-5">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px]"
          style={{ background: tint.bg, color: tint.fg }}
          aria-hidden
        >
          {visual.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="pt-1 text-[12.5px] font-semibold leading-snug text-ink 2xl:text-[14px]">{spec.title}</h3>
            <div className="flex shrink-0 items-center gap-1">
              {data.unavailable ? (
                <span className="rounded-full bg-[var(--sb-danger-bg,var(--sb-danger-bg))] px-2 py-0.5 text-[9px] font-semibold text-[var(--sb-danger,var(--sb-danger))]">
                  Sumber tidak tersedia
                </span>
              ) : null}
              {/* Metadata teknis pindah ke tooltip — tampilan kartu tetap ringan. */}
              <InfoTip id={`widget-tip-${spec.key}`} label={`Rincian teknis widget ${spec.title}`}>
                <div className="space-y-1">
                  <div>
                    <span className="font-semibold text-ink2">Sumber data:</span> {spec.source}
                  </div>
                  <div>
                    <span className="font-semibold text-ink2">Definisi:</span> {spec.definition}
                  </div>
                  <div>
                    <span className="font-semibold text-ink2">Rentang waktu:</span> {spec.window}
                    {" · "}
                    <span className="font-semibold text-ink2">Izin:</span> {spec.permission}
                  </div>
                </div>
              </InfoTip>
            </div>
          </div>
          <div className="mt-2.5 flex items-end justify-between gap-3">
                    <div className="font-display text-[20px] leading-none font-extrabold tabular-nums text-ink 2xl:text-[24px]">
                      {data.value}
                    </div>
            {!data.unavailable && data.trend && data.trend.length >= 2 && data.trendLabel ? (
              <Sparkline points={data.trend} label={data.trendLabel} />
            ) : null}
          </div>
          {data.detail ? <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted 2xl:text-[12.5px]">{data.detail}</p> : null}
          {data.rows?.length ? (
            <ul className="mt-2 space-y-1.5">
              {data.rows.map((row, index) => (
                <li key={`${spec.key}-${index}`} className="flex items-baseline justify-between gap-2 text-[11px] 2xl:text-[12px]">
                  {row.href ? (
                    <Link href={row.href} className="truncate font-medium text-ink2 underline-offset-2 hover:underline">
                      {row.label}
                    </Link>
                  ) : (
                    <span className="truncate text-ink2">{row.label}</span>
                  )}
                  {row.meta ? <span className="shrink-0 text-[10px] text-muted 2xl:text-[11px]">{row.meta}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-2.5 flex items-start gap-1.5 border-t border-line pt-2 text-[11px] leading-relaxed text-muted">
            <span aria-hidden="true" className="mt-px shrink-0 font-semibold text-primary-600">→</span>
            <span><span className="font-semibold text-ink2">Tindak lanjut:</span> {spec.followUp}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

export function DashboardAudience({
  spec,
  widgets,
  scopeNote,
}: {
  spec: DashboardSpec;
  widgets: WidgetData[];
  scopeNote: string;
}): ReactNode {
  const byKey = new Map(widgets.map((data) => [data.key, data]));
  return (
    <section className="mt-8 space-y-5" data-dashboard-audience={spec.audience}>
      <Card>
        <CardHeader title={spec.title} subtitle={scopeNote} />
        {spec.quickActions.length ? (
          <div className="flex flex-wrap gap-2 px-5 pb-4 pt-1">
            {spec.quickActions.map((action) => (
              <Link
                key={action.href + action.label}
                href={action.href}
                className="sb-btn sb-btn-outline !h-9 px-3.5 text-[11.5px]"
              >
                {action.label}
              </Link>
            ))}
          </div>
        ) : null}
      </Card>
      <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {spec.widgets.map((widget) => (
          <WidgetCard
            key={widget.key}
            spec={widget}
            data={byKey.get(widget.key) ?? { key: widget.key, value: "—", unavailable: true }}
          />
        ))}
      </div>
    </section>
  );
}
