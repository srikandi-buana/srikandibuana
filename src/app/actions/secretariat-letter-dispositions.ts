"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

import { isLetterDate } from "@/lib/secretariat-letter-input";

const DISPOSITION_STATUSES = ["menunggu", "dikerjakan", "selesai"] as const;
type DispositionStatus = (typeof DISPOSITION_STATUSES)[number];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function resultUrl(result: string): string {
  return `/app/sekretariat/surat?result=${result}`;
}

function afterWrite(): void {
  revalidatePath("/app/sekretariat/surat");
  revalidatePath("/app/sekretariat/ekspedisi");
  revalidatePath("/app/sekretariat/arsip");
  revalidatePath("/app/sekretariat");
}

/**
 * Mendisposisikan surat ke satu pihak: menyimpan tujuan, instruksi, dan
 * tenggat waktu sebagai nomor disposisi berikutnya pada surat tersebut.
 */
export async function disposeSecretariatLetter(formData: FormData): Promise<void> {
  const identity = await requireIdentity("secretariat:letters:write");
  const letterId = String(formData.get("letter_id") ?? "").trim();
  const assignedLabel = String(formData.get("assigned_label") ?? "").trim();
  const instruction = String(formData.get("instruction") ?? "").trim();
  const dueDate = String(formData.get("due_date") ?? "").trim();

  if (!UUID_RE.test(letterId)) redirect(resultUrl("disposition-invalid"));
  if (assignedLabel.length < 2 || assignedLabel.length > 160) redirect(resultUrl("disposition-invalid"));
  if (instruction.length < 2 || instruction.length > 4000) redirect(resultUrl("disposition-invalid"));
  if (dueDate && !isLetterDate(dueDate)) redirect(resultUrl("disposition-invalid"));

  let created = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH target AS (
        SELECT id
        FROM v9.secretariat_letters
        WHERE id = ${letterId}
          AND organization_id = ${identity.organizationId}
        FOR UPDATE
      ),
      inserted AS (
        INSERT INTO v9.secretariat_letter_dispositions (
          organization_id,
          letter_id,
          disposition_no,
          assigned_label,
          instruction,
          due_date,
          status,
          disposed_by
        )
        SELECT
          ${identity.organizationId},
          target.id,
          (
            SELECT COALESCE(max(existing.disposition_no), 0) + 1
            FROM v9.secretariat_letter_dispositions AS existing
            WHERE existing.letter_id = target.id
          ),
          ${assignedLabel},
          ${instruction},
          NULLIF(${dueDate}, '')::date,
          'menunggu',
          ${identity.userId}
        FROM target
        RETURNING id, letter_id, disposition_no, organization_id, assigned_label, instruction, due_date, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id,
          actor_user_id,
          action,
          entity_type,
          entity_id,
          after_state
        )
        SELECT
          inserted.organization_id,
          ${identity.userId},
          'secretariat_letter.disposed',
          'secretariat_letter_disposition',
          inserted.id::text,
          jsonb_build_object(
            'letter_id', inserted.letter_id::text,
            'disposition_no', inserted.disposition_no,
            'assigned_label', inserted.assigned_label,
            'instruction', inserted.instruction,
            'due_date', inserted.due_date::text,
            'status', inserted.status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id
      FROM inserted
      INNER JOIN audit ON true
    `;

    const rows = Array.isArray(result) ? result : (result as unknown as { rows: unknown[] }).rows;
    created = Boolean(rows?.length);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown disposition error";
    console.error("[secretariat-letter] Disposition failed:", message);
    redirect(resultUrl("disposition-error"));
  }

  if (!created) {
    redirect(resultUrl("disposition-unavailable"));
  }

  afterWrite();
  redirect(resultUrl("disposition-created"));
}

/**
 * Memajukan status disposisi: menunggu → dikerjakan → selesai. Pada
 * penyelesaian, pencatat penyelesaian disimpan bersama catatan tindak lanjut.
 */
export async function progressSecretariatLetterDisposition(formData: FormData): Promise<void> {
  const identity = await requireIdentity("secretariat:letters:write");
  const id = String(formData.get("id") ?? "").trim();
  const next = String(formData.get("next") ?? "").trim() as DispositionStatus;
  const notes = String(formData.get("notes") ?? "").trim();

  if (!UUID_RE.test(id)) redirect(resultUrl("disposition-invalid"));
  if (!DISPOSITION_STATUSES.includes(next) || next === "menunggu") redirect(resultUrl("disposition-invalid"));
  if (notes.length > 2000) redirect(resultUrl("disposition-invalid"));

  let rows: unknown[] = [];
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH target AS (
        SELECT id, status
        FROM v9.secretariat_letter_dispositions
        WHERE id = ${id}
          AND organization_id = ${identity.organizationId}
        FOR UPDATE
      ),
      allowed_transition AS (
        SELECT id
        FROM target
        WHERE (status = 'menunggu' AND ${next} = 'dikerjakan')
           OR (status = 'dikerjakan' AND ${next} = 'selesai')
      ),
      updated AS (
        UPDATE v9.secretariat_letter_dispositions AS disposition
        SET
          status = ${next},
          notes = CASE
            WHEN ${notes} = '' THEN disposition.notes
            ELSE ${notes}
          END,
          completed_by = CASE WHEN ${next} = 'selesai' THEN ${identity.userId}::uuid ELSE NULL END,
          completed_at = CASE WHEN ${next} = 'selesai' THEN now() ELSE NULL END
        FROM allowed_transition
        WHERE disposition.id = allowed_transition.id
        RETURNING disposition.id, disposition.letter_id, disposition.organization_id, disposition.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id,
          actor_user_id,
          action,
          entity_type,
          entity_id,
          after_state
        )
        SELECT
          updated.organization_id,
          ${identity.userId},
          'secretariat_letter_disposition.status.' || updated.status,
          'secretariat_letter_disposition',
          updated.id::text,
          jsonb_build_object('letter_id', updated.letter_id::text, 'status', updated.status)
        FROM updated
        RETURNING id
      )
      SELECT updated.id
      FROM updated
      INNER JOIN audit ON true
    `;

    rows = Array.isArray(result) ? result : (result as unknown as { rows: unknown[] }).rows;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown disposition progress error";
    console.error("[secretariat-letter] Disposition progress failed:", message);
    redirect(resultUrl("disposition-error"));
  }

  if (!rows?.length) {
    redirect(resultUrl("disposition-transition"));
  }

  afterWrite();
  redirect(resultUrl("disposition-updated"));
}
