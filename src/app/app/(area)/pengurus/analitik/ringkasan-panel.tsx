"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Sparkles, TriangleAlert } from "lucide-react";
import { buatRingkasanAnalitik, type RingkasanState } from "@/app/actions/analitik";

const AWAL: RingkasanState = { ok: false, message: "", ringkasan: "", status: "" };

function TombolRingkas() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--sb-primary-600)] px-3.5 text-[12.5px] font-semibold text-white transition hover:brightness-105 disabled:opacity-60"
    >
      <Sparkles size={15} aria-hidden />
      {pending ? "Menyusun…" : "Tulis ringkasan AI"}
    </button>
  );
}

/** Panel ringkasan AI — hasil dan kegagalan ditampilkan apa adanya. */
export function RingkasanPanel() {
  const [state, formAction] = useActionState(buatRingkasanAnalitik, AWAL);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.ringkasan) ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [state]);

  return (
    <div className="flex flex-col gap-3">
      <form action={formAction} className="flex items-center gap-3">
        <TombolRingkas />
        <p className="text-[11.5px] leading-snug text-muted">
          Ringkasan disusun AI dari angka di halaman ini. Kegagalan dilaporkan jujur, tidak dikarang.
        </p>
      </form>
      {state.message ? (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12px] leading-relaxed ${
            state.ok ? "border-line bg-white text-muted" : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          {!state.ok ? <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /> : null}
          {state.message}
        </p>
      ) : null}
      {state.ringkasan ? (
        <div ref={ref} className="rounded-2xl border border-line bg-white px-4 py-3.5 text-[13px] leading-relaxed whitespace-pre-wrap text-ink">
          {state.ringkasan}
        </div>
      ) : null}
    </div>
  );
}
