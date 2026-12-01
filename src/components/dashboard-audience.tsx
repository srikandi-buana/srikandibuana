import Link from "next/link";
import type { ReactNode } from "react";

import { Card, CardHeader } from "@/components/ui";
import type { DashboardSpec, WidgetSpec } from "@/lib/dashboard-spec";
import type { WidgetData } from "@/lib/dashboard-data";

function WidgetCard({ spec, data }: { spec: WidgetSpec; data: WidgetData }) {
  return (
    <Card>
      <div className="space-y-2 px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[12px] font-semibold text-ink">{spec.title}</h3>
          {data.unavailable ? (
            <span className="rounded-full bg-[var(--sb-danger-bg,#fdecec)] px-2 py-0.5 text-[9px] font-semibold text-[var(--sb-danger,#b42318)]">
              Sumber tidak tersedia
            </span>
          ) : null}
        </div>
        <div className="text-[22px] font-bold leading-none text-ink">{data.value}</div>
        {data.detail ? <p className="text-[11px] text-muted">{data.detail}</p> : null}
        {data.rows?.length ? (
          <ul className="space-y-1">
            {data.rows.map((row, index) => (
              <li key={`${spec.key}-${index}`} className="flex items-baseline justify-between gap-2 text-[11px]">
                {row.href ? (
                  <Link href={row.href} className="truncate font-medium text-ink2 underline-offset-2 hover:underline">
                    {row.label}
                  </Link>
                ) : (
                  <span className="truncate text-ink2">{row.label}</span>
                )}
                {row.meta ? <span className="shrink-0 text-[10px] text-muted">{row.meta}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="rounded-md bg-[var(--sb-surface-2,#edf4f1)] px-2.5 py-2 text-[9.5px] leading-relaxed text-[var(--sb-muted,#52645c)]">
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
          <div>
            <span className="font-semibold text-ink2">Tindak lanjut:</span> {spec.followUp}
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
    <section className="mt-6 space-y-4" data-dashboard-audience={spec.audience}>
      <Card>
        <CardHeader title={spec.title} subtitle={scopeNote} />
        {spec.quickActions.length ? (
          <div className="flex flex-wrap gap-2 px-4 pb-4">
            {spec.quickActions.map((action) => (
              <Link
                key={action.href + action.label}
                href={action.href}
                className="sb-btn sb-btn-outline !h-8 !px-3 text-[11px]"
              >
                {action.label}
              </Link>
            ))}
          </div>
        ) : null}
      </Card>
      <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
