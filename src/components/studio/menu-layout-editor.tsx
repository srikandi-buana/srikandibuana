"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { changeStudioMenuLayout } from "@/app/actions/studio-application-templates";

interface SectionRow {
  key: string;
  label: string;
  group: string;
}

const inputKelas = "h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3";

/**
 * Susunan menu per instance (Template & Duplikasi). Urutan tersimpan mengatur
 * navigasi bidang; seksi tidak dapat ditambah atau dihapus di sini — daftar
 * rute dan seksi tetap dari rilis kode (nonaktifkan lewat Pengatur Fitur Bidang).
 */
export function MenuLayoutEditor({ instances, sections, layouts }: {
  instances: { field_key: string; name: string }[];
  sections: Record<string, SectionRow[]>;
  layouts: Record<string, string[]>;
}) {
  const router = useRouter();
  const [fieldKey, setFieldKey] = useState(instances[0]?.field_key ?? "");
  const [order, setOrder] = useState<string[]>(() => layouts[instances[0]?.field_key ?? ""] ?? []);
  const [result, action, pending] = useActionState(changeStudioMenuLayout, { ok: false, message: "" });

  const pilihInstance = (value: string) => {
    setFieldKey(value);
    setOrder(layouts[value] ?? (sections[value] ?? []).map((section) => section.key));
  };
  const geser = (index: number, arah: -1 | 1) => {
    setOrder((current) => {
      const next = [...current];
      const target = index + arah;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const label = new Map((sections[fieldKey] ?? []).map((section) => [section.key, section]));
  return (
    <div>
      <div>
        <p className="mb-1 text-[11.5px] text-ink3">Instance</p>
        <select
          name="instance"
          className={inputKelas}
          value={fieldKey}
          onChange={(event) => pilihInstance(event.target.value)}
        >
          {instances.map((instance) => <option key={instance.field_key} value={instance.field_key}>{instance.name}</option>)}
        </select>
      </div>
      {instances.length ? (
        <form action={action} className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-4">
          <input type="hidden" name="field" value={fieldKey} />
          <p className="text-[10.5px] leading-relaxed text-muted">
            Atur urutan seksi navigasi bidang. Perubahan tersimpan dan diaudit; seksi yang tidak diubah tetap pada tempatnya.
          </p>
          <ol className="divide-y divide-line rounded-xl border border-line">
            {order.map((key, index) => {
              const section = label.get(key);
              return (
                <li key={key} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold text-ink">{section?.label ?? key}</span>
                    <span className="block text-[9.5px] text-muted">{section?.group ?? "—"}</span>
                  </span>
                  <input type="hidden" name="section" value={key} />
                  <span className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      aria-label={"Naikkan " + (section?.label ?? key)}
                      disabled={index === 0}
                      onClick={() => geser(index, -1)}
                      className="sb-btn h-11 w-11 px-0 text-[13px]"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={"Turunkan " + (section?.label ?? key)}
                      disabled={index === order.length - 1}
                      onClick={() => geser(index, 1)}
                      className="sb-btn h-11 w-11 px-0 text-[13px]"
                    >
                      ↓
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
          <div>
            <p className="mb-1 text-[11.5px] text-ink3">Alasan (10–1000 karakter)</p>
            <textarea name="reason" required minLength={10} maxLength={1000} rows={2} className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[12.5px] text-ink1 outline-none focus:border-line3" />
          </div>
          <button type="submit" disabled={pending || result.ok} className="sb-btn sb-btn-primary min-h-11">
            {pending ? "Menyimpan…" : result.ok ? "Tersimpan" : "Simpan susunan menu"}
          </button>
          <p role="status" className="text-[11.5px] text-ink3">{pending ? "Menyimpan…" : result.message}</p>
        </form>
      ) : (
        <p className="mt-3 text-[11.5px] text-muted">Belum ada instance terdaftar untuk disusun menunya.</p>
      )}
      <div className="mt-3">
        <button type="button" onClick={() => router.refresh()} className="sb-btn h-9 px-3 text-[11.5px]">
          Muat ulang susunan
        </button>
      </div>
    </div>
  );
}
