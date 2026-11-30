import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileEdit, LockKeyhole } from "lucide-react";
import { Badge, Card, Notice } from "@/components/ui";
import { SecretariatDocumentSheet } from "@/components/secretariat-document-sheet";
import { DocumentPrintButton, EndorseDocumentButton } from "@/components/secretariat-document-print-actions";
import { endorseSecretariatDocument } from "@/app/actions/document-endorsements";
import { canEndorseDocument, ENDORSEMENT_ROLE_LABELS } from "@/lib/document-endorsement-policy";
import { getDocumentEndorsement, documentEndorsementQr, documentVerificationUrl } from "@/lib/document-endorsements";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { formatDateID } from "@/lib/format";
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
  const identity = await requireIdentity("secretariat:read");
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

  if (document.visibility === "terbatas" &&
      !["platform_admin", "organization_admin", "chair", "secretary"].includes(identity.roleKey)) {
    notFound();
  }

  const generated = document.content_json;
  const canWrite = can(identity, "secretariat:documents:write");
  const maySign = document.visibility !== "publik" && canEndorseDocument(identity.roleKey, document.template_code, "routine");
  let endorsement;
  let endorsementUnavailable = false;
  let verificationOrigin = "";
  try {
    verificationOrigin = new URL(documentVerificationUrl("0".repeat(64))).origin;
    const receipts = rowsFromResult<{ verification_token: string }>(await sql`
      SELECT verification_token FROM v9.secretariat_document_endorsements
      WHERE document_id = ${document.id} AND organization_id = ${identity.organizationId}
      ORDER BY signed_at DESC LIMIT 1
    `);
    const receipt = receipts[0] ? await getDocumentEndorsement(receipts[0].verification_token) : null;
    if (receipt?.is_current && document.status === "final" && receipt.generation_id === document.generation_id &&
        receipt.revision_no === document.revision_no && document.finalized_at &&
        document.finalized_at === receipt.signed_at) endorsement = {
      name: receipt.signer_name, role: ENDORSEMENT_ROLE_LABELS[receipt.signer_role],
      signedAt: receipt.signed_at, id: receipt.id,
      qr: await documentEndorsementQr(receipt.verification_token),
      url: documentVerificationUrl(receipt.verification_token),
      hash: receipt.content_sha256.trim(),
    };
  } catch { endorsementUnavailable = true; }
  const notices: Record<string, string> = {
    endorsed: "Dokumen disahkan oleh akun pejabat berwenang. QR verifikasi disertakan pada hasil cetak.",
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
          {generated.distribution?.note ? <p className="whitespace-pre-wrap">{generated.distribution.note}</p> : null}
          <p className="text-xs text-muted">Rencana bukan bukti pengiriman atau izin membuka aplikasi. Generator tidak mengirim email/WhatsApp. Pengurus wajib memeriksa dasar penyerahan dan klasifikasi data sebelum menyerahkan salinan.</p>
        </div></Card>
      </div>
      {endorsementUnavailable ? <div className="mb-4 print:hidden"><Notice tone="danger" title="Pengesahan belum dapat diperiksa">Jangan menerbitkan salinan ini sebagai surat sah. Periksa migrasi 0045 dan koneksi verifikasi lalu muat ulang.</Notice></div> : null}
      {document.status === "final" && !endorsement ? <div className="mb-4 print:hidden"><Notice tone="warning" title="Belum ada pengesahan QR yang berlaku">Status final lama bukan pengesahan berbasis akun. Buat revisi draf dan ajukan kepada Ketua/Sekretaris yang berwenang.</Notice></div> : null}
      <SecretariatDocumentSheet content={generated} number={document.number} date={document.document_date}
        reference={document.reference_no} revision={document.revision_no} draft={!endorsement} endorsement={endorsement} />

      {document.status === "draft" ? (
        <Card className="mt-4 print:hidden"><div className="space-y-3 p-4">
          <h2 className="text-sm font-semibold">Pengesahan surat melalui akun pejabat</h2>
          <p className="text-xs leading-relaxed text-muted">Ketua dapat mengesahkan dokumen. Sekretaris hanya undangan dan surat keluar administratif rutin; keputusan, mandat, perjanjian, dan surat strategis harus oleh Ketua. Nomor resmi wajib diisi. Pengesahan generator tersedia untuk dokumen internal/terbatas; publikasi file website adalah proses terpisah. Pengesahan mengikat revisi yang sedang diperiksa, bukan tanda tangan tersertifikasi atau pengiriman otomatis.</p>
          {verificationOrigin ? <p className="text-xs text-muted">Domain verifikasi QR: {verificationOrigin}. Endpoint tersebut harus memakai database yang sama dengan aplikasi pengesahan.</p> : null}
          {maySign ? <form action={endorseSecretariatDocument} className="space-y-3">
            <input type="hidden" name="document_id" value={document.id} />
            <input type="hidden" name="generation_id" value={document.generation_id} />
            <input type="hidden" name="version" value={document.version} />
            <label className="block text-sm">Jenis kewenangan surat<select name="letter_kind" defaultValue={document.template_code === "TPL-UND" ? "routine" : "strategic"} className="sb-input mt-1 w-full">
              <option value="strategic">Strategis / keputusan / mandat / perjanjian — Ketua</option>
              {['TPL-UND', 'TPL-KEL'].includes(document.template_code) ? <option value="routine">Undangan / administrasi rutin — Ketua atau Sekretaris</option> : null}
            </select></label>
            <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" name="confirm" value="yes" required className="mt-1" /><span>Saya, {identity.name} ({ENDORSEMENT_ROLE_LABELS[identity.roleKey]}), telah memeriksa isi, nomor, penerima, dan klasifikasi surat ini; saya berwenang serta menyetujui pengesahan revisi {document.revision_no}.</span></label>
            <EndorseDocumentButton disabled={!document.number || endorsementUnavailable} />
          </form> : <p className="text-sm font-semibold">Minta Ketua atau Sekretaris yang berwenang membuka halaman ini dengan akunnya sendiri. Administrator tidak dapat menandatangani sebagai pejabat. Jika visibilitas publik, siapkan dahulu sebagai internal/terbatas; pengesahan generator tidak otomatis menerbitkan berkas di website.</p>}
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
