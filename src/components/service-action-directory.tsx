"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Card } from "@/components/ui";
import type { ServiceAction } from "@/lib/service-actions";

/**
 * Direktori layanan: judul & keterangan asli dipertahankan, navigasi antar
 * grup kini memakai Tab — satu grup tampil per tab, tanpa gulir kartu bertumpuk.
 */
export function ServiceActionDirectory({ actions }: { actions: ServiceAction[] }) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("all");
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const normalized = query.trim().toLocaleLowerCase('id-ID');
  const filtered = useMemo(() => actions.filter(action =>
    (mode === 'all' || (mode === 'create' ? action.create : action.manage)) &&
    `${action.label} ${action.group} ${action.note}`.toLocaleLowerCase('id-ID').includes(normalized)), [actions, mode, normalized]);
  const groups = useMemo(() => Array.from(new Set(filtered.map(action => action.group))), [filtered]);
  const searching = normalized.length > 0;
  const currentGroup = activeGroup && groups.includes(activeGroup) ? activeGroup : groups[0] ?? null;
  const shown = searching ? filtered : filtered.filter(action => action.group === currentGroup);

  return (
    <section aria-labelledby="service-actions-title" className="mt-6">
      <h2 id="service-actions-title" className="text-lg font-bold text-ink">Semua tindakan layanan</h2>
      <p className="mt-1 text-sm text-muted">
        Pintasan membuka modul sumber, bukan menjalankan perubahan langsung. Pilih catatan di modul
        untuk ubah, arsip, pembatalan, atau hapus bila didukung.
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_220px]">
        <label className="text-sm text-ink2">Cari layanan
          <input
            className="sb-input mt-1 h-9 text-[12.5px]"
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Mis. jurnal, produk, pelatihan…"
          />
        </label>
        <label className="text-sm text-ink2">Jenis akses
          <select className="sb-input mt-1 h-9 text-[12.5px]" value={mode} onChange={event => setMode(event.target.value)}>
            <option value="all">Semua yang dapat diakses</option>
            <option value="create">Dapat menambah</option>
            <option value="manage">Dapat mengelola</option>
          </select>
        </label>
      </div>
      <p role="status" className="mt-2 text-xs text-muted">
        {searching ? `${filtered.length} layanan cocok dengan pencarian.` : `${filtered.length} layanan sesuai filter dan kewenangan.`}
      </p>

      {/* Tab antar grup — satu panel per tab; pencarian menampilkan hasil lintas grup. */}
      {!searching && groups.length > 0 ? (
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Grup layanan">
          {groups.map(group => {
            const count = filtered.filter(action => action.group === group).length;
            const selected = group === currentGroup;
            return (
              <button
                key={group}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveGroup(group)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                  selected
                    ? "bg-primary-700 text-white shadow-sm"
                    : "border border-line bg-white text-ink2 hover:border-primary-300 hover:text-primary-800"
                }`}
              >
                {group}
                <span className={`rounded-full px-1.5 text-[10px] font-bold ${selected ? "bg-white/20 text-white" : "bg-[var(--sb-primary-50)] text-muted"}`}>{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {!filtered.length ? (
        <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-5 text-[12px] text-muted">
          Tidak ada layanan yang cocok. Ubah filter atau hubungi pengurus bila hak akses Anda belum sesuai.
        </p>
      ) : (
        <div className="mt-3" role="tabpanel" aria-label={searching ? "Hasil pencarian" : currentGroup ?? "Layanan"}>
          {searching && currentGroup ? (
            <p className="mb-2 text-[11px] font-semibold text-muted">Hasil pencarian lintas grup</p>
          ) : null}
          <Card>
            <ul className="divide-y divide-line">
              {shown.map(action => (
                <li key={action.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2.5 sm:px-6">
                  <div className="min-w-0 flex-1 basis-52">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[12.5px] font-semibold text-ink">{action.label}</h3>
                      <span className="inline-flex flex-wrap gap-1">
                        <Badge>Lihat</Badge>
                        {action.create ? <Badge tone="success">Tambah</Badge> : null}
                        {action.manage ? <Badge tone="info">Kelola</Badge> : null}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted" title={action.note}>{action.note}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    {action.create && action.createHref ? (
                      <Link className="sb-btn sb-btn-primary !h-8 px-3 text-[11px]" href={action.createHref} aria-label={`Tambah ${action.label}`}>Tambah</Link>
                    ) : null}
                    <Link className="sb-btn sb-btn-outline !h-8 px-3 text-[11px]" href={action.href} aria-label={`Buka ${action.label}`}>
                      {action.manage ? 'Kelola' : 'Buka'} →
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </section>
  );
}
