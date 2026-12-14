"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { changeStudioModuleToggle } from "@/app/actions/studio-modules";

/**
 * Sakelar submodul bidang — satu baris per modul. Perubahan dikirim dengan
 * alasan, tersimpan pada v9.field_module_toggles, dan diaudit.
 */
export function ModuleToggleForm({
  field,
  section,
  label,
  enabled,
}: {
  field: string;
  section: string;
  label: string;
  enabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(changeStudioModuleToggle, { ok: false, message: "" });
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
      <div className="min-w-0">
        <p className="text-[12.5px] font-semibold text-ink1">{label}</p>
        <p className="text-[11px] text-ink3">{enabled ? "Aktif" : "Nonaktif"}</p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="sb-btn h-9 px-3 text-[11.5px]"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {enabled ? "Nonaktifkan" : "Aktifkan"}
        </button>
      </div>
      {open ? (
        <form action={action} className="w-full space-y-2 rounded-lg border border-line bg-paper2 p-3">
          <input type="hidden" name="field_key" value={field} />
          <input type="hidden" name="section_key" value={section} />
          <input type="hidden" name="state" value={enabled ? "disabled" : "enabled"} />
          <p className="text-[11.5px] leading-relaxed text-ink3">
            Perubahan hanya memengaruhi tampilan navigasi dan ketersediaan rute submodul —
            data modul tidak dihapus. Perubahan tercatat pada audit.
          </p>
          <label className="block text-[11.5px] text-ink2">
            Alasan perubahan
            <textarea
              required
              name="reason"
              minLength={10}
              maxLength={1000}
              rows={2}
              className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12.5px] text-ink1 outline-none focus:border-line3"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary h-9 px-3 text-[11.5px]">
              {pending ? "Menyimpan…" : result.ok ? "Tersimpan" : "Simpan perubahan"}
            </button>
            <button type="button" onClick={() => router.refresh()} className="sb-btn h-9 px-3 text-[11.5px]">
              Muat ulang
            </button>
          </div>
          <p role="status" className="text-[11.5px] text-ink3">{result.message}</p>
        </form>
      ) : null}
    </div>
  );
}
