"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { createStudioApplicationInstance } from "@/app/actions/studio-application-templates";

interface CodeFieldRow {
  slug: string;
  name: string;
  registered: boolean;
}

interface TemplateRingkas {
  template_key: string;
  name: string;
  app_name: string;
  short_name: string;
  mandate: string;
}

const inputKelas = "h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3";

/**
 * Pembuatan instance aplikasi bidang dari daftar rute rilis kode. Rute tidak
 * dapat ditemukan admin — hanya rute yang sudah tersedia pada rilis kode yang
 * dapat dijadikan instance, dengan susunan menu dan status modul turunan dari
 * template bila dipilih.
 */
export function InstanceCreateForm({ codeFields, units, templates }: {
  codeFields: CodeFieldRow[];
  units: { id: string; name: string }[];
  templates: TemplateRingkas[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(createStudioApplicationInstance, { ok: false, message: "" });
  const [nama, setNama] = useState("");
  const [namaSingkat, setNamaSingkat] = useState("");
  const [mandat, setMandat] = useState("");
  const belum = codeFields.filter((field) => !field.registered);

  const pratinjauTemplate = (key: string) => {
    const template = templates.find((item) => item.template_key === key);
    if (template) {
      setNama(template.app_name);
      setNamaSingkat(template.short_name);
      setMandat(template.mandate);
    }
  };

  return (
    <div>
      {belum.length ? (
        <>
          <button type="button" className="sb-btn sb-btn-primary h-10 px-3 text-[12px]" aria-expanded={open} onClick={() => setOpen(!open)}>
            Buat instance aplikasi
          </button>
          {open ? (
            <form action={action} className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-[11.5px] text-ink3">Rute aplikasi (dari rilis kode)</p>
                  <select name="field" required className={inputKelas}>
                    {belum.map((field) => <option key={field.slug} value={field.slug}>{field.name}</option>)}
                  </select>
                </div>
                <div>
                  <p className="mb-1 text-[11.5px] text-ink3">Unit organisasi penerima</p>
                  <select name="unit_id" required className={inputKelas}>
                    {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
                  </select>
                </div>
              </div>
              {templates.length ? (
                <div>
                  <p className="mb-1 text-[11.5px] text-ink3">Template pilihan (untuk susunan menu dan status modul turunan)</p>
                  <select name="template_key" className={inputKelas} defaultValue="" onChange={(event) => pratinjauTemplate(event.target.value)}>
                    <option value="">Tanpa template — urutan kode, semua modul aktif</option>
                    {templates.map((template) => <option key={template.template_key} value={template.template_key}>{template.name} ({template.template_key})</option>)}
                  </select>
                </div>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-[11.5px] text-ink3">Nama instance</p>
                  <input name="name" required minLength={3} maxLength={200} value={nama} onChange={(event) => setNama(event.target.value)} className={inputKelas} />
                </div>
                <div>
                  <p className="mb-1 text-[11.5px] text-ink3">Nama singkat</p>
                  <input name="short_name" required minLength={2} maxLength={80} value={namaSingkat} onChange={(event) => setNamaSingkat(event.target.value)} className={inputKelas} />
                </div>
              </div>
              <div>
                <p className="mb-1 text-[11.5px] text-ink3">Mandat instance</p>
                <textarea name="mandate" required minLength={3} maxLength={5000} rows={3} value={mandat} onChange={(event) => setMandat(event.target.value)} className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12.5px] text-ink1 outline-none focus:border-line3" />
              </div>
              <div>
                <p className="mb-1 text-[11.5px] text-ink3">Urutan tampil (0–9999)</p>
                <input name="display_order" type="number" required min={0} max={9999} defaultValue={50} className={inputKelas} />
              </div>
              <div>
                <p className="mb-1 text-[11.5px] text-ink3">Alasan (10–1000 karakter)</p>
                <textarea name="reason" required minLength={10} maxLength={1000} rows={2} className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12.5px] text-ink1 outline-none focus:border-line3" />
              </div>
              <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary min-h-11">
                {pending ? "Menyimpan…" : result.ok ? "Tersimpan" : "Buat instance"}
              </button>
              <p role="status" className="text-[11.5px] text-ink3">{pending ? "Menyimpan…" : result.message}</p>
            </form>
          ) : null}
        </>
      ) : (
        <p className="text-[11px] leading-relaxed text-muted">
          Semua rute aplikasi inti dari rilis kode sudah memiliki instance pada organisasi ini. Rute baru tersedia lewat rilis kode, bukan dari Studio.
        </p>
      )}
      <div className="mt-3">
        <p className="mb-1 text-[11.5px] text-ink3">Status instance rute rilis kode</p>
        <div className="flex flex-wrap gap-1.5">
          {codeFields.map((field) => (
            <span key={field.slug} className={"rounded-full border px-2.5 py-1 text-[10.5px] font-semibold " + (field.registered ? "border-line bg-[var(--sb-surface-2)] text-ink2" : "border-dashed border-line3 text-muted")}>
              {field.name} · {field.registered ? "Terdaftar" : "Belum terdaftar"}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3">
        <button type="button" onClick={() => router.refresh()} className="sb-btn h-9 px-3 text-[11.5px]">
          Muat ulang daftar
        </button>
      </div>
    </div>
  );
}
