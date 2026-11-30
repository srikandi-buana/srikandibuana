"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Card, CardHeader } from "@/components/ui";
import type { ServiceAction } from "@/lib/service-actions";

export function ServiceActionDirectory({ actions }: { actions: ServiceAction[] }) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("all");
  const normalized = query.trim().toLocaleLowerCase('id-ID');
  const filtered = actions.filter(action =>
    (mode === 'all' || (mode === 'create' ? action.create : action.manage)) &&
    `${action.label} ${action.group} ${action.note}`.toLocaleLowerCase('id-ID').includes(normalized));
  const groups = Array.from(new Set(filtered.map(action => action.group)));
  return <section aria-labelledby="service-actions-title" className="mt-8 space-y-4">
    <div>
      <h2 id="service-actions-title" className="text-lg font-bold text-ink">Semua tindakan layanan</h2>
      <p className="mt-1 text-sm text-muted">Pintasan membuka modul sumber, bukan menjalankan perubahan langsung. Pilih catatan di modul untuk ubah, arsip, pembatalan, atau hapus bila didukung.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
      <label className="text-sm">Cari layanan<input className="sb-input mt-1" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Mis. jurnal, produk, pelatihan…" /></label>
      <label className="text-sm">Jenis akses<select className="sb-input mt-1" value={mode} onChange={event => setMode(event.target.value)}>
        <option value="all">Semua yang dapat diakses</option><option value="create">Dapat menambah</option><option value="manage">Dapat mengelola</option>
      </select></label>
    </div>
    <p role="status" className="text-xs text-muted">{filtered.length} layanan sesuai filter dan kewenangan.</p>
    {!filtered.length ? <p className="rounded-xl border border-line p-5 text-sm text-muted">Tidak ada layanan yang cocok. Ubah filter atau hubungi pengurus bila penugasan akun belum sesuai.</p> : null}
    {groups.map(group => <Card key={group}>
      <CardHeader title={group} />
      <ul className="divide-y divide-line">{filtered.filter(action => action.group === group).map(action => <li key={action.key} className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 basis-48">
          <h3 className="text-sm font-semibold text-ink">{action.label}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">{action.note}</p>
          <div className="mt-2 flex flex-wrap gap-2"><Badge>Lihat</Badge>{action.create ? <Badge tone="success">Tambah</Badge> : null}{action.manage ? <Badge tone="info">Kelola sesuai status</Badge> : null}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {action.create && action.createHref ? <Link className="sb-btn sb-btn-primary min-h-11" href={action.createHref} aria-label={`Tambah ${action.label}`}>Tambah</Link> : null}
          <Link className="sb-btn sb-btn-outline min-h-11 shrink-0" href={action.href} aria-label={`Buka ${action.label}`}>{action.manage ? 'Lihat & kelola' : 'Lihat'} →</Link>
        </div>
      </li>)}</ul>
    </Card>)}
  </section>;
}
