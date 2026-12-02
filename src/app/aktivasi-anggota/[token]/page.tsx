import Link from 'next/link';
import { MemberActivationForm } from '@/components/member-onboarding-forms';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Aktivasi Portal Anggota', robots: { index: false, follow: false } };

export default async function MemberActivation({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <main className="grid min-h-screen bg-paper px-4 py-10 place-items-center">
    <div className="w-full max-w-lg">
      <Link href="/" className="text-sm font-semibold text-primary-700">← Srikandi Buana</Link>
      <div className="mt-5 rounded-3xl border border-line bg-white p-6 shadow-sm sm:p-8">
        <p className="sb-label">Ruang tumbuh bersama</p><h1 className="mt-3 font-display text-3xl font-semibold">Satu langkah menuju portal Anda.</h1>
        <p className="mb-6 mt-3 text-sm leading-relaxed text-muted">Undangan pribadi untuk anggota yang sudah diverifikasi dan diaktifkan oleh Sekretariat. Berlaku 48 jam dan hanya dapat dipakai sekali.</p>
        {/^[a-f0-9]{64}$/.test(token) ? <MemberActivationForm token={token} /> : <p role="alert">Tautan aktivasi tidak valid. Minta undangan baru kepada Sekretariat.</p>}
      </div>
      <p className="mt-5 text-center text-xs text-muted">Tidak pernah meminta pembayaran, kode OTP, atau kata sandi akun lain untuk aktivasi.</p>
    </div>
  </main>;
}
