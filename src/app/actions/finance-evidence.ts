"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  MAX_FILE_BYTES,
  isAllowedFile,
  sha256Hex,
  storeFileBlob,
  uploadCloudinaryAsset,
  verifyFileSignature,
} from "@/lib/cloudinary-files";

function fail(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  const detail = reason instanceof Error ? reason.message : String(reason ?? "");
  console.warn(`[${area}] Unavailable`, errorType, detail);
}

function journalPath(result: string): string {
  return `/app/keuangan/jurnal?result=${result}`;
}

function mapEvidenceError(message: string): string {
  if (message.includes("posted journal")) return "evidence-journal-posted";
  if (message.includes("at most 30")) return "evidence-too-many";
  if (message.includes("same organization")) return "evidence-not-eligible";
  return "evidence-blocked";
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

const ALLOWED_EVIDENCE_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

/**
 * Melampirkan bukti transaksi (berkas Cloudinary atau tautan luar) pada
 * jurnal yang belum terposting. Bukti melekat pada jurnal dan dibekukan
 * begitu jurnal diposting (guard 0102).
 */
export async function attachFinanceJournalEvidence(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:write")) redirect("/app");

  const journalId = String(formData.get("journal_id") ?? "").trim();
  const label = normalize(String(formData.get("label") ?? ""));
  const mode = String(formData.get("mode") ?? "file");
  if (!journalId) redirect(journalPath("evidence-invalid"));
  if (label.length < 3 || label.length > 180) redirect(journalPath("evidence-invalid"));
  if (mode !== "file" && mode !== "link") redirect(journalPath("evidence-invalid"));

  try {
    const sql = getV9Sql();
    if (mode === "link") {
      const externalUrl = String(formData.get("external_url") ?? "").trim();
      if (!/^https?:\/\/\S+$/.test(externalUrl) || externalUrl.length > 500) {
        redirect(journalPath("evidence-invalid"));
      }
      const result = await sql`
        WITH inserted AS (
          INSERT INTO v9.finance_journal_evidence (
            organization_id, journal_id, external_url, label, created_by
          ) VALUES (
            ${identity.organizationId}::uuid, ${journalId}::uuid,
            ${externalUrl}, ${label}, ${identity.userId}::uuid
          )
          RETURNING id
        ),
        audit AS (
          INSERT INTO v9.audit_events (
            organization_id, actor_user_id, action, entity_type, entity_id, after_state
          )
          SELECT
            ${identity.organizationId}::uuid, ${identity.userId}::uuid,
            'finance_journal_evidence.attached', 'finance_journal_evidence',
            inserted.id::text,
            jsonb_build_object('journal_id', ${journalId}::text, 'kind', 'link', 'label', ${label}::text)
          FROM inserted
          RETURNING id
        )
        SELECT inserted.id::text AS id FROM inserted
        WHERE (SELECT count(*) FROM audit) = 1
      `;
      if (!rowsFromResult<{ id: string }>(result)[0]) redirect(journalPath("evidence-blocked"));
    } else {
      const submitted = formData.get("file");
      if (!(submitted instanceof File)) redirect(journalPath("evidence-invalid"));
      if (!isAllowedFile(submitted) || !ALLOWED_EVIDENCE_MIME.has(submitted.type) || submitted.size > MAX_FILE_BYTES) {
        redirect(journalPath("evidence-invalid"));
      }
      const bytes = await verifyFileSignature(submitted);
      const assetId = randomUUID();
      const extension = submitted.type === "image/png" ? "png"
        : submitted.type === "image/jpeg" ? "jpg"
        : submitted.type === "application/pdf" ? "pdf"
        : submitted.type === "image/webp" ? "webp"
        : submitted.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ? "xlsx"
        : "docx";
      const fileName = `bukti-${assetId.slice(0, 8)}.${extension}`;
      const cloudinary = await uploadCloudinaryAsset({
        bytes,
        fileName,
        mimeType: submitted.type,
        organizationId: identity.organizationId,
        assetId,
      });
      await sql`
        INSERT INTO v9.file_assets (
          id, organization_id, uploaded_by, category, scope_kind, scope_ref,
          file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
          cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
          cloudinary_version, cloudinary_format
        )
        VALUES (
          ${assetId}::uuid, ${identity.organizationId}::uuid, ${identity.userId}::uuid,
          'finance_evidence', 'organization', NULL,
          ${fileName}, ${submitted.type}, ${bytes.byteLength}, ${sha256Hex(bytes)},
          ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
          'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null}
        )
      `;
      if (cloudinary.asset_id === null) {
        await storeFileBlob(assetId, bytes);
      }
      const result = await sql`
        WITH inserted AS (
          INSERT INTO v9.finance_journal_evidence (
            organization_id, journal_id, file_asset_id, label, created_by
          ) VALUES (
            ${identity.organizationId}::uuid, ${journalId}::uuid,
            ${assetId}::uuid, ${label}, ${identity.userId}::uuid
          )
          RETURNING id
        ),
        audit AS (
          INSERT INTO v9.audit_events (
            organization_id, actor_user_id, action, entity_type, entity_id, after_state
          )
          SELECT
            ${identity.organizationId}::uuid, ${identity.userId}::uuid,
            'finance_journal_evidence.attached', 'finance_journal_evidence',
            inserted.id::text,
            jsonb_build_object('journal_id', ${journalId}::text, 'kind', 'file', 'label', ${label}::text)
          FROM inserted
          RETURNING id
        )
        SELECT inserted.id::text AS id FROM inserted
        WHERE (SELECT count(*) FROM audit) = 1
      `;
      if (!rowsFromResult<{ id: string }>(result)[0]) redirect(journalPath("evidence-blocked"));
    }
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-journal-evidence-attach", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    redirect(journalPath(mapEvidenceError(message)));
  }

  revalidatePath("/app/keuangan/jurnal");
  redirect(journalPath("evidence-attached"));
}

/**
 * Melepas bukti transaksi dari jurnal yang belum terposting.
 */
export async function removeFinanceJournalEvidence(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:write")) redirect("/app");

  const evidenceId = String(formData.get("evidence_id") ?? "").trim();
  if (!evidenceId) redirect(journalPath("evidence-invalid"));

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH removed AS (
        DELETE FROM v9.finance_journal_evidence AS evidence
        WHERE evidence.id = ${evidenceId}::uuid
          AND evidence.organization_id = ${identity.organizationId}::uuid
          AND (
            evidence.created_by = ${identity.userId}::uuid
            OR ${can(identity, "finance:journal:approve")}::boolean
          )
        RETURNING evidence.id, evidence.journal_id, evidence.label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid, ${identity.userId}::uuid,
          'finance_journal_evidence.removed', 'finance_journal_evidence',
          removed.id::text,
          jsonb_build_object('journal_id', removed.journal_id::text, 'label', removed.label)
        FROM removed
        RETURNING id
      )
      SELECT removed.id::text AS id FROM removed
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    if (!rowsFromResult<{ id: string }>(result)[0]) redirect(journalPath("evidence-not-eligible"));
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-journal-evidence-remove", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    redirect(journalPath(mapEvidenceError(message)));
  }

  revalidatePath("/app/keuangan/jurnal");
  redirect(journalPath("evidence-removed"));
}
