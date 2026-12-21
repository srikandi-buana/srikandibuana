"use client";

import { useActionState, useRef, useState } from "react";
import { ajukanOrganisasiBaru, type OnboardingOrganisasiState } from "@/app/actions/onboarding-organisasi";
import { slugifyOrganisasi } from "@/lib/onboarding-organisasi";

const AWAL: OnboardingOrganisasiState = { ok: false, message: "" };

export function FormulirOnboardingOrganisasi() {
  const [state, formAction] = useActionState(ajukanOrganisasiBaru, AWAL);
  const [slugManual, setSlugManual] = useState(false);
  const [slugValue, setSlugValue] = useState("");
  const legalRef = useRef<HTMLInputElement>(null);

  if (state.ok) {
    return (
      <div className="rounded-sb-sm border border-success bg-white p-5" role="status">
        <p className="text-[13px] font-semibold text-success">Pengajuan tercatat.</p>
        <p className="mt-2 text-[13px] leading-6 text-ink2">{state.message}</p>
        {state.referenceNo ? (
          <p className="mt-3 text-[13px] text-ink">
            Nomor pengajuan Anda:{" "}
            <code className="rounded-sb-sm bg-surface px-1.5 py-0.5 text-[13px] font-semibold">{state.referenceNo}</code>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4 rounded-sb-sm border border-line bg-white p-5">
      <div>
        <h2 className="text-[14px] font-semibold text-ink">Data organisasi</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[12px] text-muted sm:col-span-2">
            Nama legal organisasi
            <input
              name="legal_name"
              required
              maxLength={200}
              ref={legalRef}
              onChange={() => {
                if (!slugManual && legalRef.current) {
                  setSlugValue(slugifyOrganisasi(legalRef.current.value));
                }
              }}
              className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink"
            />
          </label>
          <label className="text-[12px] text-muted">
            Nama singkat
            <input name="short_name" required maxLength={80} className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink" />
          </label>
          <label className="text-[12px] text-muted">
            Tautan organisasi (slug)
            <input
              name="slug"
              required
              maxLength={60}
              value={slugValue}
              onChange={(e) => {
                setSlugManual(true);
                setSlugValue(e.target.value.toLowerCase());
              }}
              placeholder="contoh: kwt-maju-bersama"
              className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink"
            />
          </label>
          <label className="text-[12px] text-muted sm:col-span-2">
            Alamat (opsional)
            <input name="address" maxLength={300} className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink" />
          </label>
        </div>
      </div>

      <div className="border-t border-line pt-4">
        <h2 className="text-[14px] font-semibold text-ink">Administrator organisasi</h2>
        <p className="mt-1 text-[12px] leading-5 text-muted">
          Akun ini menjadi Administrator Organisasi pertama dan dapat langsung masuk setelah pengajuan disetujui.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[12px] text-muted">
            Nama lengkap
            <input name="admin_nama" required maxLength={160} className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink" />
          </label>
          <label className="text-[12px] text-muted">
            Email
            <input name="admin_email" type="email" required maxLength={254} className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink" />
          </label>
          <label className="text-[12px] text-muted">
            Telepon (opsional)
            <input name="admin_telepon" maxLength={32} className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink" />
          </label>
          <div />
          <label className="text-[12px] text-muted">
            Kata sandi (min. 12 karakter)
            <input name="kata_sandi" type="password" required minLength={12} maxLength={256} className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink" />
          </label>
          <label className="text-[12px] text-muted">
            Ulangi kata sandi
            <input name="kata_sandi_ulang" type="password" required minLength={12} maxLength={256} className="mt-0.5 w-full rounded-sb-sm border border-line px-2.5 py-2 text-[13px] text-ink" />
          </label>
        </div>
      </div>

      <label className="flex items-start gap-2 text-[12px] leading-5 text-ink2">
        <input type="checkbox" name="setuju" required className="mt-0.5" />
        <span>
          Saya menyetujui pemrosesan data untuk keperluan pembuatan akun dan organisasi di platform ini.
          Kata sandi disimpan ter-hash hanya sampai keputusan diambil, dan dihapus bila pengajuan ditolak.
        </span>
      </label>

      {/* Honeypot — biarkan kosong. */}
      <div className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {state.errors?.length ? (
        <ul className="rounded-sb-sm border border-danger bg-white p-3 text-[12px] text-danger">
          {state.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {!state.ok && state.message && !state.errors?.length ? (
        <p className="rounded-sb-sm border border-danger bg-white p-3 text-[12px] text-danger">{state.message}</p>
      ) : null}

      <button type="submit" className="rounded-sb-sm bg-primary px-4 py-2 text-[13px] font-semibold text-white">
        Kirim pengajuan organisasi
      </button>
    </form>
  );
}
