import Link from 'next/link';
import { ResetSandiForm } from '@/components/reset-sandi-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Atur Ulang Kata Sandi', robots: { index: false, follow: false } };

/**
 * Halaman konsumsi tautan "Lupa sandi" (2 jam, sekali pakai). Validasi token
 * dilakukan oleh server action submitResetSandi — halaman ini hanya meneruskan
 * token dari URL ke formulir.
 */
export default async function ResetSandiPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[a-f0-9]{64}$/.test(token);

  return (
    <main className="mx-auto max-w-2xl break-words p-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-srikandi-buana.png" alt="Logo Srikandi Buana" width={1200} height={430} style={{ width: 200, height: 'auto', objectFit: 'contain' }} />
      <p className="mt-4 text-sm text-muted">Pengaturan ulang kata sandi</p>

      {valid ? (
        <>
          <h1 className="mt-2 text-2xl font-semibold text-ink">Buat kata sandi baru</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Tautan berlaku 2 jam dan hanya sekali pakai. Setelah kata sandi diganti, seluruh sesi
            aktif akun Anda akan dicabut demi keamanan.
          </p>
          <ResetSandiForm token={token} />
        </>
      ) : (
        <>
          <h1 className="mt-2 text-2xl font-semibold text-ink">Tautan tidak valid</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Tautan pengaturan ulang kata sandi tidak dikenali. Ajukan ulang melalui menu
            {' '}
            <Link href="/masuk" className="font-semibold text-primary-700 underline">Lupa sandi</Link>
            {' '}
            pada halaman masuk. Bila gangguan berlanjut, hubungi Sekretariat.
          </p>
        </>
      )}

      <p className="mt-6 text-sm leading-relaxed text-muted">
        Diterbitkan oleh Sekretariat Srikandi Buana. Petugas tidak pernah meminta kata sandi Anda.
      </p>
    </main>
  );
}
