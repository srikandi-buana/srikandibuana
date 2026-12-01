"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Card, CardHeader, InfoTip } from "@/components/ui";
import type { ServiceAction } from "@/lib/service-actions";

/** Direktori modul layanan — baris padat agar halaman tetap ringkas. */
export function ServiceActionDirectory({ actions }: { actions: ServiceAction[] }) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("all");
  const normalized = query.trim().toLocaleLowerCase('id-ID');
  const filtered = actions.filter(action =>
    (mode === 'all' || (mode === 'create' ? action.create : action.manage)) &&
    `${action.label} ${action.group} ${action.note}`.toLocaleLowerCase('id-ID').includes(normalized));
  const groups = Array.from(new Set(filtered.map(action => action.group)));
  return (
    <section aria-labelledby="service-actions-title" className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="service-actions-title" className="text-[15px] font-bold text-ink">Modul layanan</h2>
          <InfoTip id="service-actions-tip" label="Tentang pintasan modul">
            <div>
              Pintasan membuka modul sumber, bukan menjalankan perubahan langsung. Pilih catatan di
              modul untuk ubah, arsip, pembatalan, atau hapus bila didukung.
            </div>
          </InfoTip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="sb-input h-9 w-[190px] text-[12px]"
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Cari layanan…"
            aria-label="Cari layanan"
          />
          <select className="sb-input h-9 w-[150px] text-[12px]" value={mode} onChange={event => setMode(event.target.value)} aria-label="Jenis akses">
            <option value="all">Semua akses</option>
            <option value="create">Dapat menambah</option>
            <option value="manage">Dapat mengelola</option>
          </select>
        </div>
      </div>
      <p role="status" className="mt-1.5 text-[11px] text-muted">{filtered.length} layanan sesuai filter dan kewenangan.</p>
      {!filtered.length ? (
        <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-5 text-[12px] text-muted">
          Tidak ada layanan yang cocok. Ubah filter atau hubungi pengurus bila penugasan akun belum sesuai.
        </p>
      ) : null}
      <div className="mt-3 space-y-4">
        {groups.map(group => (
          <Card key={group}>
            <CardHeader title={group} />
            <ul className="divide-y divide-line">
              {filtered.filter(action => action.group === group).map(action => (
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
        ))}
      </div>
    </section>
  );
}
