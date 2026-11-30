import { getDocumentEndorsement } from '@/lib/document-endorsements';
import { ENDORSEMENT_ROLE_LABELS } from '@/lib/document-endorsement-policy';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verifikasi Pengesahan Surat', robots: { index: false, follow: false } };

export default async function VerifyLetter({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let receipt;
  try { receipt = await getDocumentEndorsement(token); }
  catch {
    return <main className="mx-auto max-w-2xl p-6"><h1 className="text-xl font-semibold">Verifikasi belum dapat dilakukan</h1><p className="mt-3">Layanan verifikasi gagal membaca data. Ini bukan pernyataan bahwa surat sah atau tidak sah. Coba kembali atau hubungi Sekretariat.</p></main>;
  }
  return <main className="mx-auto max-w-2xl break-words p-6">
    <p className="text-sm text-muted">Verifikasi pengesahan organisasi</p>
    <h1 className="mt-2 text-2xl font-semibold">{!receipt ? 'Kode tidak ditemukan' : receipt.is_current ? 'Pengesahan tercatat dan masih berlaku' : 'Pengesahan ini tidak berlaku untuk dokumen terkini'}</h1>
    {!receipt ? <p className="mt-4">Kode tidak valid atau tidak tercatat. Jangan menganggap surat telah disahkan hanya karena memiliki QR.</p> : <>
      <dl className="mt-5 space-y-3 text-sm">
        <div><dt className="font-semibold">Organisasi</dt><dd>{receipt.organization_name}</dd></div>
        <div><dt className="font-semibold">Referensi register / revisi</dt><dd>{receipt.reference_no} / {receipt.revision_no}</dd></div>
        <div><dt className="font-semibold">Disahkan oleh</dt><dd>{receipt.signer_name} — {ENDORSEMENT_ROLE_LABELS[receipt.signer_role]}</dd></div>
        <div><dt className="font-semibold">Waktu pengesahan</dt><dd>{new Date(receipt.signed_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</dd></div>
        <div><dt className="font-semibold">ID pengesahan</dt><dd className="break-all font-mono">{receipt.id}</dd></div>
        <div><dt className="font-semibold">SHA-256 isi revisi sumber</dt><dd className="break-all font-mono text-xs">{receipt.content_sha256}</dd></div>
      </dl>
      {!receipt.is_current ? <p className="mt-5 rounded-xl border border-red-300 p-4">Dokumen telah berubah status, direvisi, diarsipkan, atau metadata tidak lagi sesuai. Minta salinan pengesahan terkini dari Sekretariat.</p> : null}
    </>}
    <p className="mt-6 text-sm leading-relaxed text-muted">QR memverifikasi catatan pengesahan berbasis akun organisasi, bukan tanda tangan elektronik tersertifikasi atau bukti pengiriman. Cocokkan domain situs, referensi, revisi, dan identitas penandatangan. QR dapat disalin ke berkas lain; halaman ini tidak menjamin seluruh isi PDF/foto yang Anda pegang identik. Isi dan penerima surat tidak dibuka di halaman publik ini.</p>
  </main>;
}
