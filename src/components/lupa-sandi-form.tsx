"use client";

import { useActionState } from "react";
import { submitLupaSandi, type LupaSandiState } from "@/app/actions/lupa-sandi";

const labelCls = "mb-1 block text-[12px] font-semibold text-ink2";

/**
 * Panel "Lupa sandi" di dalam kartu /masuk — tanpa halaman baru. Kirim email
 * akun; tautan reset (2 jam, sekali pakai) dikirim ke email tersebut.
 */
export function LupaSandiForm({ onKembali }: { onKembali: () => void }) {
  const [state, action, pending] = useActionState(submitLupaSandi, {
    ok: false,
    message: "",
  } as LupaSandiState);

  return (
    <form action={action} aria-busy={pending}>
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "mb-3 rounded-sb-sm border border-primary-200 bg-primary-50 px-3 py-2 text-[12.5px] leading-relaxed text-primary-800"
              : "mb-3 rounded-sb-sm border border-[var(--sb-danger-border)] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--sb-danger)]"
          }
        >
          {state.message}
        </p>
      ) : null}
      <div className="grid gap-3">
        <div>
          <label htmlFor="lupa-email" className={labelCls}>Email</label>
          <input
            id="lupa-email"
            name="email"
            type="email"
            className="sb-input"
            autoComplete="email"
            maxLength={254}
            required
          />
          <p className="mt-1 text-[11px] leading-snug text-muted2">
            Masukkan email akun Anda. Tautan pengaturan ulang kata sandi dikirim ke email tersebut.
          </p>
        </div>
      </div>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary mt-4 min-h-11 w-full">
        {pending ? "Mengirim…" : "Kirim tautan reset"}
      </button>
      <button
        type="button"
        onClick={onKembali}
        className="mt-2 w-full text-[12px] font-semibold text-primary-700 underline"
      >
        Kembali masuk
      </button>
    </form>
  );
}
