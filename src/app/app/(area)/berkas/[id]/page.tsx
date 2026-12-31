import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Download, FileText, ShieldCheck } from "lucide-react";
import { FilePreviewClient } from "@/components/file-preview-client";
import { DocumentRenameDialog } from "@/components/document-rename-dialog";
import { Badge } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  documentClassLabel, fileAssetsHasDocumentCenterColumns, fileAssetsHasReviewColumns,
  reviewStatusLabel,
} from "@/lib/dokumen-center";
import { mimeFormatLabel } from "@/lib/dokumen-filter";

export const metadata: Metadata = { title: "Detail Berkas" };

interface FileRow {
  id: string;
  organization_id: string;
  scope_kind: "organization" | "field" | "self";
  scope_ref: string | null;
  file_name: string;
  mime_type: string;
  status: "active" | "revoked";
  uploaded_by: string | null;
  size_bytes?: number;
  created_at?: string;
  // Kolom migrasi 0133 — NULL bila belum terklasifikasi / belum diterapkan.
  document_class?: string | null;
  title?: string | null;
  description?: string | null;
  publisher_label?: string | null;
}

function sizeLabel(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MiB` : `${Math.ceil(bytes / 1024)} KiB`;
}

export default async function FilePreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity("files:read");
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();

  const sql = getV9Sql();
  // Kompatibilitas penerapan: kolom klasifikasi (migrasi 0133) mungkin belum ada
  // di produksi sampai diterapkan dengan izin — mode lama tetap berjalan jujur.
  const documentColumnsReady = await fileAssetsHasDocumentCenterColumns(sql);
  const reviewColumnsReady = documentColumnsReady && await fileAssetsHasReviewColumns(sql);
  const result = documentColumnsReady
    ? await sql`
    SELECT asset.id::text AS id, asset.organization_id::text AS organization_id,
      asset.uploaded_by::text AS uploaded_by, asset.scope_kind, asset.scope_ref,
      asset.file_name, asset.mime_type, asset.status,
      asset.size_bytes::int AS size_bytes, asset.created_at::text AS created_at,
      asset.document_class, asset.title, asset.description, asset.publisher_label
    FROM v9.file_assets AS asset
    WHERE asset.id = ${id} AND asset.status = 'active'
      AND asset.organization_id = ${identity.organizationId}
    LIMIT 1
  `
    : await sql`
    SELECT asset.id::text AS id, asset.organization_id::text AS organization_id,
      asset.uploaded_by::text AS uploaded_by, asset.scope_kind, asset.scope_ref,
      asset.file_name, asset.mime_type, asset.status,
      asset.size_bytes::int AS size_bytes, asset.created_at::text AS created_at
    FROM v9.file_assets AS asset
    WHERE asset.id = ${id} AND asset.status = 'active'
      AND asset.organization_id = ${identity.organizationId}
    LIMIT 1
  `;
  const file = rowsFromResult<FileRow>(result)[0];
  if (!file) notFound();

  // Nama pengunggah (mandat §D "pemilik") — ringan, tanpa kolom baru.
  let namaPengunggah: string | null = null;
  if (file.uploaded_by) {
    const namaRow = rowsFromResult<{ name: string }>(await sql`
      SELECT COALESCE(person.full_name, account.email) AS name
      FROM v9.user_accounts AS account
      LEFT JOIN v9.people AS person ON person.id = account.person_id
      WHERE account.id::text = ${file.uploaded_by}
      LIMIT 1
    `)[0];
    namaPengunggah = namaRow?.name ?? null;
  }

  const allowed = can(identity, "files:manage") ||
    (file.scope_kind === "self" && file.uploaded_by === identity.userId) ||
    (file.scope_kind === "organization" && can(identity, "files:read")) ||
    (file.scope_kind === "field" && !!identity.field && identity.field === file.scope_ref);
  // Format apa pun tetap punya halaman detail. Hanya pratinjau inline yang
  // dibatasi; guard akses di atas TETAP menjadi satu-satunya gerbang berkas.
  if (!allowed) notFound();

  const linked = await sql`
    SELECT document.status, document.visibility, attachment.revision_no,
      (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest
        WHERE latest.document_id = attachment.document_id) AS latest_revision
    FROM v9.secretariat_document_files AS attachment
    INNER JOIN v9.secretariat_documents AS document ON document.id = attachment.document_id
    WHERE attachment.asset_id = ${id}
    LIMIT 1
  `;
  const linkedDocument = rowsFromResult<{ status: string; visibility: string; revision_no: number; latest_revision: number }>(linked)[0];
  if (linkedDocument && (linkedDocument.status !== "final" || linkedDocument.visibility !== "publik" || linkedDocument.revision_no !== linkedDocument.latest_revision)) notFound();

  let reviewStatus: string | null = null;
  if (reviewColumnsReady) {
    reviewStatus = rowsFromResult<{ review_status: string | null }>(await sql`
      SELECT asset.review_status
      FROM v9.file_assets AS asset
      WHERE asset.id = ${id} AND asset.organization_id = ${identity.organizationId}
        AND asset.status = 'active'
      LIMIT 1
    `)[0]?.review_status ?? null;
  }
  const previewSupported = file.mime_type === "application/pdf" || file.mime_type.startsWith("image/");
  const canRename = documentColumnsReady && can(identity, "files:share") &&
    (file.uploaded_by === identity.userId || can(identity, "files:manage"));

  return (
    <div className="space-y-4 pb-8">
      <Link href="/app/berkas" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[11px] font-semibold text-ink2 transition hover:border-[var(--sb-primary-300)] hover:bg-[var(--sb-primary-50)]">
        <ArrowLeft size={14} /> Kembali ke Pusat Berkas
      </Link>
      <header className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 break-words text-[16px] font-bold text-ink sm:text-[18px]">{file.title || file.file_name}</h1>
          {documentColumnsReady ? (
            <Badge tone={file.document_class === "publik" ? "info" : file.document_class === "internal" ? "warning" : "neutral"}>
              {documentClassLabel(file.document_class)}
            </Badge>
          ) : null}
          {reviewStatusLabel(reviewStatus) ? (
            <Badge tone={reviewStatus === "ditolak" ? "danger" : reviewStatus === "terbit" ? "success" : "warning"}>
              {reviewStatusLabel(reviewStatus)}
            </Badge>
          ) : null}
        </div>
        {file.title && file.title !== file.file_name ? (
          <p className="mt-1 break-words text-[10.5px] text-muted2">Berkas: {file.file_name}</p>
        ) : null}
        {file.description ? <p className="mt-2 break-words text-[11.5px] leading-relaxed text-muted">{file.description}</p> : null}
        <dl className="mt-3 grid gap-x-5 gap-y-2 text-[11px] text-muted2 sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="inline font-semibold text-ink2">Format:</dt> <dd className="inline">{mimeFormatLabel(file.mime_type)}</dd></div>
          {typeof file.size_bytes === "number" ? <div><dt className="inline font-semibold text-ink2">Ukuran:</dt> <dd className="inline">{sizeLabel(file.size_bytes)}</dd></div> : null}
          {file.created_at ? <div><dt className="inline font-semibold text-ink2">Tanggal:</dt> <dd className="inline">{new Date(file.created_at).toLocaleDateString("id-ID")} ({new Date(file.created_at).getFullYear()})</dd></div> : null}
          {namaPengunggah ? <div><dt className="inline font-semibold text-ink2">Pengunggah:</dt> <dd className="inline">{namaPengunggah}</dd></div> : null}
          {documentColumnsReady && file.publisher_label ? <div><dt className="inline font-semibold text-ink2">Penerbit:</dt> <dd className="inline">{file.publisher_label}</dd></div> : null}
          <div><dt className="inline font-semibold text-ink2">Akses:</dt> <dd className="inline">{file.scope_kind === "self" ? "Pribadi (pemilik akun)" : file.scope_kind === "field" ? "Bidang" : "Organisasi (sesuai hak)"}</dd></div>
        </dl>
        <p className="mt-3 text-[10.5px] leading-relaxed text-muted2">Klasifikasi adalah label; hak akses berkas ini tetap ditegakkan server berdasarkan akun, organisasi, dan lingkupnya. Riwayat versi menyusul (T5).</p>
        {!documentColumnsReady ? <p className="mt-1 text-[10px] text-muted2">Metadata klasifikasi dan review menunggu migrasi 0133/0134 diterapkan; metadata dasar dan unduhan tetap berjalan.</p> : null}
      </header>

      {canRename ? (
        <div className="flex justify-end">
          <DocumentRenameDialog fileId={file.id} fileName={file.file_name} currentTitle={file.title || file.file_name} />
        </div>
      ) : null}

      {previewSupported ? (
        <FilePreviewClient fileId={file.id} fileName={file.file_name} />
      ) : (
        <section className="rounded-[14px] border border-line bg-white p-5" aria-labelledby="preview-tidak-tersedia">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-[var(--sb-primary-50)] text-[var(--sb-primary)]"><FileText size={19} /></span>
            <div>
              <h2 id="preview-tidak-tersedia" className="text-[14px] font-bold text-ink">Pratinjau inline tidak tersedia untuk format ini</h2>
              <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted">
                Dokumen {mimeFormatLabel(file.mime_type)} tetap dapat dibuka metadata-nya dan diunduh sesuai hak akses.
                Tidak ada pratinjau palsu atau konversi format yang tidak diverifikasi.
              </p>
              <a href={`/api/files/${file.id}`} className="sb-btn sb-btn-primary mt-4">
                <Download size={14} /> Unduh {file.file_name}
              </a>
            </div>
          </div>
          <div className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-[10.5px] leading-relaxed text-muted2">
            <ShieldCheck size={14} className="mt-0.5 shrink-0" />
            <span>Permintaan unduhan tetap diperiksa oleh server pada organisasi, peran, dan lingkup berkas.</span>
          </div>
        </section>
      )}
    </div>
  );
}
