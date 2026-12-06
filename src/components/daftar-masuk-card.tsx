"use client";

import { useState } from "react";
import { GabungForm } from "@/components/gabung-form";
import { LupaSandiForm } from "@/components/lupa-sandi-form";
import { LoginForm } from "@/components/login-form";
import type { LoginPageContent } from "@/lib/login-page-content";

type AuthMode = "masuk" | "daftar";

/**
 * Kartu autentikasi pada split page /masuk — sakelar mode Masuk | Daftar
 * di dalam kartu yang sudah ada. Masuk: LoginForm. Daftar: GabungForm
 * (akun + komunitas + S&K dalam satu formulir).
 */
export function DaftarMasukCard({
  content,
  initialMode = "masuk",
  allowDaftar = true,
}: {
  content: LoginPageContent;
  initialMode?: AuthMode;
  allowDaftar?: boolean;
}) {
  const [mode, setMode] = useState<AuthMode>(allowDaftar ? initialMode : "masuk");
  const [lupaSandi, setLupaSandi] = useState(false);

  return (
    <div className="mx-auto max-h-full w-full max-w-[480px] overflow-y-auto rounded-[18px] border border-white/15 bg-white/[0.98] p-4 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.65)] backdrop-blur sm:p-6 lg:justify-self-end">
      <div className="sb-label mb-1.5">
        {lupaSandi ? "Lupa Kata Sandi" : mode === "masuk" ? content.cardEyebrow : "Daftar"}
      </div>
      <h2 className="font-display text-[23px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[26px]">
        {lupaSandi ? "Atur ulang kata sandi" : mode === "masuk" ? content.cardTitle : "Pendaftaran Kontributor"}
      </h2>
      <p className="mt-1 text-[12.5px] text-muted">
        {lupaSandi
          ? "Masukkan email akun Anda — tautan pengaturan ulang kata sandi dikirim ke email tersebut."
          : mode === "masuk"
            ? content.cardDescription
            : "Satu formulir: data, kata sandi, dan persetujuan Syarat & Ketentuan."}
      </p>

      {allowDaftar && !lupaSandi ? (
        <div
          role="tablist"
          aria-label="Masuk atau daftar"
          className="mt-3 grid grid-cols-2 gap-1 rounded-full border border-line bg-paper p-1"
        >
          {(["masuk", "daftar"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-semibold capitalize transition ${
                mode === m
                  ? "bg-white text-ink shadow-[var(--sb-shadow-sm)]"
                  : "text-muted hover:text-ink"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      ) : null}

      {lupaSandi ? (
        <LupaSandiForm onKembali={() => setLupaSandi(false)} />
      ) : mode === "masuk" ? (
        <LoginForm content={content} />
      ) : (
        <GabungForm />
      )}

      {mode === "masuk" && !lupaSandi ? (
        <p className="mt-3 border-t border-line pt-2.5 text-[10.5px] leading-snug text-muted2">
          {content.securityNote}
        </p>
      ) : null}

      {!lupaSandi ? (
        <p className="mt-2 text-[11px] text-muted">
          {mode === "masuk" && allowDaftar ? (
            <>
              Belum punya akun?{" "}
              <button
                type="button"
                onClick={() => setMode("daftar")}
                className="font-semibold text-primary-700 underline"
              >
                Daftar
              </button>
              {" · "}
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setLupaSandi(true)}
            className="font-semibold text-primary-700 underline"
          >
            Lupa sandi?
          </button>
        </p>
      ) : null}
    </div>
  );
}
