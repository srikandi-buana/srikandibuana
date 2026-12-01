import { getDocumentEndorsement } from '@/lib/document-endorsements';
import { ENDORSEMENT_ROLE_LABELS } from '@/lib/document-endorsement-policy';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verifikasi Pengesahan Surat', robots: { index: false, follow: false } };

// Identitas penerbit resmi — dinyatakan pada setiap halaman verifikasi (pesan 8).
const ISSUER_SECRETARIAT = 'Sekretariat Srikandi Buana';
const ISSUER_ADDRESS = 'Desa Ngadimulyo, Kecamatan Kedu, Kabupaten Temanggung, Jawa Tengah';

function stamp(text: string) {
  return `${new Date(text).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`;
}

export default async function VerifyLetter({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let receipt;
  try { receipt = await getDocumentEndorsement(token); }
  catch {
    return <main className="mx-auto max-w-2xl p-6"><h1 className="text-xl font-semibold">Verifikasi belum dapat dilakukan</h1><p className="mt-3">Layanan verifikasi gagal membaca data. Ini bukan pernyataan bahwa surat sah atau tidak sah. Coba kembali atau hubungi Sekretariat.</p></main>;
  }
  return <main className="mx-auto max-w-2xl break-words p-6">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/brand/logo-srikandi-buana.png" alt="Logo Srikandi Buana" width={1200} height={430} style={{ width: 200, height: 'auto', objectFit: 'contain' }} />
    <p className="mt-4 text-sm text-muted">Verifikasi pengesahan organisasi</p>
    <h1 className="mt-2 text-2xl font-semibold">{!receipt ? 'Kode tidak ditemukan' : receipt.is_current ? 'Dokumen terverifikasi — pengesahan tercatat dan masih berlaku' : 'Pengesahan ini tidak berlaku untuk dokumen terkini'}</h1>

    <section className="mt-5 rounded-xl border p-4">
      <h2 className="font-semibold">Pernyataan keaslian</h2>
      <p className="mt-2 text-sm leading-relaxed">
        Dokumen dengan QR ini diterbitkan secara resmi oleh <strong>{ISSUER_SECRETARIAT}</strong>, {ISSUER_ADDRESS}.
        {receipt?.is_current ? ' Catatan pengesahan digital di bawah ini terikat pada revisi dokumen yang berlaku.' : ' Periksa detail di bawah sebelum mempercayai dokumen ini.'}
      </p>
      {receipt ? <p className="mt-2 text-sm leading-relaxed text-muted">Organisasi tercatat: {receipt.organization_name}{receipt.organization_address ? ` — ${receipt.organization_address}` : ''}.</p> : null}
    </section>

    {!receipt ? <p className="mt-4">Kode tidak valid atau tidak tercatat. Jangan menganggap surat telah disahkan hanya karena memiliki QR.</p> : <>
      <dl className="mt-5 space-y-3 text-sm">
        <div><dt className="font-semibold">Referensi register / nomor dokumen / revisi</dt><dd>{receipt.reference_no} / {receipt.document_number || '—'} / {receipt.revision_no}</dd></div>
        <div><dt className="font-semibold">Rantai tanda tangan digital</dt><dd>
          {receipt.chain.length ? <ul className="mt-1 space-y-2">
            {receipt.chain.map(entry => <li key={entry.id}>
              <strong>{entry.stage_label}</strong> — {entry.signer_name} ({ENDORSEMENT_ROLE_LABELS[entry.signer_role]}) · {stamp(entry.signed_at)} · {entry.is_current ? 'berlaku' : 'tidak berlaku untuk dokumen terkini'}
            </li>)}
          </ul> : 'Belum ada tanda tangan tercatat.'}
          {!receipt.chain_complete ? <p className="mt-2">Rantai tanda tangan belum lengkap: dokumen resmi wajib ditandatangani Sekretaris (Penyusun) lalu disahkan Ketua (Penanggung Jawab).</p> : null}
        </dd></div>
        <div><dt className="font-semibold">Waktu pengesahan akhir</dt><dd>{stamp(receipt.signed_at)}</dd></div>
        <div><dt className="font-semibold">ID pengesahan</dt><dd className="break-all font-mono">{receipt.id}</dd></div>
        <div><dt className="font-semibold">SHA-256 isi revisi sumber</dt><dd className="break-all font-mono text-xs">{receipt.content_sha256}</dd></div>
      </dl>
      {!receipt.is_current ? <p className="mt-5 rounded-xl border border-red-300 p-4">Dokumen telah berubah status, direvisi, diarsipkan, atau metadata tidak lagi sesuai. Minta salinan pengesahan terkini dari Sekretariat.</p> : null}
    </>}

    <section className="mt-6">
      <h2 className="font-semibold">Alur pengesahan dokumen</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed">
        <li>Anggota mengajukan kebutuhan surat/dokumen kepada Sekretariat.</li>
        <li>Sekretaris menyusun dokumen dan menandatanganinya secara digital sebagai <strong>Penyusun</strong>.</li>
        <li>Ketua memeriksa dan mengesahkan sebagai <strong>Penanggung Jawab</strong>, sekaligus menerbitkan QR verifikasi.</li>
        <li>Dokumen terbit dengan QR ini sebagai bukti alur yang terverifikasi — pindai untuk memastikan keasliannya kapan saja.</li>
      </ol>
    </section>

    <section className="mt-6">
      <h2 className="font-semibold">Cara memverifikasi keaslian dokumen</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
        <li>Pastikan alamat situs di peramban Anda adalah domain resmi Srikandi Buana dengan jalur <code className="break-all">/verifikasi-surat/…</code>.</li>
        <li>Cocokkan nomor dokumen dan referensi register pada halaman ini dengan yang tercetak.</li>
        <li>Periksa nama penandatangan: Sekretaris (Penyusun) dan Ketua (Penanggung Jawab), beserta waktu penandatanganan.</li>
        <li>Status <strong>“Dokumen terverifikasi”</strong> berarti catatan pengesahan masih berlaku untuk revisi terkini.</li>
        <li>Ragu? Hubungi Sekretariat Srikandi Buana, Desa Ngadimulyo, Kedu, Temanggung, Jawa Tengah.</li>
      </ul>
    </section>

    <p className="mt-6 text-sm leading-relaxed text-muted">QR memverifikasi catatan pengesahan berbasis akun organisasi, bukan tanda tangan elektronik tersertifikasi atau bukti pengiriman. Cocokkan domain situs, referensi, revisi, dan identitas penandatangan. QR dapat disalin ke berkas lain; halaman ini tidak menjamin seluruh isi PDF/foto yang Anda pegang identik. Isi dan penerima surat tidak dibuka di halaman publik ini.</p>
  </main>;
}
