"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { changeStudioUnit } from "@/app/actions/studio-units";

interface UnitEditorRow {
  id: string;
  unit_key: string;
  name: string;
  unit_type: string;
  mandate: string | null;
  parent_id: string | null;
  sort_order: number;
  is_active: boolean;
}

const JENIS_UNIT: { value: string; label: string }[] = [
  { value: "executive", label: "Pimpinan" },
  { value: "secretariat", label: "Sekretariat" },
  { value: "finance", label: "Keuangan" },
  { value: "field", label: "Bidang" },
  { value: "support", label: "Pendukung" },
];

const inputKelas = "h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3";

function StatusPesan({ result, pending }: { result: { ok: boolean; message: string }; pending: boolean }) {
  return <p role="status" className="text-[11.5px] text-ink3">{pending ? "Menyimpan…" : result.message}</p>;
}

/**
 * Editor tata kelola — struktur unit organisasi. Kunci unit tetap setelah
 * dibuat; unit tidak dihapus (nonaktifkan bila tidak lagi berlaku). Jabatan,
 * periode, dan penugasan tetap mengikuti dokumen organisasi.
 */
export function UnitEditorPanel({ units }: { units: UnitEditorRow[] }) {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <UnitCreateForm units={units} />
      {units.map((unit) => (
        <UnitEditForm key={unit.id} unit={unit} units={units} />
      ))}
      <div>
        <button type="button" onClick={() => router.refresh()} className="sb-btn h-9 px-3 text-[11.5px]">
          Muat ulang daftar unit
        </button>
      </div>
    </div>
  );
}

function UnitCreateForm({ units }: { units: UnitEditorRow[] }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(changeStudioUnit, { ok: false, message: "" });
  return (
    <div>
      <button type="button" className="sb-btn sb-btn-primary h-10 px-3 text-[12px]" aria-expanded={open} onClick={() => setOpen(!open)}>
        Tambah unit
      </button>
      {open ? (
        <form action={action} className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-4">
          <input type="hidden" name="mode" value="create" />
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Kunci unit (huruf kecil, tetap setelah dibuat)</p>
              <input name="unit_key" required placeholder="mis. sekretariat-umum" className={inputKelas + " font-mono text-[12px]"} />
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Nama unit</p>
              <input name="name" required minLength={2} maxLength={120} className={inputKelas} />
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Jenis</p>
              <select name="unit_type" required className={inputKelas}>
                {JENIS_UNIT.map((jenis) => <option key={jenis.value} value={jenis.value}>{jenis.label}</option>)}
              </select>
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Unit induk (opsional)</p>
              <select name="parent_id" className={inputKelas}>
                <option value="">— Tanpa induk —</option>
                {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
              </select>
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Urutan</p>
              <input name="sort_order" type="text" inputMode="numeric" defaultValue="0" className={inputKelas} />
            </div>
          </div>
          <div>
            <p className="mb-1 text-[11.5px] text-ink3">Mandat (opsional)</p>
            <textarea name="mandate" rows={2} maxLength={5000} className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink1 outline-none focus:border-line3" />
          </div>
          <label className="block text-[11.5px] text-ink2">
            Alasan (10–1000 karakter)
            <textarea name="reason" required minLength={10} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12.5px] text-ink1 outline-none focus:border-line3" />
          </label>
          <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary h-10 px-3 text-[12px]">
            {result.ok ? "Tersimpan" : "Simpan unit baru"}
          </button>
          <StatusPesan result={result} pending={pending} />
        </form>
      ) : null}
    </div>
  );
}

function UnitEditForm({ unit, units }: { unit: UnitEditorRow; units: UnitEditorRow[] }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(changeStudioUnit, { ok: false, message: "" });
  return (
    <div className="rounded-xl border border-line bg-paper2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-ink1">{unit.name}</p>
          <p className="font-mono text-[10px] text-ink3">
            {unit.unit_key} · {JENIS_UNIT.find((j) => j.value === unit.unit_type)?.label ?? unit.unit_type} · {unit.is_active ? "Aktif" : "Nonaktif"}
          </p>
        </div>
        <button type="button" className="sb-btn h-9 px-3 text-[11.5px]" aria-expanded={open} onClick={() => setOpen(!open)}>
          Ubah
        </button>
      </div>
      {open ? (
        <form action={action} className="space-y-2 border-t border-line px-4 py-3">
          <input type="hidden" name="mode" value="update" />
          <input type="hidden" name="unit_id" value={unit.id} />
          <input type="hidden" name="unit_key" value={unit.unit_key} />
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Nama unit</p>
              <input name="name" required minLength={2} maxLength={120} defaultValue={unit.name} className={inputKelas} />
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Jenis</p>
              <select name="unit_type" required defaultValue={unit.unit_type} className={inputKelas}>
                {JENIS_UNIT.map((jenis) => <option key={jenis.value} value={jenis.value}>{jenis.label}</option>)}
              </select>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Unit induk</p>
              <select name="parent_id" defaultValue={unit.parent_id ?? ""} className={inputKelas}>
                <option value="">— Tanpa induk —</option>
                {units.filter((kandidat) => kandidat.id !== unit.id).map((kandidat) => (
                  <option key={kandidat.id} value={kandidat.id}>{kandidat.name}</option>
                ))}
              </select>
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Urutan</p>
              <input name="sort_order" type="text" inputMode="numeric" defaultValue={String(unit.sort_order)} className={inputKelas} />
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Status</p>
              <select name="state" defaultValue={unit.is_active ? "active" : "inactive"} className={inputKelas}>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
          </div>
          <div>
            <p className="mb-1 text-[11.5px] text-ink3">Mandat</p>
            <textarea name="mandate" rows={2} maxLength={5000} defaultValue={unit.mandate ?? ""} className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink1 outline-none focus:border-line3" />
          </div>
          <label className="block text-[11.5px] text-ink2">
            Alasan (10–1000 karakter)
            <textarea name="reason" required minLength={10} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12.5px] text-ink1 outline-none focus:border-line3" />
          </label>
          <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary h-10 px-3 text-[12px]">
            {result.ok ? "Tersimpan" : "Simpan perubahan"}
          </button>
          <StatusPesan result={result} pending={pending} />
        </form>
      ) : null}
    </div>
  );
}
