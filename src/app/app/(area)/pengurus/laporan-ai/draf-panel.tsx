"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { FileText, Save, Sparkles, TriangleAlert } from "lucide-react";
import {
  buatDrafLaporan,
  simpanDrafLaporan,
  type DrafLaporanState,
  type SimpanLaporanState,
} from "@/app/actions/laporan-ai";

const AWAL: DrafLaporanState = { ok: false, message: "", draftId: "", judul: "", periode: "", konten: "", aiStatus: "" };
const AWAL_SIMPAN: SimpanLaporanState = { ok: false, message: "" };

const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function Tombol({ label, ikon }: { label: string; ikon: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--sb-primary-600)] px-4 text-[12.5px] font-semibold text-white transition hover:brightness-105 disabled:opacity-60"
    >
      {ikon}
      {pending ? "Memproses…" : label}
    </button>
  );
}

/** Panel penyusun draf: pilih periode → AI menyusun → sunting → simpan. */
export function DrafPanel({ bulanAwal, tahunAwal }: { bulanAwal: number; tahunAwal: number }) {
  const [state, aksiBuat] = useActionState(buatDrafLaporan, AWAL);
  const [stateSimpan, aksiSimpan] = useActionState(simpanDrafLaporan, AWAL_SIMPAN);
  const [judul, setJudul] = useState("");
  const [konten, setKonten] = useState("");
  const judulTampil = judul || state.judul;
  const kontenTampil = konten || state.konten;

  return (
    <div className="flex flex-col gap-5">
      <form action={aksiBuat} className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-4 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="bulan" className="sb-label mb-1">Periode</label>
            <div className="flex items-center gap-2">
              <select
                id="bulan"
                name="bulan"
                defaultValue={bulanAwal}
                className="h-9 rounded-xl border border-line bg-white px-3 text-[12.5px] text-ink outline-none focus:border-[var(--sb-primary-600)]"
              >
                {NAMA_BULAN.map((b, i) => (
                  <option key={b} value={i + 1}>{b}</option>
                ))}
              </select>
              <input
                type="number"
                name="tahun"
                defaultValue={tahunAwal}
                min={2020}
                max={2100}
                className="h-9 w-24 rounded-xl border border-line bg-white px-3 text-[12.5px] tabular-nums text-ink outline-none focus:border-[var(--sb-primary-600)]"
                aria-label="Tahun"
              />
            </div>
          </div>
          <div className="pt-5">
            <Tombol label="Susun draf dengan AI" ikon={<Sparkles size={15} aria-hidden />} />
          </div>
          <p className="max-w-sm pt-5 text-[11px] leading-relaxed text-muted">
            Draf disusun dari ringkasan data sistem (anggota, kegiatan, keuangan, panen) periode tersebut.
          </p>
        </div>
        {state.message ? (
          <p role="status" className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12px] leading-relaxed ${state.ok ? "border-line bg-white text-muted" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
            {!state.ok ? <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /> : null}
            {state.message}
          </p>
        ) : null}
      </form>

      {state.draftId ? (
        <form action={aksiSimpan} className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-4 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <FileText size={16} className="text-[var(--sb-primary-600)]" aria-hidden />
            <h3 className="text-[13px] font-semibold text-ink">Draf {state.periode}</h3>
            <span
              className={`rounded-full border px-2.5 py-[2px] text-[10.5px] font-semibold ${
                state.aiStatus === "sent"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {state.aiStatus === "sent" ? "Disusun AI dari data sistem" : "AI tidak menyusun — sunting manual"}
            </span>
          </div>
          <input type="hidden" name="draft_id" value={state.draftId} />
          <div>
            <label htmlFor="judul" className="sb-label mb-1">Judul laporan</label>
            <input
              id="judul"
              name="judul"
              value={judulTampil}
              onChange={(e) => setJudul(e.target.value)}
              maxLength={160}
              required
              className="h-9 w-full rounded-xl border border-line bg-white px-3 text-[12.5px] text-ink outline-none focus:border-[var(--sb-primary-600)]"
            />
          </div>
          <div>
            <label htmlFor="konten" className="sb-label mb-1">Isi laporan (dapat disunting)</label>
            <textarea
              id="konten"
              name="konten"
              value={kontenTampil}
              onChange={(e) => setKonten(e.target.value)}
              rows={16}
              maxLength={50000}
              required
              className="w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink outline-none focus:border-[var(--sb-primary-600)]"
            />
          </div>
          <div className="flex items-center gap-3">
            <Tombol label="Simpan draf" ikon={<Save size={15} aria-hidden />} />
            {stateSimpan.message ? (
              <p role="status" className={`text-[12px] font-medium ${stateSimpan.ok ? "text-emerald-700" : "text-red-600"}`}>
                {stateSimpan.message}
              </p>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}
