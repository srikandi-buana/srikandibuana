"use client";

import { useActionState } from "react";
import {
  resendPartnershipInquiryVerification,
  type PartnershipVerificationResendState,
} from "@/app/actions/partnership-inquiries";

const initialState: PartnershipVerificationResendState = {
  ok: false,
  message: "",
};

export function PartnershipVerificationResendForm() {
  const [state, action, pending] = useActionState(
    resendPartnershipInquiryVerification,
    initialState,
  );

  return (
    <form action={action} className="mt-5 space-y-3 rounded-[13px] border border-line bg-[#f8faf7] p-4">
      <div>
        <h2 className="text-[12px] font-bold text-ink">Kirim tautan baru</h2>
        <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
          Gunakan nomor referensi dan alamat email yang sama dengan pengajuan awal.
          Sistem hanya mengirim ke email yang tersimpan pada pengajuan tersebut.
        </p>
      </div>

      {state.message ? (
        <p
          role="status"
          className={state.ok
            ? "rounded-lg bg-[#edf6ed] px-3 py-2 text-[10.5px] text-[#24583a]"
            : "rounded-lg bg-[#faf4eb] px-3 py-2 text-[10.5px] text-[#805b2c]"}
        >
          {state.message}
        </p>
      ) : null}

      <div>
        <label htmlFor="resend-reference" className="mb-1 block text-[10.5px] font-semibold text-ink2">
          Nomor referensi
        </label>
        <input
          id="resend-reference"
          name="reference_no"
          required
          pattern="KMI-[0-9]{4}-[0-9]{6}"
          maxLength={15}
          className="sb-input min-h-10 font-mono text-[12px]"
          placeholder="KMI-2026-000001"
        />
      </div>

      <div>
        <label htmlFor="resend-email" className="mb-1 block text-[10.5px] font-semibold text-ink2">
          Email kontak pada pengajuan
        </label>
        <input
          id="resend-email"
          name="email"
          type="email"
          required
          maxLength={254}
          className="sb-input min-h-10 text-[12px]"
          placeholder="nama@lembaga.org"
        />
      </div>

      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary min-h-10 text-[11px] disabled:opacity-60">
        {pending ? "Memeriksa pengajuan…" : "Kirim ulang tautan verifikasi"}
      </button>
      <p className="text-[10px] leading-relaxed text-muted2">
        Untuk mencegah pengiriman berulang, jeda minimal 2 menit berlaku. Tautan baru
        menggantikan tautan lama dan berlaku 48 jam.
      </p>
    </form>
  );
}
