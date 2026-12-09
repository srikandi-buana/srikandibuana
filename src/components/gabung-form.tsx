"use client";

import { useEffect, useState, useActionState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, X } from "lucide-react";
import { Modal } from "@/components/act";
import { submitGabungGabungan, type GabungState } from "@/app/actions/gabung-registration";

const labelCls = "mb-1 block text-[12px] font-semibold text-ink2";
const inputCls = "sb-input";

/** Formulir gabungan: data + kata sandi + S&K → akun + komunitas dalam satu alur.
 *
 *  Hasil pendaftaran tampil sebagai jendela informasi (modal) — bukan di atas
 *  input formulir (keputusan pengguna 2026-12-09). Dialog memakai Modal
 *  (act.tsx) — satu sumber perilaku dialog. */
export function GabungForm() {
  const initial: GabungState = { ok: false, message: "" };
  const [state, action, pending] = useActionState(submitGabungGabungan, initial);
  const [infoBuka, setInfoBuka] = useState(false);

  useEffect(() => {
    if (state.ok) setInfoBuka(true);
  }, [state.ok]);

  if (state.ok) {
    return (
      <>
        <div className="rounded-sb-sm border border-primary-200 bg-primary-50 p-3.5">
          <p className="flex items-start gap-2 text-[13px] font-semibold text-primary-900">
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
            <span>Pendaftaran berhasil{state.name ? `, ${state.name}` : ""}.</span>
          </p>
          <p className="mt-1.5 pl-6 text-[12px] leading-relaxed text-primary-800">
            Detail pendaftaran ditampilkan pada jendela informasi.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 pl-6">
            <button type="button" onClick={() => setInfoBuka(true)} className="sb-btn sb-btn-outline !h-9 text-[12px]">
              Lihat detail
            </button>
            <Link href={state.akunAktif ? "/app/profil" : "/masuk"} className="sb-btn sb-btn-primary !h-9 text-[12px]">
              {state.akunAktif ? "Buka Akun & profil" : "Masuk"} <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        <Modal
          open={infoBuka}
          onClose={() => setInfoBuka(false)}
          title={`Pendaftaran berhasil${state.name ? `, ${state.name}` : ""}`}
          description="Simpan nomor pendaftaran Anda."
          width={560}
        >
          <div>
            <p className="text-[13px] leading-relaxed text-ink2">{state.message}</p>
            {state.ref ? (
              <div className="mt-3 rounded-sb-sm border border-line bg-paper px-3 py-2 text-[12px] text-muted">
                Nomor pendaftaran: <span className="font-mono font-semibold text-ink2">{state.ref}</span>
              </div>
            ) : null}
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              Langkah lanjutan (Keanggotaan Resmi / Mitra) dapat diajukan kapan saja melalui{" "}
              <Link href="/app/profil" className="font-semibold text-primary-700 underline underline-offset-2">
                Akun &amp; profil
              </Link>
              .
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setInfoBuka(false)} className="sb-btn sb-btn-outline !h-9 text-[12px]">
                <X size={14} aria-hidden /> Tutup
              </button>
              <Link href={state.akunAktif ? "/app/profil" : "/masuk"} className="sb-btn sb-btn-primary !h-9 text-[12px]">
                {state.akunAktif ? "Buka Akun & profil" : "Masuk"} <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </Modal>
      </>
    );
  }

  return (
    <form action={action} aria-busy={pending}>
      {!state.ok && state.message ? (
        <p role="alert" className="mb-3 rounded-sb-sm border border-[var(--sb-danger-border)] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--sb-danger)]">{state.message}</p>
      ) : null}

      <div className="grid gap-3">
        <div>
          <label htmlFor="gabung-nama" className={labelCls}>Nama lengkap</label>
          <input id="gabung-nama" name="nama" className={inputCls} autoComplete="name" minLength={3} maxLength={160} required />
        </div>
        <div>
          <label htmlFor="gabung-email" className={labelCls}>Email</label>
          <input id="gabung-email" name="email" type="email" className={inputCls} autoComplete="email" maxLength={254} required />
        </div>
        <div>
          <label htmlFor="gabung-password" className={labelCls}>Kata sandi</label>
          <input
            id="gabung-password"
            name="password"
            type="password"
            className={inputCls}
            autoComplete="new-password"
            minLength={12}
            maxLength={256}
            required
            aria-describedby="gabung-password-hint"
          />
          <p id="gabung-password-hint" className="mt-1 text-[11px] text-muted">Minimal 12 karakter — jaga kerahasiaannya.</p>
        </div>
        <div>
          <label htmlFor="gabung-password2" className={labelCls}>Ulangi kata sandi</label>
          <input id="gabung-password2" name="password_confirmation" type="password" className={inputCls} autoComplete="new-password" minLength={12} maxLength={256} required />
        </div>
        <label className="flex items-start gap-2.5 rounded-sb-sm border border-line bg-paper px-3 py-2.5">
          <input type="checkbox" name="setuju_syarat" required className="mt-1 h-4 w-4 shrink-0 accent-[var(--sb-primary)]" />
          <span className="text-[12px] leading-relaxed text-ink2">
            Saya telah membaca dan menyetujui <Link href="/syarat" target="_blank" className="font-semibold text-primary-700 underline underline-offset-2">Syarat &amp; Ketentuan</Link> serta Kebijakan Privasi.
          </span>
        </label>
        {/* honeypot — bot only */}
        <label className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
          Website (biarkan kosong)
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary mt-4 min-h-11 w-full">
        {pending ? "Memproses…" : "Daftar"} <ArrowRight size={15} />
      </button>
    </form>
  );
}
