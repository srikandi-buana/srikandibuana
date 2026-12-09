"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { extractText, getDocumentProxy } from "unpdf";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { isLetterDate } from "@/lib/secretariat-letter-input";
import {
  parseSecretariatImport,
  validateImportUpload,
  IMPORT_MAX_FILE_BYTES,
  type SecretariatImportDraft,
} from "@/lib/secretariat-import";

const MEETING_TYPES = ["pengurus", "bidang", "anggota"] as const;

export interface ImportAnalysis {
  ok: boolean;
  draft?: SecretariatImportDraft;
  fileName?: string;
  sha256?: string;
  error?: string;
}

async function readImportFile(formData: FormData): Promise<{ bytes: Buffer; fileName: string; mimeType: string } | { error: string }> {
  const entry = formData.get("file");
  if (!(entry instanceof File)) return { error: "Berkas PDF belum dipilih." };
  const bytes = Buffer.from(await entry.arrayBuffer());
  const meta = { fileName: entry.name, mimeType: entry.type || "application/pdf", sizeBytes: bytes.length };
  const invalid = validateImportUpload(meta);
  if (invalid) return { error: invalid };
  return { bytes, fileName: meta.fileName.trim(), mimeType: "application/pdf" };
}

export async function analyzeSecretariatImport(formData: FormData): Promise<ImportAnalysis> {
  await requireIdentity("secretariat:read");
  const upload = await readImportFile(formData);
  if ("error" in upload) return { ok: false, error: upload.error };
  try {
    const pdf = await getDocumentProxy(new Uint8Array(upload.bytes));
    const extracted = await extractText(pdf, { mergePages: true });
    const draft = parseSecretariatImport(extracted.text);
    return {
      ok: true,
      draft,
      fileName: upload.fileName,
      sha256: createHash("sha256").update(upload.bytes).digest("hex"),
    };
  } catch {
    return { ok: false, error: "Teks dokumen tidak dapat dibaca. Pastikan berkas PDF tidak rusak atau berupa hasil pindai gambar." };
  }
}

function clean(value: FormDataEntryValue | null, max: number): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

