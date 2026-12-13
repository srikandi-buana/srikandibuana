import { RichTextContent } from "@/components/rich-text-content";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileEdit, LockKeyhole } from "lucide-react";
import { Badge, Card, Notice } from "@/components/ui";
import { SecretariatDocumentSheet, type DocumentSheetChainEntry } from "@/components/secretariat-document-sheet";
import { DocumentPrintButton, EndorseDocumentButton } from "@/components/secretariat-document-print-actions";
import { endorseSecretariatDocument } from "@/app/actions/document-endorsements";
import {
  getActiveSigningRoles,
  getDocumentEndorsementChain,
  getDocumentSignatories,
  documentEndorsementQr,
  documentVerificationUrl,
  type DocumentEndorsementChainEntry,
} from "@/lib/document-endorsements";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import type { GeneratedDocumentContent } from "@/lib/secretariat-templates";

export const metadata = { title: "Dokumen Hasil Generator" };

interface GeneratedDocumentRow {
  id: string;
  generation_id: string;
  version: string;
  finalized_at: string | null;
  reference_no: string;
  number: string | null;
  title: string;
  document_date: string;
  owner_label: string;
  visibility: "publik" | "internal" | "terbatas";
  status: "draft" | "final";
  template_code: string;
  template_name: string;
  revision_no: number;
  content_json: GeneratedDocumentContent;
  has_file: boolean;
}

