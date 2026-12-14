"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  saveStudioApplicationTemplate,
  applyStudioApplicationTemplate,
} from "@/app/actions/studio-application-templates";

export interface TemplateRow {
  template_key: string;
  name: string;
  description: string;
  source_field_key: string;
  updated_at: string;
}

const inputKelas = "h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3";

function StatusPesan({ result, pending }: { result: { ok: boolean; message: string }; pending: boolean }) {
  return <p role="status" className="text-[11.5px] text-ink3">{pending ? "Menyimpan…" : result.message}</p>;
}

/**
 * Template & Duplikasi — template aplikasi tersimpan (salinan konfigurasi
 * instance: nama, mandat, susunan menu, status modul turunan), penggandaan
 * template, dan penerapan ke instance. Semua perubahan memakai alasan dan
 * diaudit; daftar rute aplikasi inti tetap dari rilis kode.
 */
export function ApplicationTemplatePanel({ templates, instances }: {
  templates: TemplateRow[];
  instances: { field_key: string; name: string }[];
}) {
  const router = useRouter();
  return (
    <div className="space-y-4">
      <div className="divide-y divide-line">
        {templates.length ? templates.map((template) => (
          <div key={template.template_key} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-semibold text-ink">{template.name}</span>
              <span className="rounded-full border border-line bg-[var(--sb-surface-2)] px-2 py-0.5 font-mono text-[9.5px] text-ink2">{template.template_key}</span>
              <span className="text-[9.5px] text-muted">Sumber: {template.source_field_key || "—"}</span>
            </div>
            {template.description ? <p className="mt-1 text-[11px] leading-relaxed text-muted2">{template.description}</p> : null}
            <p className="mt-1 text-[9.5px] text-muted">Diperbarui {new Date(template.updated_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</p>
          </div>
        )) : (
          <p className="p-4 text-[11.5px] text-muted">Belum ada template tersimpan. Simpan konfigurasi sebuah instance menjadi template untuk menggandakannya.</p>
        )}
      </div>
      <SimpanTemplateForm instances={instances} />
      <DuplikasiTemplateForm templates={templates} />
      <TerapkanTemplateForm templates={templates} instances={instances} />
      <div>
        <button type="button" onClick={() => router.refresh()} className="sb-btn h-9 px-3 text-[11.5px]">
          Muat ulang daftar template
        </button>
      </div>
    </div>
  );
}

function SimpanTemplateForm({ instances }: { instances: { field_key: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(saveStudioApplicationTemplate, { ok: false, message: "" });
  return (
    <div>
      <button type="button" className="sb-btn sb-btn-primary h-10 px-3 text-[12px]" aria-expanded={open} onClick={() => setOpen(!open)}>
        Simpan template dari instance
      </button>
      {open ? (
        <form action={action} className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-4">
          <input type="hidden" name="mode" value="instance" />
          <div>
            <p className="mb-1 text-[11.5px] text-ink3">Instance sumber</p>
            <select name="source_field" required className={inputKelas}>
              {instances.map((instance) => <option key={instance.field_key} value={instance.field_key}>{instance.name}</option>)}
            </select>
          </div>
          <TemplateIsian />
          <AlasanIsian />
          <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary min-h-11">
            {pending ? "Menyimpan…" : result.ok ? "Tersimpan" : "Simpan template"}
          </button>
          <StatusPesan result={result} pending={pending} />
        </form>
      ) : null}
    </div>
  );
}

function DuplikasiTemplateForm({ templates }: { templates: TemplateRow[] }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(saveStudioApplicationTemplate, { ok: false, message: "" });
  return (
    <div>
      <button type="button" className="sb-btn sb-btn-outline h-10 px-3 text-[12px]" aria-expanded={open} onClick={() => setOpen(!open)} disabled={!templates.length}>
        Duplikasi template
      </button>
      {open ? (
        <form action={action} className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-4">
          <input type="hidden" name="mode" value="duplicate" />
          <div>
            <p className="mb-1 text-[11.5px] text-ink3">Template sumber</p>
            <select name="source_template" required className={inputKelas}>
              {templates.map((template) => <option key={template.template_key} value={template.template_key}>{template.name} ({template.template_key})</option>)}
            </select>
          </div>
          <TemplateIsian />
          <AlasanIsian />
          <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary min-h-11">
            {pending ? "Menyimpan…" : result.ok ? "Tersimpan" : "Duplikasi template"}
          </button>
          <StatusPesan result={result} pending={pending} />
        </form>
      ) : null}
    </div>
  );
}

function TerapkanTemplateForm({ templates, instances }: {
  templates: TemplateRow[];
  instances: { field_key: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(applyStudioApplicationTemplate, { ok: false, message: "" });
  return (
    <div>
      <button type="button" className="sb-btn sb-btn-outline h-10 px-3 text-[12px]" aria-expanded={open} onClick={() => setOpen(!open)} disabled={!templates.length || !instances.length}>
        Terapkan template ke instance
      </button>
      {open ? (
        <form action={action} className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Template</p>
              <select name="template_key" required className={inputKelas}>
                {templates.map((template) => <option key={template.template_key} value={template.template_key}>{template.name} ({template.template_key})</option>)}
              </select>
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Instance tujuan</p>
              <select name="field" required className={inputKelas}>
                {instances.map((instance) => <option key={instance.field_key} value={instance.field_key}>{instance.name}</option>)}
              </select>
            </div>
          </div>
          <p className="text-[10.5px] leading-relaxed text-muted">
            Penerapan menyusun menu dan status modul turunan template. Nama dan mandat instance diubah lewat Pengaturan Bidang.
          </p>
          <AlasanIsian />
          <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary min-h-11">
            {pending ? "Menyimpan…" : result.ok ? "Tersimpan" : "Terapkan template"}
          </button>
          <StatusPesan result={result} pending={pending} />
        </form>
      ) : null}
    </div>
  );
}

function TemplateIsian() {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-[11.5px] text-ink3">Kunci template (huruf kecil, tetap setelah dibuat)</p>
          <input name="template_key" required placeholder="mis. template-standar" className={inputKelas + " font-mono text-[12px]"} />
        </div>
        <div>
          <p className="mb-1 text-[11.5px] text-ink3">Nama template</p>
          <input name="name" required minLength={3} maxLength={120} className={inputKelas} />
        </div>
      </div>
      <div>
        <p className="mb-1 text-[11.5px] text-ink3">Deskripsi (opsional)</p>
        <input name="description" maxLength={500} className={inputKelas} />
      </div>
    </>
  );
}

function AlasanIsian() {
  return (
    <div>
      <p className="mb-1 text-[11.5px] text-ink3">Alasan (10–1000 karakter)</p>
      <textarea name="reason" required minLength={10} maxLength={1000} rows={2} className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12.5px] text-ink1 outline-none focus:border-line3" />
    </div>
  );
}
