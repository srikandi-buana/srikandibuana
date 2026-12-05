import Link from 'next/link';
import { createHash } from 'node:crypto';
import { getV9Sql, rowsFromResult } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verifikasi Email Permohonan Keanggotaan', robots: { index: false, follow: false } };

// Identitas penerbit resmi — konsisten dengan halaman verifikasi lain (pesan 8).
const ISSUER_SECRETARIAT = 'Sekretariat Srikandi Buana';

function stamp(text: string) {
  return `${new Date(text).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`;
}

/**
 * Verifikasi email permohonan keanggotaan resmi. Tautan sekali pakai (48 jam); token
 * dikonsumsi dalam satu pernyataan UPDATE sehingga tautan tidak dapat dipakai
 * ulang. Verifikasi email BUKAN pengesahan keanggotaan.
 */
export default async function VerifikasiEmailPendaftaran({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[a-f0-9]{64}$/.test(token);
  let verified: { reference_no: string; applicant_name: string; email_verified_at: string } | undefined;
  let failed: string | null = null;

  if (!valid) {
    failed = 'invalid';
  } else {
    try {
      const sql = getV9Sql();
      // DB menyimpan SHA-256(token); URL membawa token mentah — cocokkan lewat hash.
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const rows = rowsFromResult<{ reference_no: string; applicant_name: string; email_verified_at: string }>(await sql`
        WITH consumed AS (
          UPDATE v9.membership_interests
          SET email_verified_at = now(),
              email_token_hash = NULL,
              email_token_expires_at = NULL,
              updated_at = now()
          WHERE email_token_hash = ${tokenHash}
            AND email_verified_at IS NULL
            AND email_token_expires_at > now()
          RETURNING reference_no, applicant_name, phone, email, organization_id, email_verified_at
        ),
        propagated AS (
          UPDATE v9.people AS person
          SET email = consumed.email,
              email_verified_at = consumed.email_verified_at,
              updated_at = now()
          FROM consumed
          WHERE lower(person.full_name) = lower(consumed.applicant_name)
            AND person.phone = consumed.phone
            AND EXISTS (
              SELECT 1 FROM v9.memberships AS membership
              WHERE membership.person_id = person.id
                AND membership.organization_id = consumed.organization_id
            )
          RETURNING person.id
        )
        SELECT reference_no, applicant_name, to_char(email_verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS email_verified_at FROM consumed
      `);
      verified = rows[0];
      if (!verified) failed = 'not-found';
    } catch {
      failed = 'error';
    }
  }

  return (
    <main className="mx-auto max-w-2xl break-words p-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-srikandi-buana.png" alt="Logo Srikandi Buana" width={1200} height={430} style={{ width: 200, height: 'auto', objectFit: 'contain' }} />
      <p className="mt-4 text-sm text-muted">Verifikasi email pendaftaran anggota</p>

      {verified ? (
        <>
          <h1 className="mt-2 text-2xl font-semibold text-emerald-800">Email terverifikasi</h1>
          <section className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <h2 className="font-semibold text-emerald-900">Alamat email untuk pengajuan Anda sudah diverifikasi</h2>
            <p className="mt-2 text-sm leading-relaxed text-emerald-900">
              Pendaftar: <strong>{verified.applicant_name}</strong> — nomor pengajuan <strong>{verified.reference_no}</strong>, diverifikasi pada {stamp(verified.email_verified_at)}.
            </p>
          </section>
          <p className="mt-4 text-sm leading-relaxed">
            Verifikasi email <strong>tidak menjadikan Anda anggota aktif</strong>. Pengajuan Anda kini masuk peninjauan Bidang Organisasi &amp; Keanggotaan dan Sekretariat; keputusan dan aktivasi keanggotaan dilakukan oleh petugas resmi organisasi.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Diterbitkan oleh {ISSUER_SECRETARIAT}. Butuh bantuan? Hubungi Sekretariat organisasi Anda.
          </p>
          <p className="mt-5"><Link href="/keanggotaan/daftar" className="text-primary-700 underline">Kembali ke halaman permohonan resmi</Link></p>
        </>
      ) : (
        <>
          <h1 className="mt-2 text-2xl font-semibold">{failed === 'error' ? 'Verifikasi belum dapat dilakukan' : 'Tautan tidak berlaku'}</h1>
          <section className="mt-5 rounded-xl border p-4">
            <p className="text-sm leading-relaxed">
              {failed === 'error'
                ? 'Layanan verifikasi gagal membaca data. Ini bukan pernyataan bahwa email Anda tidak terdaftar. Coba kembali atau hubungi Sekretariat.'
                : 'Tautan verifikasi ini sudah digunakan, sudah kedaluwarsa (berlaku 48 jam), atau tidak tercatat. Jika Anda sudah pernah berhasil memverifikasi, tidak perlu tindakan lanjutan.'}
            </p>
          </section>
          <p className="mt-4 text-sm leading-relaxed text-muted">
            Jika tautan Anda kedaluwarsa, kirim ulang pengajuan melalui formulir pendaftaran atau hubungi {ISSUER_SECRETARIAT} untuk verifikasi manual. Jangan anggap pendaftaran gagal hanya karena halaman ini.
          </p>
          <p className="mt-5"><Link href="/gabung" className="text-primary-700 underline">Kembali ke halaman pendaftaran</Link></p>
        </>
      )}
    </main>
  );
}
