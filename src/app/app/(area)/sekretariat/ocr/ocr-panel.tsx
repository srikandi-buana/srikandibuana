"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { FileScan, Save, TriangleAlert, Upload } from "lucide-react";
import {
  prosesOcrDokumen,
  simpanDataOcr,
  type OcrState,
  type SimpanOcrState,
} from "@/app/actions/ocr-dokumen";

const AWAL_OCR: OcrState = { ok: false, message: "", runId: "", jenis: "", data: {}, peringatan: [] };
const AWAL_SIMPAN: SimpanOcrState = { ok: false, message: "", personId: "" };

const KOLOM_TINJAU: Array<{ kunci: string; label: string; lebar?: string; placeholder?: string }> = [
  { kunci: "nama", label: "Nama *", lebar: "sm:col-span-2" },
  { kunci: "nik", label: "NIK", placeholder: "16 digit" },
  { kunci: "nomor_akta", label: "Nomor Akta" },
  { kunci: "tempat_lahir", label: "Tempat Lahir" },
  { kunci: "tanggal_lahir", label: "Tanggal Lahir", placeholder: "YYYY-MM-DD" },
  { kunci: "jenis_kelamin", label: "Jenis Kelamin" },
  { kunci: "rt_rw", label: "RT/RW" },
  { kunci: "alamat", label: "Alamat", lebar: "sm:col-span-2" },
  { kunci: "desa", label: "Desa/Kelurahan" },
  { kunci: "kecamatan", label: "Kecamatan" },
  { kunci: "kabupaten", label: "Kabupaten/Kota" },
  { kunci: "provinsi", label: "Provinsi" },
  { kunci: "nama_ayah", label: "Nama Ayah" },
  { kunci: "nama_ibu", label: "Nama Ibu" },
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

/** Panel OCR dua tahap: unggah → tinjau hasil → simpan sebagai data orang. */
export function OcrPanel({ dapatSimpan }: { dapatSimpan: boolean }) {
  const [stateOcr, aksiOcr] = useActionState(prosesOcrDokumen, AWAL_OCR);
  const [stateSimpan, aksiSimpan] = useActionState(simpanDataOcr, AWAL_SIMPAN);
  const [draf, setDraf] = useState<Record<string, string>>({});
  const nilai = (k: string) => (draf[k] !== undefined ? draf[k] : stateOcr.data[k] ?? "");

  return (
    <div className="flex flex-col gap-5">
      <form action={aksiOcr} className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-4 py-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="sb-label">Jenis dokumen</span>
            <label className="flex items-center gap-1.5 text-[12.5px] text-ink">
              <input type="radio" name="jenis" value="ktp" defaultChecked /> KTP
            </label>
            <label className="flex items-center gap-1.5 text-[12.5px] text-ink">
              <input type="radio" name="jenis" value="akta" /> Akta Kelahiran
            </label>
          </div>
          <input
            type="file"
            name="berkas"
            accept="image/jpeg,image/png,image/webp"
            required
            className="text-[12px] text-muted file:mr-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-ink"
          />
          <Tombol label="Ekstrak dengan AI" ikon={<Upload size={15} aria-hidden />} />
        </div>
        <p className="text-[11px] leading-relaxed text-muted">
          Format JPEG/PNG/WebP, maksimal 5 MB. Hasil ekstraksi AI adalah bahan tinjauan — kolom yang tidak terbaca
          dibiarkan kosong, tidak ditebak.
        </p>
        {stateOcr.message ? (
          <p role="status" className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12px] leading-relaxed ${stateOcr.ok ? "border-line bg-white text-muted" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
            {!stateOcr.ok ? <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /> : null}
            {stateOcr.message}
          </p>
        ) : null}
      </form>

      {stateOcr.runId && Object.keys(stateOcr.data).length > 0 ? (
        <form action={aksiSimpan} className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-4 py-4">
          <div className="flex items-center gap-2">
            <FileScan size={16} className="text-[var(--sb-primary-600)]" aria-hidden />
            <h3 className="text-[13px] font-semibold text-ink">Hasil ekstraksi — tinjau sebelum disimpan</h3>
          </div>
          {stateOcr.peringatan.length > 0 ? (
            <ul className="flex flex-col gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
              {stateOcr.peringatan.map((p) => (
                <li key={p} className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-amber-800">
                  <TriangleAlert size={12} className="mt-0.5 shrink-0" aria-hidden /> {p}
                </li>
              ))}
            </ul>
          ) : null}
          <input type="hidden" name="run_id" value={stateOcr.runId} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {KOLOM_TINJAU.map((k) => (
              <div key={k.kunci} className={k.lebar ?? ""}>
                <label htmlFor={`ocr-${k.kunci}`} className="sb-label mb-1">{k.label}</label>
                <input
                  id={`ocr-${k.kunci}`}
                  name={k.kunci}
                  value={nilai(k.kunci)}
                  placeholder={k.placeholder}
                  onChange={(e) => setDraf((d) => ({ ...d, [k.kunci]: e.target.value }))}
                  maxLength={300}
                  className="h-9 w-full rounded-xl border border-line bg-white px-3 text-[12.5px] text-ink outline-none focus:border-[var(--sb-primary-600)]"
                />
              </div>
            ))}
          </div>
          {!dapatSimpan ? (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-800">
              <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
              Menyimpan data orang memerlukan izin keanggotaan (membership:activate). Anda masih dapat meninjau hasil.
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            <Tombol label="Simpan sebagai data orang" ikon={<Save size={15} aria-hidden />} />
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