export default async function SecretariatGeneratedDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ result?: string }>;
}) {
  const identity = await requireIdentity();
  const { id } = await params;
  const search = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const sql = getV9Sql();
  const result = await sql`
    SELECT
      document.id::text AS id,
      document.reference_no,
      document.updated_at::text AS version,
      document.finalized_at::text AS finalized_at,
      generation.id::text AS generation_id,
      document.number,
      document.title,
      document.document_date::text AS document_date,
      document.owner_label,
      document.visibility,
      document.status,
      generation.template_code,
      generation.content_json->>'templateName' AS template_name,
      generation.revision_no,
      generation.content_json,
      EXISTS (
        SELECT 1 FROM v9.secretariat_document_files AS file
        WHERE file.document_id = document.id
      ) AS has_file
    FROM v9.secretariat_documents AS document
    INNER JOIN LATERAL (
      SELECT id, template_code, content_json, revision_no
      FROM v9.secretariat_document_generations
      WHERE document_id = document.id
      ORDER BY revision_no DESC
      LIMIT 1
    ) AS generation ON true
    WHERE document.id = ${id}
      AND document.organization_id = ${identity.organizationId}
      AND document.status <> 'arsip'
    LIMIT 1
  `;
  const document = rowsFromResult<GeneratedDocumentRow>(result)[0];
  if (!document) notFound();

  // Hak akses: pemegang secretariat:read seperti biasa; selain itu, anggota
  // bidang yang memiliki relasi izin eksplisit dengan dokumen ini (tautan
  // v9.field_document_links atau sumber source_field_* yang terstruktur).
  const bolehSecretariat = can(identity, "secretariat:read");
  let bolehRelasiBidang = false;
  if (!bolehSecretariat && identity.field) {
    const akses = await sql`
      SELECT EXISTS (
        SELECT 1 FROM v9.secretariat_documents AS dokumen
        LEFT JOIN v9.field_activities AS kegiatan
          ON kegiatan.id = dokumen.source_field_activity_id
        LEFT JOIN v9.field_programs AS program
          ON program.id = dokumen.source_field_program_id
        WHERE dokumen.id = ${id}::uuid
          AND (
            dokumen.source_field_key = ${identity.field}
            OR kegiatan.field_key = ${identity.field}
            OR program.field_key = ${identity.field}
            OR EXISTS (
              SELECT 1 FROM v9.field_document_links AS taut
              WHERE taut.document_id = dokumen.id
                AND taut.field_key = ${identity.field}
                AND taut.organization_id = ${identity.organizationId}
            )
          )
      ) AS ok
    `;
    bolehRelasiBidang = Boolean(rowsFromResult<{ ok: boolean }>(akses)[0]?.ok);
  }
  if (!bolehSecretariat && !bolehRelasiBidang) notFound();

  if (document.visibility === "terbatas" &&
      !bolehRelasiBidang &&
      !["super_admin", "platform_admin", "organization_admin", "chair", "secretary"].includes(identity.roleKey)) {
    notFound();
  }

  const generated = document.content_json;
  const canWrite = can(identity, "secretariat:documents:write");
  // Nama pejabat & wewenang menandatangani dari akun yang perannya diatur di
  // Struktur organisasi → Peran akun. Izin administratif tidak memberi wewenang ini.
  const [signatories, activeSigningRoles] = await Promise.all([
    getDocumentSignatories(identity.organizationId),
    getActiveSigningRoles(identity.organizationId, identity.userId),
  ]);
  const letterKind = ["TPL-UND", "TPL-KEL"].includes(document.template_code) ? "routine" : "strategic";
  const toSheetEntry = (entry: DocumentEndorsementChainEntry): DocumentSheetChainEntry => ({
    role: entry.signer_role,
    roleLabel: entry.signer_role_label,
    stageLabel: entry.stage_label,
    name: entry.signer_name,
    signedAt: entry.signed_at,
    id: entry.id,
  });
  let endorsement;
  let endorsementUnavailable = false;
  let verificationOrigin = "";
  let compilerEntry: DocumentEndorsementChainEntry | undefined;
  let approverEntry: DocumentEndorsementChainEntry | undefined;
  try {
    verificationOrigin = new URL(documentVerificationUrl("0".repeat(64))).origin;
    const { chain } = await getDocumentEndorsementChain(document.id);
    compilerEntry = chain.find((entry) => entry.signer_role === "secretary" && entry.generation_id === document.generation_id);
    approverEntry = chain.find((entry) => entry.signer_role === "chair" && entry.generation_id === document.generation_id);
    const receipts = rowsFromResult<{ verification_token: string; content_sha256: string }>(await sql`
      SELECT verification_token, content_sha256 FROM v9.secretariat_document_endorsements
      WHERE document_id = ${document.id} AND organization_id = ${identity.organizationId}
      ORDER BY signed_at DESC LIMIT 1
    `);
    if (receipts[0] && document.status === "final" && approverEntry?.is_current &&
        approverEntry.generation_id === document.generation_id &&
        approverEntry.revision_no === document.revision_no && document.finalized_at &&
        document.finalized_at === approverEntry.signed_at) endorsement = {
      qr: await documentEndorsementQr(receipts[0].verification_token),
      url: documentVerificationUrl(receipts[0].verification_token),
      hash: receipts[0].content_sha256.trim(),
      chain: chain.filter((entry) => entry.is_current).map(toSheetEntry),
    };
  } catch { endorsementUnavailable = true; }
  const maySignCompiler = document.visibility !== "publik" && document.status === "draft" &&
    activeSigningRoles.includes("secretary") && !compilerEntry && !endorsementUnavailable;
  const maySignApprover = document.visibility !== "publik" && document.status === "draft" &&
    activeSigningRoles.includes("chair") && Boolean(compilerEntry) && !approverEntry && !endorsementUnavailable;
  const notices: Record<string, string> = {
    endorsed: "Dokumen disahkan oleh akun pejabat berwenang. QR verifikasi disertakan pada hasil cetak.",
    "signed-compiler": "Tanda tangan Penyusun (Sekretaris) tercatat. Selanjutnya Ketua mengesahkan sebagai Penanggung Jawab.",
    created: "Draf hasil generator berhasil dibuat dan disimpan pada Register Dokumen.",
    revised: "Revisi isi tersimpan sebagai versi baru. Dokumen kembali ke status draf untuk pemeriksaan ulang.",
  };

  return (
    <div className="mx-auto max-w-[1000px] pb-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/app/sekretariat/dokumen" className="sb-btn sb-btn-outline">
          <ArrowLeft size={14} /> Kembali ke register
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {canWrite && document.visibility !== "publik" ? (
            <Link
              href={`/app/sekretariat/template/${document.template_code}?document_id=${document.id}`}
              className="sb-btn sb-btn-outline"
            >
              <FileEdit size={14} /> Buat revisi
            </Link>
          ) : null}
          <DocumentPrintButton />
        </div>
      </div>

      {search?.result && notices[search.result] ? (
        <div className="mb-4 print:hidden">
          <Notice tone="success" title="Register dokumen">{notices[search.result]}</Notice>
        </div>
      ) : null}

      {document.status === "draft" ? (
        <div className="mb-4 print:hidden">
          <Notice tone="warning" title="Draf — belum menjadi dokumen final">
            Periksa isi, nomor resmi, tanggal, kewenangan penandatangan, dan bukti pendukung sebelum finalisasi.
            Draf ini belum boleh diperlakukan sebagai keputusan atau surat resmi yang telah disahkan.
          </Notice>
        </div>
      ) : null}

      <div className="mb-4 grid gap-4 print:hidden sm:grid-cols-2">
        <Card><div className="space-y-2 p-4 text-sm">
          <h2 className="font-semibold">Lokasi hasil & akses aplikasi</h2>
          <p><strong>Tersimpan:</strong> Register Dokumen Sekretariat · {document.reference_no} · revisi {document.revision_no}.</p>
          <p><strong>Akses:</strong> {document.visibility === "terbatas" ? "Akun organisasi yang sama dengan izin Sekretariat dan role Administrator Platform/Organisasi, Ketua, atau Sekretaris." : "Akun organisasi yang sama dengan izin baca Sekretariat. Bukan seluruh anggota atau mitra."}</p>
          <p><strong>PDF:</strong> gunakan Cetak / Simpan PDF lalu pilih tujuan pada dialog browser. File PDF tidak otomatis tersimpan ke Cloudinary atau dikirim ke penerima.</p>
          {generated.source ? <p className="text-xs text-muted">Sumber operasional: {generated.source.reference ?? "Referensi internal"}</p> : null}
        </div></Card>
        <Card><div className="space-y-2 p-4 text-sm">
          <h2 className="font-semibold">Rencana penerima & penyerahan</h2>
          <p className="whitespace-pre-wrap"><strong>Penerima yang dicatat:</strong> {generated.distribution?.recipients || "Belum tercatat pada revisi lama; buat revisi untuk melengkapi."}</p>
          <p><strong>Penanganan:</strong> {generated.distribution?.channel === "manual" ? "Penyerahan manual setelah pemeriksaan dan pengesahan." : "Pemeriksaan internal; belum untuk dikirim."}</p>
          {generated.distribution?.note ? <RichTextContent value={generated.distribution.note} /> : null}
          <p className="text-xs text-muted">Rencana bukan bukti pengiriman atau izin membuka aplikasi. Generator tidak mengirim email/WhatsApp. Pengurus wajib memeriksa dasar penyerahan dan klasifikasi data sebelum menyerahkan salinan.</p>
        </div></Card>
      </div>
      {endorsementUnavailable ? <div className="mb-4 print:hidden"><Notice tone="danger" title="Pengesahan belum dapat diperiksa">Jangan menerbitkan salinan ini sebagai surat sah. Periksa migrasi 0045 dan koneksi verifikasi lalu muat ulang.</Notice></div> : null}
      {document.status === "final" && !endorsement ? <div className="mb-4 print:hidden"><Notice tone="warning" title="Belum ada pengesahan QR yang berlaku">Status final lama bukan pengesahan berbasis akun. Buat revisi draf lalu lengkapi tanda tangan digital Penyusun (Sekretaris) dan Penanggung Jawab (Ketua).</Notice></div> : null}
      <SecretariatDocumentSheet content={generated} number={document.number} date={document.document_date}
        reference={document.reference_no} revision={document.revision_no} draft={!endorsement}
        signatories={signatories} endorsement={endorsement} />

      {document.status === "draft" ? (
        <Card className="mt-4 print:hidden"><div className="space-y-4 p-4">
          <div>
            <h2 className="text-sm font-semibold">Pengesahan digital dua tahap</h2>
            <p className="text-xs leading-relaxed text-muted">Setiap dokumen resmi ditandatangani berurutan: <strong>1) Sekretaris sebagai Penyusun</strong>, lalu <strong>2) Ketua sebagai Penanggung Jawab</strong> sekaligus menerbitkan QR verifikasi. Nama pada ruang tanda tangan terisi otomatis dari akun yang perannya diatur melalui Struktur organisasi → Peran akun. Ketika anggota mengajukan kebutuhan surat/dokumen, tanggapan resmi diterbitkan melalui alur ini; QR pada hasil cetak menjadi bukti alur yang terverifikasi.</p>
            {verificationOrigin ? <p className="mt-1 text-xs text-muted">Domain verifikasi QR: {verificationOrigin}. Endpoint tersebut harus memakai database yang sama dengan aplikasi pengesahan.</p> : null}
          </div>

          <div className="rounded-xl border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">1. Penyusun — Sekretaris {signatories.compiler ? `· ${signatories.compiler}` : ""}</p>
              {compilerEntry ? <Badge tone="success">Ditandatangani {compilerEntry.signer_name}</Badge> : null}
            </div>
            {maySignCompiler ? <form action={endorseSecretariatDocument} className="mt-3 space-y-3">
              <input type="hidden" name="document_id" value={document.id} />
              <input type="hidden" name="generation_id" value={document.generation_id} />
              <input type="hidden" name="version" value={document.version} />
              <input type="hidden" name="letter_kind" value={letterKind} />
              <input type="hidden" name="stage" value="penyusun" />
              <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" name="confirm" value="yes" required className="mt-1" /><span>Saya, {identity.name}, telah memeriksa isi, nomor, penerima, dan klasifikasi surat ini; saya berwenang sebagai Sekretaris (Penyusun) dan menyetujui penandatanganan revisi {document.revision_no}.</span></label>
              <EndorseDocumentButton disabled={!document.number} label="Tanda tangani sebagai Penyusun" pendingLabel="Menandatangani…" />
            </form> : !compilerEntry ? <p className="mt-2 text-xs leading-relaxed text-muted">Tahap ini hanya dapat dilakukan oleh akun yang memegang peran Sekretaris. Atur melalui Struktur organisasi → Peran akun.</p> : null}
          </div>

          <div className="rounded-xl border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">2. Penanggung Jawab — Ketua {signatories.approver ? `· ${signatories.approver}` : ""}</p>
              {approverEntry ? <Badge tone="success">Disahkan {approverEntry.signer_name}</Badge> : null}
            </div>
            {maySignApprover ? <form action={endorseSecretariatDocument} className="mt-3 space-y-3">
              <input type="hidden" name="document_id" value={document.id} />
              <input type="hidden" name="generation_id" value={document.generation_id} />
              <input type="hidden" name="version" value={document.version} />
              <input type="hidden" name="letter_kind" value={letterKind} />
              <input type="hidden" name="stage" value="penanggung_jawab" />
              <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" name="confirm" value="yes" required className="mt-1" /><span>Saya, {identity.name}, telah memeriksa isi, nomor, penerima, dan klasifikasi surat ini; saya berwenang sebagai Ketua (Penanggung Jawab), menyetujui pengesahan revisi {document.revision_no}, dan menerbitkan QR verifikasi.</span></label>
              <EndorseDocumentButton disabled={!document.number || !compilerEntry} label="Sahkan sebagai Penanggung Jawab & buat QR" />
            </form> : !approverEntry ? <p className="mt-2 text-xs leading-relaxed text-muted">{compilerEntry ? "Tahap ini hanya dapat dilakukan oleh akun yang memegang peran Ketua." : "Menunggu tanda tangan Penyusun (Sekretaris) pada tahap 1."}</p> : null}
          </div>

          {!activeSigningRoles.length ? <p className="text-sm font-semibold">Belum ada peran Ketua/Sekretaris pada akun Anda. Administrator tidak dapat menandatangani sebagai pejabat — atur akun pejabat melalui Struktur organisasi → Peran akun. Jika visibilitas publik, siapkan dahulu sebagai internal/terbatas; pengesahan generator tidak otomatis menerbitkan berkas di website.</p> : null}
        </div></Card>
      ) : null}

      {document.visibility === "terbatas" ? (
        <div className="mt-4 print:hidden">
          <Notice tone="warning" title="Dokumen terbatas">
            <LockKeyhole size={13} className="mr-1 inline" /> Dokumen ini memerlukan izin Sekretariat pada organisasi yang sama serta role Ketua, Administrator Platform/Organisasi, atau Sekretaris. Nama penerima tidak memberikan akses otomatis.
          </Notice>
        </div>
      ) : null}
    </div>
  );
}
