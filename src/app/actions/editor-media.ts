"use server";

import { getIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface EditorMediaItem {
  id: string;
  file_name: string;
  mime_type: string;
  bytes: number;
  created_at: string;
}

/**
 * Daftar media yang dapat dibuka akun ini untuk pustaka editor WYSIWYG.
 * kind="image" → gambar konten yang bisa disisipkan; kind="file" → berkas
 * lampiran. Aturan baca sama dengan modul Berkas (files:read + lingkup).
 */
export async function listEditorMedia(kind: "image" | "file"): Promise<EditorMediaItem[]> {
  const identity = await getIdentity();
  if (!identity || !can(identity, "files:read")) return [];

  try {
    const sql = getV9Sql();
    const kategori = kind === "image" ? "content-image" : "content-attachment";
    const hasil = kind === "image"
      ? await sql`
          SELECT id::text AS id, file_name, mime_type, bytes, created_at
          FROM v9.file_assets
          WHERE organization_id = ${identity.organizationId}
            AND status = 'active'
            AND category = 'content-image'
            AND mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
            AND (
              ${can(identity, "files:manage")}
              OR uploaded_by = ${identity.userId}
              OR scope_kind IN ('organization', 'field')
            )
          ORDER BY created_at DESC
          LIMIT 60
        `
      : await sql`
          SELECT id::text AS id, file_name, mime_type, bytes, created_at
          FROM v9.file_assets
          WHERE organization_id = ${identity.organizationId}
            AND status = 'active'
            AND category = ${kategori}
            AND (
              ${can(identity, "files:manage")}
              OR uploaded_by = ${identity.userId}
              OR scope_kind IN ('organization', 'field')
            )
          ORDER BY created_at DESC
          LIMIT 60
        `;
    return rowsFromResult<EditorMediaItem>(hasil);
  } catch {
    return [];
  }
}
