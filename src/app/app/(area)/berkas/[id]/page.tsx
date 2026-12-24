import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FilePreviewClient } from "@/components/file-preview-client";
import { Badge } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  documentClassLabel, fileAssetsHasDocumentCenterColumns,
} from "@/lib/dokumen-center";

export const metadata: Metadata = { title: "Pratinjau Berkas" };

interface FileRow {
  id: string;
  organization_id: string;
  uploaded_by: string | null;
  scope_kind: "organization" | "field" | "self";
  scope_ref: string | null;
  file_name: string;
  mime_type: string;
  status: "active" | "revoked";
  // Kolom migrasi 0133 — NULL bila belum terklasifikasi / belum diterapkan.
  document_class?: string | null;
  title?: string | null;
  description?: string | null;
}

export default async function FilePreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity("files:read");
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();

  const sql = getV9Sql();
  // Kompatibilitas penerapan: kolom klasifikasi (migrasi 0133) mungkin belum ada
  // di produksi sampai diterapkan dengan izin — mode lama tetap berjalan jujur.
  const documentColumnsReady = await fileAssetsHasDocumentCenterColumns(sql);
  const result = documentColumnsReady
    ? await sql`
    SELECT asset.id::text AS id, asset.organization_id::text AS organization_id,
      asset.uploaded_by::text AS uploaded_by, asset.scope_kind, asset.scope_ref,
      asset.file_name, asset.mime_type, asset.status,
      asset.document_class, asset.title, asset.description
    FROM v9.file_assets AS asset
    WHERE asset.id = ${id} AND asset.status = 'active'
      AND asset.organization_id = ${identity.organizationId}
    LIMIT 1
  `
    : await sql`
    SELECT asset.id::text AS id, asset.organization_id::text AS organization_id,
      asset.uploaded_by::text AS uploaded_by, asset.scope_kind, asset.scope_ref,
      asset.file_name, asset.mime_type, asset.status
    FROM v9.file_assets AS asset
    WHERE asset.id = ${id} AND asset.status = 'active'
      AND asset.organization_id = ${identity.organizationId}
    LIMIT 1
  `;
  const file = rowsFromResult<FileRow>(result)[0];
  if (!file) notFound();

  const allowed = can(identity, "files:manage") ||
    (file.scope_kind === "self" && file.uploaded_by === identity.userId) ||
    (file.scope_kind === "organization" && can(identity, "files:read")) ||
    (file.scope_kind === "field" && !!identity.field && identity.field === file.scope_ref);
  if (!allowed || !(file.mime_type === "application/pdf" || file.mime_type.startsWith("image/"))) notFound();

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

  return (
    <div className="space-y-3 pb-8">
      {documentColumnsReady ? (
        <header className="rounded-[14px] border border-line bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 break-words text-[14px] font-bold text-ink">{file.title || file.file_name}</h1>
            <Badge tone={file.document_class === "publik" ? "info" : file.document_class === "internal" ? "warning" : "neutral"}>
              {documentClassLabel(file.document_class)}
            </Badge>
          </div>
          {file.title && file.title !== file.file_name ? (
            <p className="mt-1 break-words text-[10.5px] text-muted2">Berkas: {file.file_name}</p>
          ) : null}
          {file.description ? <p className="mt-1 break-words text-[11px] leading-relaxed text-muted">{file.description}</p> : null}
          <p className="mt-1.5 text-[10px] text-muted2">Klasifikasi adalah label; hak akses berkas ini tetap ditegakkan server berdasarkan akun, organisasi, dan lingkupnya.</p>
        </header>
      ) : null}
      <FilePreviewClient fileId={file.id} fileName={file.file_name} />
    </div>
  );
}
