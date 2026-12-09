"use client";

import { RichTextEditor } from "@/components/rich-text-editor";

import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { changeStudioApplicationStatus } from '@/app/actions/studio-applications';

export function ApplicationStatusForm({ field, enabled, version, unitActive }: {
  field: string; enabled: boolean; version: string; unitActive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(changeStudioApplicationStatus, { ok: false, message: '' });
  const router = useRouter();
  return <div className="w-full">
    <button type="button" className="sb-btn sb-btn-outline min-h-11" aria-expanded={open} onClick={() => setOpen(!open)}>{enabled ? 'Nonaktifkan aplikasi' : 'Aktifkan aplikasi'}</button>
    {open ? <form action={action} className="mt-3 space-y-3 rounded-xl border border-line bg-paper p-4">
      <input type="hidden" name="field_key" value={field} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="state" value={enabled ? 'disabled' : 'enabled'} />
      <p className="text-xs leading-relaxed text-muted">Perubahan hanya memengaruji status tampil bidang — data tidak dihapus atau dicabutan role, aktivasi unit, atau pemasangan layanan baru. Riwayat tetap dapat dibaca sesuai izin.</p>
      {!enabled && !unitActive ? <p className="text-sm text-danger">Unit organisasi belum aktif; aktivasi aplikasi diblokir.</p> : null}
      <label className="block text-sm">Alasan perubahan<RichTextEditor required name="reason" minLength={10} maxLength={1000} rows={3} className="w-full"  /></label>
      <label className="block text-sm">Ketik <strong>{field}</strong> untuk konfirmasi<input required name="confirmation" autoComplete="off" className="sb-input w-full mt-1" /></label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending || result.ok || (!enabled && !unitActive)} className="sb-btn sb-btn-primary min-h-11">{pending ? 'Menyimpan…' : result.ok ? 'Tersimpan' : 'Simpan perubahan status'}</button>
        <button type="button" onClick={() => router.refresh()} className="sb-btn sb-btn-outline min-h-11">Muat ulang status</button>
      </div>
      <p role="status" className="text-sm text-muted">{result.message}</p>
    </form> : null}
  </div>;
}
