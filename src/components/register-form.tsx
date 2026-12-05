"use client";

import { useActionState } from "react";
import { submitRegistration, type RegisterState } from "@/app/actions/register-account";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";

const initial: RegisterState = { ok: false, message: "" };

export function RegisterForm() {
  const [state, action, pending] = useActionState(submitRegistration, initial);

  if (state.ok) {
    return (
      <div>
        <CheckCircle2 className="text-[var(--sb-success)]" size={28} />
        <h2 className="mt-3 font-display text-[20px] font-semibold text-ink">Pendaftaran berhasil{state.name ? `, ${state.name}` : ""}.</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink2">{state.message}</p>
        <Link href="/masuk" className="sb-btn sb-btn-primary mt-4 min-h-11">Masuk ke akun saya</Link>
      </div>
    );
  }

  return (
    <form action={action} className="relative space-y-4">
      <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input
          id="website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>
      {state.message && !state.ok ? (
        <p role="alert" className="rounded-sb-sm border border-[#ecc9c3] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--sb-danger)]">
          {state.message}
        </p>
      ) : null}
      <div>
        <label htmlFor="nama" className="mb-1 block text-[12px] font-semibold text-ink2">Nama lengkap <span className="text-[var(--sb-danger)]">*</span></label>
        <input id="nama" name="nama" required minLength={3} maxLength={160} className="sb-input" placeholder="Nama sesuai KTP" autoComplete="name" />
      </div>
      <div>
        <label htmlFor="email" className="mb-1 block text-[12px] font-semibold text-ink2">Email <span className="text-[var(--sb-danger)]">*</span></label>
        <input id="email" name="email" type="email" required maxLength={254} className="sb-input" placeholder="nama@email.com" autoComplete="email" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="mb-1 block text-[12px] font-semibold text-ink2">Kata sandi <span className="text-[var(--sb-danger)]">*</span></label>
          <input id="password" name="password" type="password" required minLength={12} maxLength={256} className="sb-input" placeholder="Minimal 12 karakter" autoComplete="new-password" />
        </div>
        <div>
          <label htmlFor="password_confirmation" className="mb-1 block text-[12px] font-semibold text-ink2">Ulangi kata sandi <span className="text-[var(--sb-danger)]">*</span></label>
          <input id="password_confirmation" name="password_confirmation" type="password" required minLength={12} maxLength={256} className="sb-input" placeholder="Ulangi kata sandi" autoComplete="new-password" />
        </div>
      </div>
      <label className="flex items-start gap-2.5 text-[12px] text-muted">
        <input type="checkbox" name="setuju" required className="mt-0.5 h-4 w-4 accent-[var(--sb-primary)]" />
        <span>Saya menyetujui data ini diproses untuk pembuatan akun. Saya telah membaca <Link href="/privasi" className="font-semibold text-primary-700 underline">Kebijakan Privasi</Link>.</span>
      </label>
      <button type="submit" className="sb-btn sb-btn-primary" disabled={pending} title={pending ? "Formulir sedang dikirim — tunggu sebentar." : undefined} aria-busy={pending}>
        {pending ? "Mendaftar…" : "Daftar"}
      </button>
      <p className="text-[11px] text-muted2">* Wajib diisi. Membuat akun gratis dan belum menjadikan Anda anggota organisasi.</p>
    </form>
  );
}
