import Link from 'next/link';
import { WorkflowGuide } from "@/components/workflow-guide";
import { can, requireIdentity } from '@/lib/session';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { MemberPortalInvitePanel } from '@/components/member-onboarding-forms';
import { Notice, PageHeader, Card } from '@/components/ui';
export const metadata = { title: 'Akses Portal Anggota' };

export default async function MemberAccess({ searchParams }: { searchParams: Promise<{ membership_id?: string }> }) {
  const identity = await requireIdentity('membership:activate');
  const { membership_id: id = '' } = await searchParams;
  let member: { name: string; status: string; account_status: string | null; account_id: string | null; email: string | null; email_verified: boolean } | undefined;
  try {
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      const sql = getV9Sql();
      member = rowsFromResult<{ name: string; status: string; account_status: string | null; account_id: string | null; email: string | null; email_verified: boolean }>(await sql`
        SELECT person.full_name AS name, membership.status, account.status AS account_status, account.id::text AS account_id,
          person.email, (person.email_verified_at IS NOT NULL) AS email_verified
        FROM v9.memberships AS membership JOIN v9.people AS person ON person.id = membership.person_id
        LEFT JOIN v9.user_accounts AS account ON account.person_id = person.id
        WHERE membership.id = ${id}::uuid AND membership.organization_id = ${identity.organizationId} LIMIT 1
      `)[0];
    }
  } catch {
    return <Notice tone="danger" title="Data belum dapat dibaca">Tidak dapat membuat undangan sebelum data anggota diperiksa. <Link href="/app/sekretariat/anggota">Kembali ke buku induk</Link>.</Notice>;
  }
  return <div className="pb-10"><PageHeader eyebrow="Sekretariat · akses anggota" title={member?.name || 'Anggota tidak ditemukan'} description="Aktivasi keanggotaan dan aktivasi akun adalah dua tahap berbeda. Tidak ada akun atau email yang dibuat otomatis saat pengajuan disetujui." actions={<Link href="/app/sekretariat/anggota" className="sb-btn sb-btn-outline">Kembali ke buku induk</Link>} />
    <WorkflowGuide
      title="Alur aktivasi akun portal anggota"
      summary="Halaman ini menghubungkan anggota yang sudah aktif ke akun portal. Tautan aktivasi bukan tautan verifikasi email."
      steps={[
        { title: "Pastikan anggota aktif", owner: "Sekretariat", detail: "Keanggotaan harus sudah berstatus Aktif pada Buku Induk sebelum undangan portal diproses." },
        { title: "Pastikan email terverifikasi", owner: "Anggota / Sekretariat", detail: "Gunakan email terdaftar milik anggota. Jika belum terverifikasi, kirim ulang tautan verifikasi; jangan melewati tahap ini." },
        { title: "Kirim aktivasi portal", owner: "Sekretariat", detail: "Kirim undangan ke email terverifikasi. Tautan berlaku 48 jam dan hanya sekali pakai." },
        { title: "Anggota membuat kata sandi", owner: "Anggota", detail: "Anggota membuka tautan dan membuat kata sandinya sendiri. Petugas tidak membuat atau meminta kata sandi anggota." },
      ]}
      input="Keanggotaan aktif, alamat email anggota yang tercatat, dan status verifikasi email."
      output="Akun portal tertaut ke keanggotaan dan undangan aktivasi satu kali yang dapat digunakan anggota untuk membuat kata sandi."
      note="Alternatif tautan aktivasi manual hanya mengubah cara menyerahkan tautan setelah email terverifikasi; itu bukan pengganti verifikasi email."
    />
    <Card className="max-w-2xl space-y-3 p-5 sm:p-6">{!member ? <p>Periksa pilihan anggota dan organisasi aktif.</p> : member.account_status ? (
      <>
        <Notice tone="info" title="Akun sudah terhubung">Status akun: {member.account_status}. Jangan membuat ulang atau menimpa kata sandi anggota. Gunakan akun yang sudah terdaftar; masalah akses perlu pemeriksaan administrator.</Notice>
        {member.account_id && can(identity, 'organization:tasks:write') ? (
          <div className="rounded-[13px] border border-line bg-white p-4">
            <h2 className="text-[13px] font-semibold text-ink">Anggota beri SK jadi pengurus</h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">Anggota aktif dengan akun dapat diangkat menjadi pengurus melalui penugasan ber-SK. Tanpa SK tercatat, penugasan tidak boleh diaktifkan.</p>
            <Link href={`/app/pengurus/penugasan?user=${member.account_id}`} className="sb-btn sb-btn-primary mt-3 inline-flex">Tetapkan jabatan (SK) →</Link>
          </div>
        ) : null}
      </>
    ) : member.status !== 'active' ? <Notice tone="warning" title="Keanggotaan belum aktif">Aktifkan keanggotaan melalui buku induk setelah verifikasi sebelum mengundang ke portal.</Notice> : member.email ? (
      <MemberPortalInvitePanel membershipId={id} email={member.email} emailVerified={member.email_verified} />
    ) : (
      <Notice tone="warning" title="Email belum tercatat">Anggota belum pernah mendaftar dengan email. Arahkan anggota mengisi formulir pendaftaran di <Link href="/gabung" className="font-semibold underline">/gabung</Link> — email diverifikasi lewat tautan otomatis dan petugas tidak perlu menginput. Setelah pendaftaran diverifikasi dan disetujui, undangan portal dapat dikirim dari halaman ini.</Notice>
    )}</Card>
  </div>;
}
