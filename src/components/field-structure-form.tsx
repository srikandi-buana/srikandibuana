"use client";

import { useActionState } from "react";
import { saveFieldStructure } from "@/app/actions/field-settings";

/**
 * Editor struktur & masa jabatan bidang — mencatat dasar keputusan (nomor dan
 * tanggal SK), koordinator definitif, dan masa jabatan sebagai data organisasi.
 * Isian kosong berarti belum dicatat; sistem tidak mengarang nilai.
 */
export function FieldStructureForm({ field, version, decisionNumber, decisionDate, decisionNote, coordinatorName, coordinatorNote, periodStart, periodEnd }: {
  field: string;
  version: string;
  decisionNumber: string;
  decisionDate: string;
  decisionNote: string;
  coordinatorName: string;
  coordinatorNote: string;
  periodStart: string;
  periodEnd: string;
}) {
  const [state, action, pending] = useActionState(saveFieldStructure, { message: "" });
  return (
    <form action={action} className="space-y-3 p-4">
      <input type="hidden" name="field_key" value={field} />
      <input type="hidden" name="version" value={version} />

      <fieldset className="space-y-3">
        <legend className="text-[11px] font-semibold uppercase tracking-wide text-muted">Dasar keputusan (SK)</legend>
        <label className="block text-sm">
          Nomor keputusan
          <input name="decision_number" defaultValue={decisionNumber} maxLength={200} placeholder="Contoh: 001/SK/KSB/XII/2026" className="sb-input mt-1" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            Tanggal keputusan
            <input name="decision_date" type="date" min="1900-01-01" max="2199-12-31" defaultValue={decisionDate} className="sb-input mt-1" />
          </label>
          <label className="block text-sm">
            Catatan
            <input name="decision_note" defaultValue={decisionNote} maxLength={1000} className="sb-input mt-1" />
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-[11px] font-semibold uppercase tracking-wide text-muted">Koordinator</legend>
        <label className="block text-sm">
          Nama koordinator definitif
          <input name="coordinator_name" defaultValue={coordinatorName} maxLength={200} className="sb-input mt-1" />
        </label>
        <label className="block text-sm">
          Catatan koordinator
          <input name="coordinator_note" defaultValue={coordinatorNote} maxLength={500} className="sb-input mt-1" />
        </label>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-[11px] font-semibold uppercase tracking-wide text-muted">Masa jabatan</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            Mulai
            <input name="period_start" type="date" min="1900-01-01" max="2199-12-31" defaultValue={periodStart} className="sb-input mt-1" />
          </label>
          <label className="block text-sm">
            Berakhir
            <input name="period_end" type="date" min="1900-01-01" max="2199-12-31" defaultValue={periodEnd} className="sb-input mt-1" />
          </label>
        </div>
      </fieldset>

      <p className="text-xs text-muted">
        Data ini adalah keputusan resmi organisasi. Isian kosong tetap tampil sebagai belum dicatat — sistem tidak mengarang nilai.
      </p>
      <button type="submit" className="sb-btn sb-btn-primary" disabled={pending}>{pending ? "Menyimpan…" : "Simpan struktur"}</button>
      <p role="status" className="text-sm text-muted">{state.message}</p>
    </form>
  );
}
