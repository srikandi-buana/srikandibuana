"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { simpanSkemaFormulir } from "@/app/actions/field-forms";

export type SkemaItem = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "pilihan" | "centang";
  required: boolean;
  options: string[];
};

const JENIS_ISIAN: { value: SkemaItem["type"]; label: string }[] = [
  { value: "text", label: "Teks" },
  { value: "textarea", label: "Teks panjang" },
  { value: "number", label: "Angka" },
  { value: "date", label: "Tanggal" },
  { value: "pilihan", label: "Pilihan" },
  { value: "centang", label: "Centang" },
];

const MAKS_ISIAN = 30;

function barisKosong(): SkemaItem {
  return { key: "", label: "", type: "text", required: false, options: [] };
}

/**
 * Editor skema Pembuat Formulir — satu-satunya komponen klien seksi ini.
 * Baris isian dinamis (kunci kolom, label, jenis isian, wajib, daftar
 * pilihan) disimpan sebagai JSON tersembunyi untuk aksi server.
 */
export function FieldFormBuilder({
  fieldKey,
  formId,
  initialSchema,
  draftVersionNo,
}: {
  fieldKey: string;
  formId: string;
  initialSchema: SkemaItem[];
  draftVersionNo: number | null;
}) {
  const [rows, setRows] = useState<SkemaItem[]>(
    initialSchema.length ? initialSchema.map((item) => ({ ...item, options: [...item.options] })) : [barisKosong()],
  );

  const skemaJson = useMemo(() => JSON.stringify(rows), [rows]);

  function ubah(index: number, patch: Partial<SkemaItem>): void {
    setRows((daftar) => daftar.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function hapus(index: number): void {
    setRows((daftar) => (daftar.length <= 1 ? daftar : daftar.filter((_, i) => i !== index)));
  }

  return (
    <form action={simpanSkemaFormulir} className="mt-3 rounded-xl border border-line bg-paper p-3">
      <input type="hidden" name="field_key" value={fieldKey} />
      <input type="hidden" name="form_id" value={formId} />
      <input type="hidden" name="skema" value={skemaJson} />
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[13px] font-semibold text-ink1">
            {draftVersionNo ? `Editor skema · Versi ${draftVersionNo} (draf)` : "Editor skema"}
          </p>
          <p className="text-[12px] text-ink3">
            Kunci kolom: huruf kecil di awal, boleh angka dan garis bawah, maksimum 40 karakter.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRows((daftar) => (daftar.length >= MAKS_ISIAN ? daftar : [...daftar, barisKosong()]))}
          disabled={rows.length >= MAKS_ISIAN}
          className="sb-btn h-9 shrink-0 px-3 text-[12px] disabled:opacity-50"
        >
          <Plus size={13} /> Tambah isian
        </button>
      </div>
      <div className="mt-3 space-y-3">
        {rows.map((row, index) => (
          <div key={index} className="rounded-lg border border-line bg-paper2 p-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <input
                      name={`label-${index}`}
                      value={row.label}
                      onChange={(event) => ubah(index, { label: event.target.value })}
                      placeholder="Label isian (mis. Tanggal lahir)"
                      className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <input
                      name={`key-${index}`}
                      value={row.key}
                      onChange={(event) => ubah(index, { key: event.target.value.toLowerCase() })}
                      placeholder="kunci_kolom"
                      className="h-11 w-full rounded-lg border border-line bg-paper px-3 font-mono text-[12px] text-ink1 outline-none focus:border-line3"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={row.type}
                    onChange={(event) =>
                      ubah(index, {
                        type: event.target.value as SkemaItem["type"],
                        options: event.target.value === "pilihan" ? row.options : [],
                      })
                    }
                    className="h-11 rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
                  >
                    {JENIS_ISIAN.map((jenis) => (
                      <option key={jenis.value} value={jenis.value}>{jenis.label}</option>
                    ))}
                  </select>
                  <label className="flex h-11 items-center gap-2 rounded-lg border border-line bg-paper px-3 text-[12.5px] text-ink1">
                    <input
                      type="checkbox"
                      checked={row.required}
                      onChange={(event) => ubah(index, { required: event.target.checked })}
                    />
                    Wajib diisi
                  </label>
                  <button
                    type="button"
                    onClick={() => hapus(index)}
                    className="ml-auto flex h-11 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-[12px] text-red-600 hover:bg-red-50"
                  >
                    <Trash2 size={13} /> Hapus
                  </button>
                </div>
                {row.type === "pilihan" ? (
                  <div>
                    <p className="mb-1 text-[12px] text-ink3">Daftar pilihan (satu pilihan per baris)</p>
                    <textarea
                      value={row.options.join("\n")}
                      onChange={(event) =>
                        ubah(index, {
                          options: event.target.value.split("\n").map((o) => o.trim()).filter(Boolean),
                        })
                      }
                      rows={3}
                      className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink1 outline-none focus:border-line3"
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <button type="submit" className="sb-btn sb-btn-primary w-full sm:w-auto">
          Simpan skema
        </button>
      </div>
    </form>
  );
}
