"use client";

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { inviteMemberPortal, activateMemberPortal, type MemberInvitationState } from '@/app/actions/member-onboarding';
const initial: MemberInvitationState = { ok: false, message: '' };

export function MemberInvitationForm({ membershipId }: { membershipId: string }) {
  const [state, action, pending] = useActionState(inviteMemberPortal, initial);
  const [copied, setCopied] = useState(false);
  const [delivery, setDelivery] = useState('email');
  const url = state.path && typeof window !== 'undefined' ? new URL(state.path, window.location.origin).href : '';
  return <form action={action} onSubmit={()=>setCopied(false)} className="space-y-4">
    <input type="hidden" name="membership_id" value={membershipId} />
    <label className="block text-sm font-semibold">Email anggota<input type="email" required maxLength={254} name="email" autoComplete="off" className="sb-input mt-2 w-full" /></label>
    <label className="block text-sm font-semibold">Metode pengiriman<select aria-label="Metode pengiriman" name="delivery" value={delivery} onChange={e=>setDelivery(e.target.value)} className="sb-input mt-2 w-full"><option value="email">Email otomatis — Gmail SMTP / App Password</option><option value="manual">Cadangan manual — kontak diverifikasi petugas</option></select></label>
    <label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" name="verified" value="yes" required className="mt-1" /><span>Saya telah mencocokkan identitas anggota dengan buku induk dan memastikan alamat email yang diminta sesuai data yang disampaikan anggota.</span></label>
    {delivery === 'manual' ? <label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" name="manual_email_verified" value="yes" required className="mt-1" /><span>Khusus cadangan manual: saya sudah memverifikasi kepemilikan email secara terpisah dan menyerahkan link secara pribadi kepada pemiliknya. Ini bukan verifikasi melalui email otomatis.</span></label> : <p className="text-xs leading-relaxed text-muted">Pemilik email membuka tautan sekali pakai untuk verifikasi dan membuat kata sandi. Kata sandi tidak dikirim melalui email. Tidak ada pengiriman WhatsApp.</p>}
    <button disabled={pending} className="sb-btn sb-btn-primary min-h-11">{pending ? 'Memproses undangan…' : delivery === 'email' ? 'Kirim email aktivasi 48 jam' : 'Buat / ganti undangan 48 jam'}</button>
    {state.message ? <p role="status" className="rounded-xl border border-line bg-paper p-3 text-sm">{state.message}</p> : null}
    {url ? <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <p className="text-xs font-semibold">Link rahasia: hanya ditampilkan saat dibuat. Jangan bagikan di grup atau unggah tangkapan layarnya.</p>
      <label className="block text-xs">Link aktivasi<input readOnly value={url} onFocus={e=>e.currentTarget.select()} className="sb-input mt-1 w-full" /></label>
      <button type="button" onClick={async()=>{try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }}} className="sb-btn sb-btn-outline min-h-11">{copied ? 'Tersalin' : 'Salin link aktivasi'}</button>
    </div> : null}
  </form>;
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