export async function registerImportedLetterWithFile(formData: FormData): Promise<void> {
  const identity = await requireIdentity("secretariat:letters:write");
  const number = clean(formData.get("number"), 100);
  const subject = clean(formData.get("subject"), 300);
  const counterpart = clean(formData.get("counterpart"), 200);
  const letterDate = clean(formData.get("letter_date"), 10);
  const assignee = clean(formData.get("assignee"), 120);
  const meetingTitle = clean(formData.get("meeting_title"), 300);
  const meetingDate = clean(formData.get("meeting_date"), 10);
  const timeLabel = clean(formData.get("time_label"), 80);
  const location = clean(formData.get("location"), 300);
  const meetingDescription = clean(formData.get("meeting_description"), 4000);
  const meetingType = clean(formData.get("meeting_type"), 20);
  const documentTitle = clean(formData.get("document_title"), 300);
  const documentDescription = clean(formData.get("document_description"), 4000);
  const upload = await readImportFile(formData);

  if ("error" in upload) redirect(`/app/sekretariat/impor?result=invalid&message=${encodeURIComponent(upload.error)}`);
  if (
    subject.length < 3 || counterpart.length < 2 || assignee.length < 2 ||
    number.includes("\n") || (letterDate && !isLetterDate(letterDate)) ||
    (meetingDate && !isLetterDate(meetingDate))
  ) {
    redirect("/app/sekretariat/impor?result=invalid");
  }
  if (meetingTitle && meetingDate && !MEETING_TYPES.includes(meetingType as (typeof MEETING_TYPES)[number])) {
    redirect("/app/sekretariat/impor?result=invalid");
  }
  if (documentTitle.length < 3) redirect("/app/sekretariat/impor?result=invalid");

  let created = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH organization AS (
        SELECT id, timezone
        FROM v9.organizations
        WHERE id = ${identity.organizationId}
          AND status = 'active'
        LIMIT 1
      ),
      letter AS (
        INSERT INTO v9.secretariat_letters (
          organization_id, direction, number, subject, counterpart, letter_date,
          status, assignee_label, created_by, updated_by
        )
        SELECT
          organization.id, 'keluar', NULLIF(${number}, ''), ${subject}, ${counterpart},
          COALESCE(NULLIF(${letterDate}, '')::date, (now() AT TIME ZONE organization.timezone)::date),
          'baru', ${assignee}, ${identity.userId}, ${identity.userId}
        FROM organization
        RETURNING id, reference_no, organization_id, direction, number, subject, counterpart, status, letter_date
      ),
      letter_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          letter.organization_id, ${identity.userId}, 'secretariat_letter.registered', 'secretariat_letter', letter.id::text,
          jsonb_build_object('reference_no', letter.reference_no, 'direction', letter.direction, 'number', letter.number, 'subject', letter.subject, 'counterpart', letter.counterpart, 'status', letter.status, 'letter_date', letter.letter_date)
        FROM letter
        RETURNING id
      ),
      meeting AS (
        INSERT INTO v9.secretariat_meetings (
          organization_id, title, meeting_type, meeting_date, time_label, location,
          description, unit_id, open_to_public, created_by, updated_by
        )
        SELECT
          organization.id, ${meetingTitle}, ${meetingType}, NULLIF(${meetingDate}, '')::date,
          NULLIF(${timeLabel}, ''), NULLIF(${location}, ''), NULLIF(${meetingDescription}, ''),
          NULL, false, ${identity.userId}, ${identity.userId}
        FROM organization
        WHERE NULLIF(${meetingDate}, '') IS NOT NULL
          AND btrim(${meetingTitle}) <> ''
        RETURNING id, reference_no, organization_id, title, meeting_date, status
      ),
      draft_minutes AS (
        INSERT INTO v9.secretariat_minutes (meeting_id, revision_no, status, prepared_by, prepared_by_label)
        SELECT meeting.id, 1, 'draft', ${identity.userId}, ${identity.name}
        FROM meeting
        RETURNING id
      ),
      meeting_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          meeting.organization_id, ${identity.userId}, 'secretariat_meeting.created', 'secretariat_meeting', meeting.id::text,
          jsonb_build_object('reference_no', meeting.reference_no, 'title', meeting.title, 'meeting_date', meeting.meeting_date, 'status', meeting.status)
        FROM meeting
        RETURNING id
      ),
      document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date, owner_label, visibility,
          status, description, created_by, updated_by, source_letter_id
        )
        SELECT
          organization.id, NULLIF(${number}, ''), ${documentTitle}, 'Surat',
          COALESCE(NULLIF(${letterDate}, '')::date, NULLIF(${meetingDate}, '')::date, (now() AT TIME ZONE organization.timezone)::date),
          'Sekretariat', 'internal', 'draft', NULLIF(${documentDescription}, ''),
          ${identity.userId}, ${identity.userId}, letter.id
        FROM organization
        INNER JOIN letter ON true
        RETURNING id, reference_no, organization_id, title, number, status, visibility
      ),
      file AS (
        INSERT INTO v9.secretariat_document_files (
          document_id, revision_no, file_name, mime_type, size_bytes, sha256,
          file_data, asset_id, uploaded_by
        )
        SELECT
          document.id, 1, ${upload.fileName}, ${upload.mimeType},
          octet_length(${upload.bytes}), encode(sha256(${upload.bytes}), 'hex'),
          ${upload.bytes}, NULL, ${identity.userId}
        FROM document
        RETURNING id
      ),
      document_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          document.organization_id, ${identity.userId}, 'secretariat_document.registered', 'secretariat_document', document.id::text,
          jsonb_build_object('reference_no', document.reference_no, 'title', document.title, 'number', document.number, 'status', document.status, 'visibility', document.visibility, 'file_attached', true)
        FROM document
        RETURNING id
      )
      SELECT letter.reference_no AS letter_ref
      FROM letter
      INNER JOIN letter_audit ON true
    `;
    created = rowsFromResult<{ letter_ref: string }>(result).length === 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown import error";
    console.error("[secretariat-import] Letter registration failed:", message);
    if (message.toLowerCase().includes("unique")) redirect("/app/sekretariat/impor?result=duplicate");
    redirect("/app/sekretariat/impor?result=error");
  }

  if (!created) redirect("/app/sekretariat/impor?result=error");
  revalidatePath("/app/sekretariat/surat");
  revalidatePath("/app/sekretariat/rapat");
  revalidatePath("/app/sekretariat/dokumen");
  revalidatePath("/app/sekretariat/ekspedisi");
  redirect("/app/sekretariat/surat?result=created");
}

export async function registerImportedMeetingWithFile(formData: FormData): Promise<void> {
  const identity = await requireIdentity("secretariat:meetings:write");
  const meetingTitle = clean(formData.get("meeting_title"), 300);
  const meetingDate = clean(formData.get("meeting_date"), 10);
  const timeLabel = clean(formData.get("time_label"), 80);
  const location = clean(formData.get("location"), 300);
  const meetingDescription = clean(formData.get("meeting_description"), 4000);
  const meetingType = clean(formData.get("meeting_type"), 20);
  const documentTitle = clean(formData.get("document_title"), 300);
  const documentDescription = clean(formData.get("document_description"), 4000);
  const upload = await readImportFile(formData);

  if ("error" in upload) redirect(`/app/sekretariat/impor?result=invalid&message=${encodeURIComponent(upload.error)}`);
  if (
    meetingTitle.length < 3 || !MEETING_TYPES.includes(meetingType as (typeof MEETING_TYPES)[number]) ||
    !isLetterDate(meetingDate) || documentTitle.length < 3
  ) {
    redirect("/app/sekretariat/impor?result=invalid");
  }

  let created = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH organization AS (
        SELECT id, timezone
        FROM v9.organizations
        WHERE id = ${identity.organizationId}
          AND status = 'active'
        LIMIT 1
      ),
      meeting AS (
        INSERT INTO v9.secretariat_meetings (
          organization_id, title, meeting_type, meeting_date, time_label, location,
          description, unit_id, open_to_public, created_by, updated_by
        )
        SELECT
          organization.id, ${meetingTitle}, ${meetingType}, ${meetingDate}::date,
          NULLIF(${timeLabel}, ''), NULLIF(${location}, ''), NULLIF(${meetingDescription}, ''),
          NULL, false, ${identity.userId}, ${identity.userId}
        FROM organization
        RETURNING id, reference_no, organization_id, title, meeting_date, status
      ),
      draft_minutes AS (
        INSERT INTO v9.secretariat_minutes (meeting_id, revision_no, status, prepared_by, prepared_by_label)
        SELECT meeting.id, 1, 'draft', ${identity.userId}, ${identity.name}
        FROM meeting
        RETURNING id
      ),
      meeting_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          meeting.organization_id, ${identity.userId}, 'secretariat_meeting.created', 'secretariat_meeting', meeting.id::text,
          jsonb_build_object('reference_no', meeting.reference_no, 'title', meeting.title, 'meeting_date', meeting.meeting_date, 'status', meeting.status)
        FROM meeting
        RETURNING id
      ),
      document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date, owner_label, visibility,
          status, description, created_by, updated_by, source_meeting_id
        )
        SELECT
          organization.id, NULL, ${documentTitle}, 'Publikasi', ${meetingDate}::date,
          'Sekretariat', 'internal', 'draft', NULLIF(${documentDescription}, ''),
          ${identity.userId}, ${identity.userId}, meeting.id
        FROM organization
        INNER JOIN meeting ON true
        RETURNING id, reference_no, organization_id, title, number, status, visibility
      ),
      file AS (
        INSERT INTO v9.secretariat_document_files (
          document_id, revision_no, file_name, mime_type, size_bytes, sha256,
          file_data, asset_id, uploaded_by
        )
        SELECT
          document.id, 1, ${upload.fileName}, ${upload.mimeType},
          octet_length(${upload.bytes}), encode(sha256(${upload.bytes}), 'hex'),
          ${upload.bytes}, NULL, ${identity.userId}
        FROM document
        RETURNING id
      ),
      document_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          document.organization_id, ${identity.userId}, 'secretariat_document.registered', 'secretariat_document', document.id::text,
          jsonb_build_object('reference_no', document.reference_no, 'title', document.title, 'number', document.number, 'status', document.status, 'visibility', document.visibility, 'file_attached', true)
        FROM document
        RETURNING id
      )
      SELECT meeting.reference_no AS meeting_ref
      FROM meeting
      INNER JOIN draft_minutes ON true
      INNER JOIN meeting_audit ON true
    `;
    created = rowsFromResult<{ meeting_ref: string }>(result).length === 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown import error";
    console.error("[secretariat-import] Meeting registration failed:", message);
    redirect("/app/sekretariat/impor?result=error");
  }

  if (!created) redirect("/app/sekretariat/impor?result=error");
  revalidatePath("/app/sekretariat/rapat");
  revalidatePath("/app/sekretariat/dokumen");
  revalidatePath("/app/sekretariat/notulen");
  redirect("/app/sekretariat/rapat?result=created");
}
