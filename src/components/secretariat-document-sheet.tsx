import { RichTextContent } from "@/components/rich-text-content";
import { looksLikeRichHtml, sanitizeRichHtml } from "@/lib/rich-text";
import type { GeneratedDocumentContent } from "@/lib/secretariat-templates";
import { documentFields, documentOrganization } from "@/lib/document-presentation";
import { formatDateID } from "@/lib/format";

export interface DocumentSheetChainEntry {
  role: "chair" | "secretary";
  roleLabel: string;
  stageLabel: string;
  name: string;
  signedAt: string;
  id: string;
}

export function SecretariatDocumentSheet({ content: generated, number, date, reference, revision, draft, signatories, endorsement }: {
  content: GeneratedDocumentContent; number: string | null; date: string;
  reference: string; revision: number; draft: boolean;
  signatories?: { compiler: string | null; approver: string | null };
  endorsement?: { qr: string; url: string; hash: string; chain: DocumentSheetChainEntry[] };
}) {
  const organization = documentOrganization(generated.organization);
  const fields = documentFields(generated);
  const value = (key: string) => fields.get(key) ?? '';
  const lines = (text: string) => (looksLikeRichHtml(text)
    ? sanitizeRichHtml(text).replace(/<\/(p|li|h2|h3|h4|blockquote)>/g, '\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')
    : text).split('\n').map(line => line.trim()).filter(Boolean);
  const dateLabel = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) ? formatDateID(text, 'long') : text;
  const code = generated.templateCode;
  const letter = ['TPL-UND', 'TPL-KEL', 'TPL-SPR'].includes(code);
  // Brand only the matching organization snapshot, never another tenant's invitation.
  const brandedSnapshot = [organization.shortName, organization.legalName].some(name =>
    ['srikandi buana', 'kelompok wanita tani srikandi buana'].includes((name || '').trim().replace(/\s+/g, ' ').toLowerCase()));
  const brandedInvitation = code === 'TPL-UND' && brandedSnapshot;
  const paragraph = (text: string) => <p className="doc-prose">{text}</p>;
  const prose = (text: string) => (text ? <RichTextContent flat value={text} className="doc-prose" /> : null);
  const eventTable = (rows: Array<[string, string]>) => <dl className="doc-facts">{rows.filter(([, text]) => text).map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>;
  const stamp = (text: string) => /^\d{4}-\d{2}-\d{2}/.test(text)
    ? `${dateLabel(text.slice(0, 10))} ${new Date(text).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).replace('.', ':')} WIB`
    : text;
  // Nama pejabat otomatis dari akun yang perannya diatur di Struktur organisasi → Peran akun.
  const compilerName = signatories?.compiler || '';
  const approverName = signatories?.approver || '';
  const chainEntry = (role: 'chair' | 'secretary') => endorsement?.chain.find(entry => entry.role === role);
  const compilerMark = chainEntry('secretary');
  const approverMark = chainEntry('chair');
  const signBlock = (caption: string, roleLabel: string, name: string, mark?: DocumentSheetChainEntry) => (
    <div className="doc-signature">
      {code === 'TPL-SK' && caption === 'Penanggung Jawab,' ? <p>Ditetapkan di {value('ditetapkan_di') || 'Belum diisi'}</p> : null}
      {!letter || code === 'TPL-SK' ? <p>{dateLabel(date)}</p> : null}
      <p>{caption}</p>
      <p>{roleLabel}</p>
      {mark ? (
        <div className="doc-digital-mark" aria-label={`Tanda tangan digital ${mark.name}`}>
          <strong>{mark.name}</strong>
          <span>Ditandatangani secara digital</span>
          <span>{stamp(mark.signedAt)}</span>
        </div>
      ) : (
        <>
          <div className="doc-signature-space" aria-label="Ruang tanda tangan digital" />
          <p className="doc-sign-name">{name || 'Nama belum ditetapkan'}</p>
        </>
      )}
      {!mark && name ? <p className="doc-sign-role-label">{roleLabel} — otomatis dari Peran akun</p> : null}
    </div>
  );
  return <article id="sb-generated-document-print" className="doc-sheet">
    {draft ? <p className="doc-draft">DRAF — BELUM DISAHKAN</p> : null}
    <header className={`doc-letterhead${brandedInvitation ? ' doc-letterhead-branded-accent' : ''}`}>
      {/* Brand only the matching organization snapshot, never another tenant. */}
      {brandedSnapshot ? <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="doc-logo-full" src="/brand/logo-srikandi-buana.png" width={1200} height={430} alt="Logo Srikandi Buana" />
      </> : null}
      <div className="doc-letterhead-identity">
        <p className="doc-kicker">Kelompok Wanita Tani</p>
        <h1>{organization.shortName || organization.legalName || 'Identitas organisasi belum tersedia'}</h1>
        {!brandedInvitation && organization.legalName && organization.legalName !== organization.shortName ? <p className="doc-legal">{organization.legalName}</p> : null}
        {brandedInvitation ? <p className="doc-brand-tagline">Perempuan tani. Penggerak kemandirian.</p> : null}
        {organization.address ? <p className="doc-address">{organization.address}</p> : null}
      </div>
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
        {value('catatan') ? prose(value('catatan')) : null}
        {paragraph('Demikian undangan ini disampaikan. Atas perhatian dan kehadiran Bapak/Ibu, kami mengucapkan terima kasih.')}
      </> : code === 'TPL-KEL' ? <>
        {value('salam_pembuka') ? prose(value('salam_pembuka')) : null}
        {prose(value('isi_surat'))}
      </> : code === 'TPL-SPR' ? <>
        {paragraph('Dengan hormat,')}
        {paragraph(`Sehubungan dengan rencana kegiatan ${value('nama_kegiatan')}, kami mengajukan permohonan narasumber dengan rincian berikut:`)}
        {eventTable([['Tanggal', dateLabel(value('tanggal_kegiatan'))], ['Waktu', value('waktu')], ['Tempat', value('tempat')], ['Narasumber', value('narasumber')]])}
        <section><h3>Materi dan tujuan permohonan</h3>{prose(value('materi'))}</section>
        {eventTable([['Penanggung jawab', value('kontak_pic')]])}
        {paragraph('Atas perhatian dan kerja sama Bapak/Ibu, kami mengucapkan terima kasih.')}
      </> : code === 'TPL-SK' ? <>
        {eventTable([['Menimbang', value('menimbang')], ['Mengingat', value('mengingat')]])}
        <p className="doc-decision">MEMUTUSKAN</p>
        <section><h3>Menetapkan</h3>{prose(value('menetapkan'))}</section>
      </> : generated.groups.map((group, index) => {
        const bodyFields = group.fields.filter(field => !['penyusun', 'jabatan_penyusun', 'notulis', 'pimpinan_rapat'].includes(field.key));
        if (!bodyFields.length) return null;
        return <section className="doc-section" key={group.title}>
          <h3>{index + 1}. {group.title}</h3>
          {bodyFields.map(field => <div key={field.key} className="doc-entry">
            <h4>{field.label}</h4>{field.type === 'date' ? paragraph(dateLabel(field.value)) : prose(field.value)}
          </div>)}
        </section>;
      })}
    </div>
    {/* Ruang tanda tangan digital ganda: Penyusun (Sekretaris) di kiri, Penanggung Jawab (Ketua) di kanan. */}
    <footer className="doc-signatures">
      {signBlock('Penyusun,', 'Sekretaris', compilerName, compilerMark)}
      {signBlock('Penanggung Jawab,', 'Ketua', approverName, approverMark)}
    </footer>
    {endorsement ? <div className="doc-endorsement">
      {/* QR is generated locally, not fetched from a third-party service. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={endorsement.qr} width={112} height={112} alt="QR verifikasi pengesahan surat" />
      <div className="doc-endorsement-details">
        {endorsement.chain.map(entry => <p key={entry.id}>
          <span className="doc-signer">{entry.name}</span> — {entry.roleLabel} ({entry.stageLabel}) · {stamp(entry.signedAt)} · ID: {entry.id}
        </p>)}
        <p>Verifikasi: <a href={endorsement.url}>{endorsement.url}</a></p>
        <p>SHA-256 revisi sumber: {endorsement.hash}</p>
        <p>Dokumen ini diterbitkan sebagai tanggapan resmi Sekretariat Srikandi Buana atas pengajuan anggota: disusun oleh Penyusun (Sekretaris) dan disahkan oleh Penanggung Jawab (Ketua) melalui akun organisasi. Pindai QR untuk memastikan keaslian dokumen ini.</p>
        <p>Bukan tanda tangan elektronik tersertifikasi atau bukti penerimaan surat.</p>
      </div>
    </div> : null}
    <p className="doc-trace" style={endorsement ? { marginTop: "4mm" } : undefined}>{reference} · Revisi {revision} · {draft ? 'Draf untuk pemeriksaan' : 'Status register: final'} · {endorsement ? 'Pengesahan QR terikat revisi ini.' : 'Dokumen sah setelah ditandatangani digital oleh Sekretaris (Penyusun) dan Ketua (Penanggung Jawab).'}
      {generated.source ? <span> · {generated.source.kind === "field_activity" ? "Kegiatan bidang" : generated.source.kind === "field_program" ? "Program bidang" : "Sumber operasional"}: {generated.source.reference || "Referensi internal"}</span> : null}
    </p>
  </article>;
}
