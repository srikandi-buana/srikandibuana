"use client";

import Link from 'next/link';
import { useActionState } from 'react';
import { inviteMemberPortal, resendMemberEmailVerification, activateMemberPortal, type MemberInvitationState } from '@/app/actions/member-onboarding';
const initial: MemberInvitationState = { ok: false, message: '' };

/**
 * Panel undangan portal TANPA isian — email diambil dari data pendaftaran anggota
 * yang sudah diverifikasi pemiliknya. Petugas cukup mengklik; tidak ada kolom
 * email, pilihan metode, atau konfirmasi manual yang harus diisi.
 */
export function MemberPortalInvitePanel({ membershipId, email, emailVerified }: { membershipId: string; email: string; emailVerified: boolean }) {
  const [state, action, pending] = useActionState(emailVerified ? inviteMemberPortal : resendMemberEmailVerification, initial);
  return <div className="space-y-4">
    <div className="rounded-[13px] border border-line bg-white p-4">
      <h2 className="text-[13px] font-semibold text-ink">{emailVerified ? 'Undangan portal anggota' : 'Surel pendaftaran belum diverifikasi'}</h2>
      <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
        ✉ <span className="font-semibold text-ink2">{email}</span>
        {emailVerified
          ? ' — terverifikasi dari form pendaftaran. Undangan dikirim otomatis ke alamat ini; petugas tidak perlu menginput apa pun.'
          : ' — tercatat dari form pendaftaran, tetapi pemiliknya belum mengklik tautan verifikasi.'}
      </p>
    </div>
    <form action={action} className="space-y-3">
      <input type="hidden" name="membership_id" value={membershipId} />
      {emailVerified ? (
        <p className="text-xs leading-relaxed text-muted">Tautan berlaku 48 jam, sekali pakai; pemilik membuat kata sandi sendiri. Tidak ada pengiriman WhatsApp dan kata sandi tidak dikirim lewat surel.</p>
      ) : (
        <p className="text-xs leading-relaxed text-muted">Kirim ulang tautan verifikasi ke surel di atas (berlaku 48 jam, sekali pakai; tautan lama tidak berlaku). Setelah anggota memverifikasi, tombol undangan portal muncul otomatis di halaman ini.</p>
      )}
      <button disabled={pending} className="sb-btn sb-btn-primary min-h-11">{pending ? 'Memproses…' : emailVerified ? 'Kirim surel aktivasi 48 jam' : 'Kirim ulang tautan verifikasi'}</button>
      {state.message ? <p role="status" className="rounded-xl border border-line bg-paper p-3 text-sm">{state.message}</p> : null}
    </form>
  </div>;
}

export function MemberActivationForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(activateMemberPortal, initial);
  if(state.ok) return <div className="space-y-4"><h2 className="text-xl font-semibold">Selamat datang di portal anggota</h2><p role="status" className="text-sm leading-relaxed">{state.message}</p><Link href="/masuk" className="sb-btn sb-btn-primary min-h-11">Masuk ke akun saya</Link></div>;
  return <form action={action} className="space-y-4">
    <input type="hidden" name="token" value={token} />
    <label className="block text-sm font-semibold">Kata sandi baru<input type="password" name="password" required minLength={12} maxLength={256} autoComplete="new-password" className="sb-input mt-2 w-full" /></label>
    <label className="block text-sm font-semibold">Ulangi kata sandi<input type="password" name="confirmation" required minLength={12} maxLength={256} autoComplete="new-password" className="sb-input mt-2 w-full" /></label>
    <p className="text-xs leading-relaxed text-muted">Gunakan minimal 12 karakter. Jangan gunakan kata sandi akun lain. Petugas tidak perlu mengetahui kata sandi Anda. Surel akun mengikuti alamat undangan. Untuk undangan surel, penggunaan tautan ini memverifikasi akses ke surel tersebut; jangan teruskan tautan kepada orang lain.</p>
    {state.message ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{state.message}</p> : null}
    <button disabled={pending} className="sb-btn sb-btn-primary min-h-11 w-full">{pending ? 'Mengaktifkan akun…' : 'Aktifkan akun portal'}</button>
  </form>;
}
