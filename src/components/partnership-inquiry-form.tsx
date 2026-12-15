"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import {
  submitPartnershipInquiry,
  type PartnershipInquiryState,
} from "@/app/actions/partnership-inquiries";

const initial: PartnershipInquiryState = { ok: false, message: "" };

const inputCls = "sb-input min-h-11 w-full";
const labelCls = "mb-1 block text-[12px] font-semibold text-ink2";

function Honeypot() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
      <label htmlFor="partnership-website">Website</label>
      <input id="partnership-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
    </div>
  );
}

/**
 * Pengajuan penjajakan kerja sama kelembagaan dari halaman publik /kemitraan.
 * Setelah tersimpan, email verifikasi dikirim ke kontak (tautan 48 jam, sekali
 * pakai); pengajuan ditinjau Sekretariat setelah email terverifikasi.
 */
export function PartnershipInquiryForm() {
  const [state, action, pending] = useActionState(submitPartnershipInquiry, initial);
  if (state.ok) {
    return (
      <div>
        <CheckCircle2 className="mt-2 text-[var(--sb-success)]" size={28} />
        <h3 className="mt-3 font-display text-[20px] font-semibold text-ink">Terima kasih, {state.name}.</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink2">{state.message}</p>
        <div className="mt-4 rounded-sb-sm border border-line bg-paper px-3 py-2 text-[12px] text-muted">
          Nomor pencatatan: <span className="font-mono font-semibold text-ink2">{state.ref}</span>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Simpan nomor pencatatan untuk komunikasi dengan tim kemitraan. Verifikasi email hanya membuktikan kendali atas
          alamat email — bukan bukti jabatan, mandat lembaga, atau persetujuan kerja sama.
        </p>
      </div>
    );
  }
  return (
    <form action={action} className="relative space-y-3">
      <Honeypot />
      <div>
        <label htmlFor="partner_name" className={labelCls}>Nama lembaga</label>
        <input id="partner_name" name="partner_name" required minLength={2} maxLength={240} className={inputCls} autoComplete="organization" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="contact_name" className={labelCls}>Nama Anda</label>
          <input id="contact_name" name="contact_name" required minLength={2} maxLength={160} className={inputCls} autoComplete="name" />
        </div>
        <div>
          <label htmlFor="contact_email" className={labelCls}>Email kontak</label>
          <input id="contact_email" name="email" type="email" required maxLength={254} className={inputCls} autoComplete="email" />
        </div>
      </div>
      <div>
        <label htmlFor="contact_phone" className={labelCls}>Nomor telepon (opsional)</label>
        <input id="contact_phone" name="phone" minLength={8} maxLength={20} className={inputCls} autoComplete="tel" />
      </div>
      <div>
        <label htmlFor="partnership_purpose" className={labelCls}>Tujuan kerja sama yang diusulkan</label>
        <textarea
          id="partnership_purpose"
          name="purpose"
          required
          minLength={10}
          maxLength={2000}
          rows={5}
          className="sb-input w-full"
          placeholder="Ceritakan profil singkat lembaga Anda dan bentuk kerja sama yang ingin dibahas."
        />
      </div>
      <label htmlFor="partnership-consent" className="flex items-start gap-2 text-[12px] text-ink2">
        <input id="partnership-consent" name="setuju_syarat" type="checkbox" required className="mt-0.5 size-4 accent-[var(--sb-success)]" />
        <span>
          Saya menyetujui{" "}
          <Link href="/syarat" className="font-semibold text-primary-700 underline">Syarat &amp; Ketentuan</Link>{" "}
          dan{" "}
          <Link href="/privasi" className="font-semibold text-primary-700 underline">Kebijakan Privasi</Link>{" "}
          Srikandi Buana.
        </span>
      </label>
      <p className="rounded-sb-sm border border-line bg-paper px-3 py-2 text-[11px] leading-relaxed text-muted">
        Pengajuan awal tidak memerlukan pembayaran. Setelah tersimpan, kami mengirim tautan verifikasi email (48 jam,
        sekali pakai); pengajuan ditinjau Sekretariat setelah terverifikasi.
      </p>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary min-h-11 w-full sm:w-auto">
        {pending ? "Mengirim…" : "Kirim pengajuan"}
      </button>
      <p role="status" className="text-[12px] text-ink2">{state.message}</p>
    </form>
  );
}
