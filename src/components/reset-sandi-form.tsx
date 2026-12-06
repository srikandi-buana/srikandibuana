"use client";

import { useActionState } from "react";
import Link from "next/link";
import { submitResetSandi, type ResetSandiState } from "@/app/actions/lupa-sandi";

const labelCls = "mb-1 block text-[12px] font-semibold text-ink2";

/**
 * Formulir kata sandi baru pada halaman /reset-sandi/[token] — dipasangkan
 * dengan tautan sekali pakai dari email "Lupa sandi".
 */
export function ResetSandiForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(submitResetSandi, {
    ok: false,
    message: "",
  } as ResetSandiState);

  return (
    <form action={action} aria-busy={pending} className="mt-5 rounded-xl border border-line bg-paper p-4">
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
      <input type="hidden" name="token" value={token} />
      {state.ok ? (
        <p className="mt-1 text-sm leading-relaxed">
          <Link href="/masuk" className="font-semibold text-primary-700 underline">
            Masuk ke akun Anda
          </Link>
        </p>
      ) : (
        <div className="grid gap-3">
          <div>
            <label htmlFor="reset-password" className={labelCls}>Kata sandi baru</label>
            <input
              id="reset-password"
              name="password"
              type="password"
              className="sb-input"
              autoComplete="new-password"
              minLength={12}
              maxLength={256}
              required
            />
            <p className="mt-1 text-[11px] leading-snug text-muted2">Minimal 12 karakter — jaga kerahasiaannya.</p>
          </div>
          <div>
            <label htmlFor="reset-password-confirmation" className={labelCls}>Ulangi kata sandi</label>
            <input
              id="reset-password-confirmation"
              name="password_confirmation"
              type="password"
              className="sb-input"
              autoComplete="new-password"
              minLength={12}
              maxLength={256}
              required
            />
          </div>
          <button type="submit" disabled={pending} className="sb-btn sb-btn-primary mt-1 min-h-11 w-full">
            {pending ? "Menyimpan…" : "Simpan kata sandi baru"}
          </button>
        </div>
      )}
    </form>
  );
}
