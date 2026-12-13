"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";

/**
 * Relasi dokumen bidang — Blueprint "Dokumen & Bukti".
 *
 * Tautan dokumen↔bidang hanya dibuat lewat relasi izin eksplisit ini
 * (v9.field_document_links), bukan derivasi teks pemilik. Pembuat tautan
 * harus memegang kewenangan bidang (field:<slug>:documents:write) atau
 * kewenangan dokumen (documents:link); setiap tautan dan hapus tautan
 * dicatat di v9.audit_events.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(fieldSlug: string, result: string): never {
  redirect(`/app/bidang/${fieldSlug}/dokumen?result=${result}`);
}

export async function tautkanDokumenBidang(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldSlug = String(formData.get("field_slug") ?? "").trim();
  const field = FIELDS_BY_SLUG[fieldSlug];
  if (!field) redirect("/app");
  const bolehTaut =
    can(identity, `field:${fieldSlug}:documents:write`) || can(identity, "documents:link");
  if (!bolehTaut) redirect("/app");

  const documentId = String(formData.get("document_id") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  if (!UUID.test(documentId) || note.length > 500) fail(fieldSlug, "invalid");

  const sql = getV9Sql();
  const dokumen = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM v9.secretariat_documents
    WHERE id = ${documentId}::uuid
      AND organization_id = ${identity.organizationId}
      AND status <> 'arsip'
    LIMIT 1
  `);
  if (!dokumen.length) fail(fieldSlug, "doc-not-found");

  const rows = rowsFromResult<{ id: string }>(await sql`
    WITH inserted AS (
      INSERT INTO v9.field_document_links (organization_id, field_key, document_id, note, created_by)
      VALUES (${identity.organizationId}, ${field.slug}, ${documentId}::uuid, ${note}, ${identity.userId})
      ON CONFLICT (organization_id, field_key, document_id) DO NOTHING
      RETURNING id
    ),
    audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      SELECT ${identity.organizationId}, ${identity.userId}, 'field_document_link.created',
        'field_document_link', inserted.id::text,
        jsonb_build_object('field_key', ${field.slug}::text, 'document_id', ${documentId}::text, 'catatan', ${note}::text)
      FROM inserted
      RETURNING id
    )
    SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
  `);
  if (!rows.length) fail(fieldSlug, "duplicate");

  revalidatePath(`/app/bidang/${fieldSlug}/dokumen`);
  redirect(`/app/bidang/${fieldSlug}/dokumen?result=linked`);
}

export async function lepasTautanDokumenBidang(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldSlug = String(formData.get("field_slug") ?? "").trim();
  const field = FIELDS_BY_SLUG[fieldSlug];
  if (!field) redirect("/app");
  const bolehTaut =
    can(identity, `field:${fieldSlug}:documents:write`) || can(identity, "documents:link");
  if (!bolehTaut) redirect("/app");

  const linkId = String(formData.get("link_id") ?? "").trim();
  if (!UUID.test(linkId)) fail(fieldSlug, "invalid");

  const sql = getV9Sql();
  const rows = rowsFromResult<{ id: string }>(await sql`
    WITH removed AS (
      DELETE FROM v9.field_document_links
      WHERE id = ${linkId}::uuid
        AND organization_id = ${identity.organizationId}
        AND field_key = ${field.slug}
      RETURNING id, document_id::text AS document_id, note
    ),
    audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      SELECT ${identity.organizationId}, ${identity.userId}, 'field_document_link.removed',
        'field_document_link', removed.id::text,
        jsonb_build_object('field_key', ${field.slug}::text, 'document_id', removed.document_id, 'catatan', removed.note)
      FROM removed
      RETURNING id
    )
    SELECT removed.id::text AS id FROM removed JOIN audit ON true
  `);
  if (!rows.length) fail(fieldSlug, "stale");

  revalidatePath(`/app/bidang/${fieldSlug}/dokumen`);
  redirect(`/app/bidang/${fieldSlug}/dokumen?result=unlinked`);
}
