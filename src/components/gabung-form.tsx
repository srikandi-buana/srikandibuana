"use client";

import { useActionState } from "react";
import { CheckCircle2, Handshake, GraduationCap } from "lucide-react";
import Link from "next/link";
import { submitGabungGabungan, type GabungState } from "@/app/actions/gabung-registration";

const initial: GabungState = { ok: false, message: "" };

/**
 * Formulir pendaftaran gabungan (/gabung) — SATU alur: data + kata sandi +
 * persetujuan S&K, lalu verifikasi email otomatis → masuk komunitas →
 * langkah lanjutan (opsional) Keanggotaan Resmi / Mitra.
 */
export function GabungForm() {
  const [state, action, pending] = useActionState(submitGabungGabungan, initial);

  if (state.ok) {
    return (
      <div>
        <CheckCircle2 className="text-[var(--sb-success)]" size={28} />
        <h2 className="mt-3 font-display text-[20px] font-semibold text-ink">
          Pendaftaran berhasil{state.name ? `, ${state.name}` : ""}.
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink2">{state.message}</p>
        {state.ref ? (
          <div className="mt-3 rounded-sb-sm border border-line bg-paper px-3 py-2 text-[12px] text-muted">
            Nomor pencatatan komunitas: <span className="font-mono font-semibold text-ink2">{state.ref}</span>
          </div>
        ) : null}
        <Link href="/masuk" className="sb-btn sb-btn-primary mt-4 min-h-11">
          Masuk ke akun saya
        </Link>
        <div className="mt-4 rounded-sb-sm border border-line bg-paper p-3.5">
          <p className="text-[12px] font-semibold text-ink2">Langkah berikutnya (opsional — setelah email terverifikasi)</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Setelah verifikasi, Anda otomatis masuk komunitas dan dapat memilih salah satu:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Link href="/pendaftaran?langkah=keanggotaan" className="sb-btn sb-btn-outline min-h-10 text-[12px]">
              <GraduationCap size={15} /> Ajukan Keanggotaan Resmi
            </Link>
            <Link href="/pendaftaran?langkah=mitra" className="sb-btn sb-btn-outline min-h-10 text-[12px]">
              <Handshake size={15} /> Daftar Mitra &amp; Pemangku Kepentingan
            </Link>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Tidak harus sekarang — pintu ini selalu tersedia setelah Anda masuk komunitas.
          </p>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Simpan nomor pencatatan untuk komunikasi dengan petugas. Pencatatan komunitas
          bukan keanggotaan resmi — keanggotaan resmi hanya lahir dari proses verifikasi
          dan pengesahan.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="relative space-y-4">
      <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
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
        <p className="mt-1 text-[11px] text-muted2">Tautan verifikasi (otomatis masuk komunitas) dikirim ke email ini — berlaku 48 jam, sekali pakai.</p>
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
      <label htmlFor="setuju_syarat" className="flex items-start gap-2.5 text-[12px] text-muted">
        <input id="setuju_syarat" type="checkbox" name="setuju_syarat" required className="mt-0.5 h-4 w-4 accent-[var(--sb-primary)]" />
        <span>
          Saya menyetujui{" "}
          <Link href="/syarat" className="font-semibold text-primary-700 underline">Syarat &amp; Ketentuan</Link>
          {" "}dan{" "}
          <Link href="/privasi" className="font-semibold text-primary-700 underline">Kebijakan Privasi</Link>
          {" "}Srikandi Buana, serta data ini diproses untuk pembuatan akun dan pendaftaran komunitas.
        </span>
      </label>
      <button type="submit" className="sb-btn sb-btn-primary" disabled={pending} title={pending ? "Formulir sedang dikirim — tunggu sebentar." : undefined} aria-busy={pending}>
        {pending ? "Mendaftar…" : "Daftar — buat akun & masuk komunitas"}
      </button>
      <p className="text-[11px] text-muted2">
        * Wajib diisi. Membuat akun gratis dan langsung aktif; setelah verifikasi email Anda
        otomatis masuk komunitas — bukan anggota organisasi.
      </p>
    </form>
  );
}
