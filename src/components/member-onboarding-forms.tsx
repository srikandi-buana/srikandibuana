"use client";

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { inviteMemberPortal, resendMemberEmailVerification, activateMemberPortal, type MemberInvitationState } from '@/app/actions/member-onboarding';
const initial: MemberInvitationState = { ok: false, message: '' };

/**
 * Panel undangan portal: email otomatis menjadi jalur utama. Tautan manual
 * hanya tersedia sebagai alternatif dengan attestasi petugas dan tanpa input
 * alamat email; token hanya ditampilkan setelah server berhasil membuatnya.
 */
export function MemberPortalInvitePanel({ membershipId, email, emailVerified }: { membershipId: string; email: string; emailVerified: boolean }) {
  const [state, action, pending] = useActionState(emailVerified ? inviteMemberPortal : resendMemberEmailVerification, initial);
  const [manualState, manualAction, manualPending] = useActionState(inviteMemberPortal, initial);
  const [copyStatus, setCopyStatus] = useState('');

  async function copyManualLink() {
    if (!manualState.path) return;
    try {
      const absoluteUrl = new URL(manualState.path, window.location.origin).toString();
      await navigator.clipboard.writeText(absoluteUrl);
      setCopyStatus('Tautan aktivasi berhasil disalin.');
    } catch {
      setCopyStatus('Penyalinan otomatis tidak tersedia. Buka tautan aktivasi lalu salin alamatnya dari bilah alamat.');
    }
  }

  return <div className="space-y-4">
    <div className="rounded-[13px] border border-line bg-white p-4">
      <h2 className="text-[13px] font-semibold text-ink">{emailVerified ? 'Undangan portal anggota' : 'Email pendaftaran belum diverifikasi'}</h2>
      <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
        ✉ <span className="font-semibold text-ink2">{email}</span>
        {emailVerified
          ? ' — terverifikasi dari form pendaftaran. Undangan email otomatis dikirim ke alamat ini; petugas tidak dapat mengganti alamatnya.'
          : ' — tercatat dari form pendaftaran, tetapi pemiliknya belum mengklik tautan verifikasi.'}
      </p>
    </div>
    {emailVerified ? (
      <>
        <form action={action} className="space-y-3">
          <input type="hidden" name="membership_id" value={membershipId} />
          <p className="text-xs leading-relaxed text-muted">Tautan email berlaku 48 jam dan sekali pakai. Pemilik anggota membuat kata sandi sendiri; kata sandi tidak dikirim melalui email.</p>
          <button disabled={pending} className="sb-btn sb-btn-primary min-h-11">{pending ? 'Memproses…' : 'Kirim email aktivasi 48 jam'}</button>
          {state.message ? <p role="status" className="rounded-xl border border-line bg-paper p-3 text-sm">{state.message}</p> : null}
        </form>

        <details open={Boolean(manualState.message)} className="rounded-[13px] border border-line bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Alternatif: buat tautan aktivasi manual</summary>
          <div className="mt-3 space-y-3">
            <p className="text-xs leading-relaxed text-muted">
              Gunakan hanya saat anggota hadir atau dapat dihubungi langsung dan petugas telah memastikan bahwa anggota tersebut menguasai alamat email terverifikasi di atas. Tautan tidak dikirim lewat email; serahkan secara pribadi kepada anggota yang bersangkutan. Jangan kirim ke grup.
            </p>
            <form action={manualAction} className="space-y-3">
              <input type="hidden" name="membership_id" value={membershipId} />
              <input type="hidden" name="delivery" value="manual" />
              <label className="flex items-start gap-2 text-xs leading-relaxed text-ink2">
                <input type="checkbox" name="manual_email_verified" value="yes" required className="mt-0.5" />
                <span>Saya telah memeriksa secara langsung bahwa anggota menguasai akses ke alamat email terverifikasi yang tercatat di atas.</span>
              </label>
              <button disabled={manualPending} className="sb-btn sb-btn-secondary min-h-11">{manualPending ? 'Membuat tautan…' : 'Buat tautan aktivasi manual'}</button>
            </form>
            {manualState.message ? <p role="status" className="rounded-xl border border-line bg-paper p-3 text-sm">{manualState.message}</p> : null}
            {manualState.ok && manualState.path ? (
              <div className="space-y-2 rounded-xl border border-line bg-paper p-3">
                <p className="text-xs font-semibold text-ink">Tautan satu kali siap diserahkan</p>
                <a href={manualState.path} target="_blank" rel="noreferrer" className="break-all text-sm underline">{manualState.path}</a>
                <button type="button" onClick={copyManualLink} className="sb-btn sb-btn-primary min-h-10">Salin tautan aktivasi</button>
                {copyStatus ? <p role="status" className="text-xs text-muted">{copyStatus}</p> : null}
                <p className="text-xs leading-relaxed text-muted">Tautan berlaku 48 jam dan hanya dapat digunakan satu kali. Setelah diserahkan, minta anggota langsung membuat kata sandi sendiri.</p>
              </div>
            ) : null}
          </div>
        </details>
      </>
    ) : (
      <form action={action} className="space-y-3">
        <input type="hidden" name="membership_id" value={membershipId} />
        <p className="text-xs leading-relaxed text-muted">Kirim ulang tautan verifikasi ke email di atas (berlaku 48 jam, sekali pakai; tautan lama tidak berlaku). Setelah anggota memverifikasi, tombol undangan portal muncul otomatis di halaman ini.</p>
        <button disabled={pending} className="sb-btn sb-btn-primary min-h-11">{pending ? 'Memproses…' : 'Kirim ulang tautan verifikasi'}</button>
        {state.message ? <p role="status" className="rounded-xl border border-line bg-paper p-3 text-sm">{state.message}</p> : null}
      </form>
    )}
  </div>;
}

export function MemberActivationForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(activateMemberPortal, initial);
  if(state.ok) return <div className="space-y-4"><h2 className="text-xl font-semibold">Selamat datang di portal anggota</h2><p role="status" className="text-sm leading-relaxed">{state.message}</p><Link href="/masuk" className="sb-btn sb-btn-primary min-h-11">Masuk ke akun saya</Link></div>;
  return <form action={action} className="space-y-4">
    <input type="hidden" name="token" value={token} />
    <label className="block text-sm font-semibold">Kata sandi baru<input type="password" name="password" required minLength={12} maxLength={256} autoComplete="new-password" className="sb-input mt-2 w-full" /></label>
    <label className="block text-sm font-semibold">Ulangi kata sandi<input type="password" name="confirmation" required minLength={12} maxLength={256} autoComplete="new-password" className="sb-input mt-2 w-full" /></label>
    <p className="text-xs leading-relaxed text-muted">Gunakan minimal 12 karakter. Jangan gunakan kata sandi akun lain. Petugas tidak perlu mengetahui kata sandi Anda. Email akun mengikuti alamat undangan. Untuk undangan email, penggunaan link ini memverifikasi akses ke email tersebut; jangan teruskan link kepada orang lain.</p>
    {state.message ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{state.message}</p> : null}
    <button disabled={pending} className="sb-btn sb-btn-primary min-h-11 w-full">{pending ? 'Mengaktifkan akun…' : 'Aktifkan akun portal'}</button>
  </form>;
}
