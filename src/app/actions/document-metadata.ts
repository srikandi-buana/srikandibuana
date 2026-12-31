"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { fileAssetsHasDocumentCenterColumns } from "@/lib/dokumen-center";
import { normalizeDocumentTitle } from "@/lib/dokumen-metadata";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function gagal(result: string): never {
  redirect(`/app/berkas?result=${result}`);
}

/**
 * Ubah JUDUL metadata dokumen, bukan nama/isi berkas.
 *
 * Izin tidak diperlebar: pemilik harus memegang `files:share` (seperti aksi
 * berbagi yang sudah ada), sedangkan pengelola memakai `files:manage` yang
 * sama dengan guard berkas. Semua perubahan dicatat sebelum/sesudah.
 */
export async function renameDocumentMetadata(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fileId = String(formData.get("fileId") ?? "");
  const title = normalizeDocumentTitle(formData.get("title"));
  if (!UUID.test(fileId) || !title) gagal("invalid");
  if (!can(identity, "files:share")) gagal("forbidden");

  const sql = getV9Sql();
  if (!await fileAssetsHasDocumentCenterColumns(sql)) gagal("migration");

  const changed = rowsFromResult<{ id: string; title: string }>(await sql`
    WITH before_update AS (
      SELECT asset.title
      FROM v9.file_assets AS asset
      WHERE asset.id = ${fileId}::uuid
        AND asset.organization_id = ${identity.organizationId}
        AND asset.status = 'active'
    ),
    changed AS (
      UPDATE v9.file_assets AS asset
      SET title = ${title}
      WHERE asset.id = ${fileId}::uuid
        AND asset.organization_id = ${identity.organizationId}
        AND asset.status = 'active'
        AND asset.title IS NOT DISTINCT FROM (
          SELECT title FROM before_update
        )
        AND (
          asset.uploaded_by = ${identity.userId}
          OR ${can(identity, "files:manage")}
        )
        AND NOT EXISTS (
          SELECT 1 FROM v9.secretariat_document_files AS file
          INNER JOIN v9.secretariat_documents AS document ON document.id = file.document_id
          WHERE file.asset_id = asset.id
            AND (
              document.status <> 'final'
              OR document.visibility <> 'publik'
              OR file.revision_no <> (
                SELECT max(latest.revision_no)
                FROM v9.secretariat_document_files AS latest
                WHERE latest.document_id = file.document_id
              )
            )
        )
      RETURNING asset.id, asset.title
    ),
    audit AS (
      INSERT INTO v9.audit_events (
        organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
      )
      SELECT ${identity.organizationId}, ${identity.userId}, 'file.renamed',
        'file_asset', changed.id::text,
        jsonb_build_object('title', (SELECT title FROM before_update)),
        jsonb_build_object('title', changed.title)
      FROM changed
      RETURNING id
    )
    SELECT changed.id::text AS id, changed.title
    FROM changed INNER JOIN audit ON true
  `);
  if (!changed.length) gagal("stale");

  revalidatePath("/app/berkas");
  revalidatePath(`/app/berkas/${fileId}`);
  redirect("/app/berkas?result=renamed");
}
