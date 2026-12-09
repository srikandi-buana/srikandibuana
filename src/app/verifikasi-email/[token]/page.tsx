import Link from 'next/link';
import { createHash } from 'node:crypto';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { issueAutoMembershipByEmail } from '@/lib/auto-membership';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verifikasi Email Pendaftaran', robots: { index: false, follow: false } };

// Identitas penerbit resmi — konsisten dengan halaman verifikasi lain (pesan 8).
const ISSUER_SECRETARIAT = 'Sekretariat Srikandi Buana';

function stamp(text: string) {
  return `${new Date(text).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`;
}

type VerifiedKind = 'komunitas' | 'keanggotaan';

/**
 * Verifikasi email pendaftaran (formulir berjenjang). Tautan sekali pakai
 * (48 jam); token dikonsumsi dalam satu pernyataan UPDATE sehingga tautan tidak
 * dapat dipakai ulang.
 * - Pendaftaran individu: setelah diverifikasi pendaftar LANGSUNG menjadi
 *   anggota dan memperoleh No ID (KWT-YYYY-NNNN) otomatis — keputusan pengguna
 *   2026-11-30; individu tidak memerlukan pengajuan/pengesahan. Pendaftar juga
 *   tercatat di komunitas (forum). Pengajuan hanya untuk institusi/mitra.
 * - Pengajuan keanggotaan resmi (jalur lama): verifikasi email BUKAN pengesahan
 *   keanggotaan — dipertahankan untuk data yang sudah tercatat.
 */
