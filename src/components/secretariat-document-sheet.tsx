import type { GeneratedDocumentContent } from "@/lib/secretariat-templates";
import { documentFields, documentOrganization } from "@/lib/document-presentation";
import { formatDateID } from "@/lib/format";

export function SecretariatDocumentSheet({ content: generated, number, date, reference, revision, draft, endorsement }: {
  content: GeneratedDocumentContent; number: string | null; date: string;
  reference: string; revision: number; draft: boolean;
  endorsement?: { name: string; role: string; signedAt: string; id: string; qr: string; url: string; hash: string };
}) {
  const organization = documentOrganization(generated.organization);
  const fields = documentFields(generated);
  const value = (key: string) => fields.get(key) ?? '';
  const lines = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);
  const dateLabel = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatDateID(text, 'long') : text;
  const code = generated.templateCode;
  const letter = ['TPL-UND', 'TPL-KEL', 'TPL-SPR'].includes(code);
  // Brand only the matching organization snapshot, never another tenant's invitation.
  const brandedInvitation = code === 'TPL-UND' && [organization.shortName, organization.legalName].some(name =>
    ['srikandi buana', 'kelompok wanita tani srikandi buana'].includes((name || '').trim().replace(/\s+/g, ' ').toLowerCase()));
  const signName = value('penandatangan') || value('penyusun');
  const signRole = value('jabatan_penandatangan') || value('jabatan_penyusun');
  const paragraph = (text: string) => <p className="doc-prose">{text}</p>;
  const eventTable = (rows: Array<[string, string]>) => <dl className="doc-facts">{rows.filter(([, text]) => text).map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>;
  const signatures = endorsement ? [[endorsement.role, endorsement.name]] : code === 'TPL-NOT'
    ? [['Notulis', value('notulis')], ['Pimpinan rapat', value('pimpinan_rapat')]]
    : [[signRole || 'Penandatangan / penyusun', signName]];
  return <article id="sb-generated-document-print" className="doc-sheet">
    {draft ? <p className="doc-draft">DRAF — BELUM DISAHKAN</p> : null}
    <header className={`doc-letterhead${brandedInvitation ? ' doc-letterhead-branded' : ''}`}>
      {brandedInvitation ? <img className="doc-brand-logo" src="/brand/mark.png" width={80} height={80} alt="Logo Srikandi Buana" /> : null}
      <div className="doc-letterhead-identity">
        <p className="doc-kicker">Kelompok Wanita Tani</p>
        <h1>{organization.shortName || organization.legalName || 'Identitas organisasi belum tersedia'}</h1>
        {!brandedInvitation && organization.legalName && organization.legalName !== organization.shortName ? <p className="doc-legal">{organization.legalName}</p> : null}
        {brandedInvitation ? <p className="doc-brand-tagline">Perempuan tani. Penggerak kemandirian.</p> : null}
        {organization.address ? <p className="doc-address">{organization.address}</p> : null}
      </div>
      {brandedInvitation ? <span aria-hidden="true" className="doc-brand-balance" /> : null}
    </header>
    {letter ? <>
      <p className="doc-date">{dateLabel(date)}</p>
      {eventTable([['Nomor', number || 'Belum ditetapkan'], ['Lampiran', value('lampiran') || '—'], ['Perihal', value('perihal') || generated.title]])}
      <div className="doc-addressee"><p>Yth.</p><p>{value('penerima') || value('tujuan') || 'Penerima belum diisi'}</p>{value('alamat_tujuan') ? <p>{value('alamat_tujuan')}</p> : null}</div>
    </> : <div className="doc-title"><p>{generated.documentHeading}</p><h2>{code === 'TPL-SK' ? value('tentang') || generated.title : generated.title}</h2><p className="doc-number">Nomor: {number || 'Belum ditetapkan'}</p></div>}
    <div className="doc-body">
      {code === 'TPL-UND' ? <>
        {paragraph('Dengan hormat,')}
        {paragraph(`Kami mengundang Bapak/Ibu untuk menghadiri ${value('nama_agenda')}, yang akan dilaksanakan pada:`)}
        {eventTable([['Tanggal', dateLabel(value('hari_tanggal'))], ['Waktu', value('waktu')], ['Tempat', value('tempat')]])}
        <section><h3>Agenda pembahasan</h3><ol className="doc-list">{lines(value('agenda_pembahasan')).map((line, index) => <li key={index}>{line}</li>)}</ol></section>
        {value('catatan') ? paragraph(value('catatan')) : null}
        {paragraph('Demikian undangan ini disampaikan. Atas perhatian dan kehadiran Bapak/Ibu, kami mengucapkan terima kasih.')}
      </> : code === 'TPL-KEL' ? <>
        {value('salam_pembuka') ? paragraph(value('salam_pembuka')) : null}
        {paragraph(value('isi_surat'))}
      </> : code === 'TPL-SPR' ? <>
        {paragraph('Dengan hormat,')}
        {paragraph(`Sehubungan dengan rencana kegiatan ${value('nama_kegiatan')}, kami mengajukan permohonan narasumber dengan rincian berikut:`)}
        {eventTable([['Tanggal', dateLabel(value('tanggal_kegiatan'))], ['Waktu', value('waktu')], ['Tempat', value('tempat')], ['Narasumber', value('narasumber')]])}
        <section><h3>Materi dan tujuan permohonan</h3>{paragraph(value('materi'))}</section>
        {eventTable([['Penanggung jawab', value('kontak_pic')]])}
        {paragraph('Atas perhatian dan kerja sama Bapak/Ibu, kami mengucapkan terima kasih.')}
      </> : code === 'TPL-SK' ? <>
        {eventTable([['Menimbang', value('menimbang')], ['Mengingat', value('mengingat')]])}
        <p className="doc-decision">MEMUTUSKAN</p>
        <section><h3>Menetapkan</h3>{paragraph(value('menetapkan'))}</section>
      </> : generated.groups.map((group, index) => {
        const bodyFields = group.fields.filter(field => !['penyusun', 'jabatan_penyusun', 'notulis', 'pimpinan_rapat'].includes(field.key));
        if (!bodyFields.length) return null;
        return <section className="doc-section" key={group.title}>
          <h3>{index + 1}. {group.title}</h3>
          {bodyFields.map(field => <div key={field.key} className="doc-entry">
            <h4>{field.label}</h4>{paragraph(field.type === 'date' ? dateLabel(field.value) : field.value)}
          </div>)}
        </section>;
      })}
    </div>
    {endorsement ? <footer className="doc-endorsement">
      {/* QR is generated locally, not fetched from a third-party service. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={endorsement.qr} width={112} height={112} alt="QR verifikasi pengesahan surat" />
      <div className="doc-endorsement-details">
        <p>Disahkan melalui akun organisasi oleh {endorsement.role}</p>
        <p className="doc-signer">{endorsement.name}</p>
        <p>{new Date(endorsement.signedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB · ID: {endorsement.id}</p>
        <p>Verifikasi: <a href={endorsement.url}>{endorsement.url}</a></p>
        <p>SHA-256 revisi sumber: {endorsement.hash}</p>
        <p>Bukan tanda tangan elektronik tersertifikasi atau bukti penerimaan surat.</p>
      </div>
    </footer> : <footer className="doc-signatures">
      {signatures.map(([role, name], index) => <div className="doc-signature" key={index}>
        {code === 'TPL-SK' ? <p>Ditetapkan di {value('ditetapkan_di') || 'Belum diisi'}</p> : null}
        {!letter || code === 'TPL-SK' ? <p>{dateLabel(date)}</p> : null}
        <p>{role}</p><div className="doc-signature-space" aria-label="Ruang tanda tangan manual" />
        <p className="doc-signer">{name || 'Nama belum diisi'}</p>
      </div>)}
    </footer>}
    <p className="doc-trace" style={endorsement ? { marginTop: "4mm" } : undefined}>{reference} · Revisi {revision} · {draft ? 'Draf untuk pemeriksaan' : 'Status register: final'} · {endorsement ? 'Pengesahan QR terikat revisi ini.' : 'Ruang tanda tangan bukan tanda tangan elektronik.'}
      {generated.source ? <span> · {generated.source.kind === "field_activity" ? "Kegiatan bidang" : generated.source.kind === "field_program" ? "Program bidang" : "Sumber operasional"}: {generated.source.reference || "Referensi internal"}</span> : null}
    </p>
  </article>;
}