export default async function VerifikasiEmailPendaftaran({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[a-f0-9]{64}$/.test(token);
  let kind: VerifiedKind | null = null;
  let verified: { reference_no: string; name: string; email_verified_at: string; member_number: string | null } | undefined;
  let failed: string | null = null;

  if (!valid) {
    failed = 'invalid';
  } else {
    try {
      const sql = getV9Sql();
      // DB menyimpan SHA-256(token); URL membawa token mentah — cocokkan lewat hash.
      const tokenHash = createHash('sha256').update(token).digest('hex');

      // 1) Pendaftaran komunitas/individu (langkah 1 formulir berjenjang).
      const communityRows = rowsFromResult<{ reference_no: string; full_name: string; email: string; organization_id: string; email_verified_at: string }>(await sql`
        WITH consumed AS (
          UPDATE v9.community_interests
          SET email_verified_at = now(),
              email_token_hash = NULL,
              email_token_expires_at = NULL,
              updated_at = now()
          WHERE email_token_hash = ${tokenHash}
            AND email_verified_at IS NULL
            AND email_token_expires_at > now()
          RETURNING reference_no, full_name, email, organization_id, email_verified_at
        )
        SELECT reference_no, full_name, email, organization_id::text, to_char(email_verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS email_verified_at FROM consumed
      `);
      if (communityRows[0]) {
        kind = 'komunitas';
        verified = {
          reference_no: communityRows[0].reference_no,
          name: communityRows[0].full_name,
          email_verified_at: communityRows[0].email_verified_at,
          member_number: null,
        };
        // Satu pintu masuk: pastikan tercatat sebagai Anggota Komunitas
        // (idempoten — mencakup pendaftar lama yang verifikasi setelah fitur ini).
        try {
          await sql`
            INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
            SELECT account.id, 'kmt'
            FROM v9.user_accounts AS account
            INNER JOIN v9.community_interests AS ci ON lower(ci.email) = lower(account.email)
            WHERE ci.reference_no = ${communityRows[0].reference_no}
            ON CONFLICT (user_id) DO NOTHING
          `;
        } catch (reason) {
          console.warn('[verifikasi-email] anggota_komunitas belum tercatat', reason instanceof Error ? reason.name : 'UnknownError');
        }
        // Keanggotaan otomatis (keputusan pengguna 2026-11-30): terverifikasi
        // email = menjadi anggota + No ID (KWT-YYYY-NNNN) otomatis.
        try {
          const membership = await issueAutoMembershipByEmail({
            organizationId: communityRows[0].organization_id,
            email: communityRows[0].email,
          });
          if (verified) verified.member_number = membership.memberNumber;
        } catch (reason) {
          console.warn('[verifikasi-email] keanggotaan otomatis belum terbit', reason instanceof Error ? reason.name : 'UnknownError');
        }
      } else {
        // 2) Pengajuan keanggotaan resmi (alur formal; verifikasi ≠ pengesahan).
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
        if (rows[0]) {
          kind = 'keanggotaan';
          verified = {
            reference_no: rows[0].reference_no,
            name: rows[0].applicant_name,
            email_verified_at: rows[0].email_verified_at,
            member_number: null,
          };
        } else {
          failed = 'not-found';
        }
      }
    } catch {
      failed = 'error';
    }
  }

  return (
    <main className="mx-auto max-w-2xl break-words p-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-srikandi-buana.png" alt="Logo Srikandi Buana" width={1200} height={430} style={{ width: 200, height: 'auto', objectFit: 'contain' }} />
      <p className="mt-4 text-sm text-muted">
        {kind === 'komunitas' ? 'Verifikasi email pendaftaran' : 'Verifikasi email pengajuan keanggotaan'}
      </p>

      {verified && kind === 'komunitas' ? (
        <>
          <h1 className="mt-2 text-2xl font-semibold text-emerald-800">Email terverifikasi — Anda kini anggota Srikandi Buana</h1>
          <section className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <h2 className="font-semibold text-emerald-900">Selamat! Keanggotaan Anda aktif dengan No ID otomatis</h2>
            <p className="mt-2 text-sm leading-relaxed text-emerald-900">
              Anggota: <strong>{verified.name}</strong> — No ID anggota{" "}
              <strong>{verified.member_number ?? 'sedang diterbitkan'}</strong>
              {verified.member_number ? null : ' (muat ulang halaman Akun & profil bila belum tampil)'}
              {' '}· nomor pendaftaran <strong>{verified.reference_no}</strong>, diverifikasi pada {stamp(verified.email_verified_at)}.
            </p>
          </section>
          <p className="mt-4 text-sm leading-relaxed">
            Anda memiliki akses dasbor, komunitas, dan forum Srikandi Buana, serta dapat
            melengkapi profil lengkap Anda — cerita diri, pendidikan, pengalaman,
            keterampilan, foto profil, dan banner.
          </p>
          <section className="mt-5 rounded-xl border border-line bg-paper p-4">
            <h2 className="font-semibold text-ink">Langkah berikutnya</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Lengkapi profil lengkap Anda melalui{" "}
              <Link href="/app/profil" className="font-semibold text-primary-700 underline">
                Akun &amp; profil
              </Link>
              . Bila Anda mewakili lembaga, NGO, pemerintah, yayasan, atau mitra baru,
              keterlibatannya diajukan lewat jalur Mitra &amp; Pemangku Kepentingan
              (tidak wajib). Peran pengurus teknis ditetapkan oleh Admin Organisasi
              melalui Penugasan Peran — bukan melalui pengajuan.
            </p>
          </section>
          <p className="mt-4 text-sm leading-relaxed text-muted">
            Diterbitkan oleh {ISSUER_SECRETARIAT}. Butuh bantuan? Hubungi Sekretariat organisasi Anda.
          </p>
        </>
      ) : verified ? (
        <>
          <h1 className="mt-2 text-2xl font-semibold text-emerald-800">Email terverifikasi</h1>
          <section className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <h2 className="font-semibold text-emerald-900">Alamat email untuk pengajuan Anda sudah diverifikasi</h2>
            <p className="mt-2 text-sm leading-relaxed text-emerald-900">
              Pendaftar: <strong>{verified.name}</strong> — nomor pengajuan <strong>{verified.reference_no}</strong>, diverifikasi pada {stamp(verified.email_verified_at)}.
            </p>
          </section>
          <p className="mt-4 text-sm leading-relaxed">
            Verifikasi email <strong>tidak menjadikan Anda anggota aktif</strong>. Pengajuan Anda kini masuk peninjauan Bidang Organisasi &amp; Keanggotaan dan Sekretariat; keputusan dan aktivasi keanggotaan dilakukan oleh petugas resmi organisasi.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Diterbitkan oleh {ISSUER_SECRETARIAT}. Butuh bantuan? Hubungi Sekretariat organisasi Anda.
          </p>
          <p className="mt-5"><Link href="/gabung" className="text-primary-700 underline">Kembali ke halaman pendaftaran</Link></p>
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
          <p className="mt-5"><Link href="/pendaftaran" className="text-primary-700 underline">Kembali ke halaman pendaftaran</Link></p>
        </>
      )}
    </main>
  );
}
