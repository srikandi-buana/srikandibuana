"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

const CARD_STAGES = ["prospek", "dihubungi", "mendaftar", "diterima", "ditolak"] as const;
type CardStage = (typeof CARD_STAGES)[number];

const ACTIVE_STAGES: CardStage[] = ["prospek", "dihubungi", "mendaftar"];
const CARD_SOURCES = ["warga", "anggota-lama", "website", "media-sosial", "kegiatan", "lainnya"] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function resultUrl(result: string): string {
  return `/app/sekretariat/rekrutmen?result=${result}`;
}

function afterWrite(): void {
  revalidatePath("/app/sekretariat/rekrutmen");
  revalidatePath("/app/sekretariat/verifikasi");
  revalidatePath("/app/sekretariat");
}

/**
 * Membuat kartu calon anggota di papan rekrutmen — manual, atau menautkan
 * formulir minat (membership_interests) yang belum memiliki kartu.
 */
export async function createRecruitmentCard(formData: FormData): Promise<void> {
  const identity = await requireIdentity("secretariat:members:write");
  const candidateName = String(formData.get("candidate_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const source = String(formData.get("source") ?? "").trim();
  const interestId = String(formData.get("interest_id") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (candidateName.length < 3 || candidateName.length > 160) redirect(resultUrl("recruitment-invalid"));
  if (phone.length < 8 || phone.length > 40) redirect(resultUrl("recruitment-invalid"));
  if (!(CARD_SOURCES as readonly string[]).includes(source)) redirect(resultUrl("recruitment-invalid"));
  if (interestId && !UUID_RE.test(interestId)) redirect(resultUrl("recruitment-invalid"));
  if (notes.length > 2000) redirect(resultUrl("recruitment-invalid"));

  let created = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH target_interest AS (
        SELECT id
        FROM v9.membership_interests
        WHERE id = NULLIF(${interestId}, '')::uuid
      ),
      inserted AS (
        INSERT INTO v9.member_recruitment_cards (
          organization_id,
          candidate_name,
          phone,
          source,
          interest_id,
          notes,
          created_by
        )
        SELECT
          ${identity.organizationId}::uuid,
          ${candidateName},
          ${phone},
          ${source},
          target_interest.id,
          NULLIF(${notes}, ''),
          ${identity.userId}::uuid
        FROM target_interest
        UNION ALL
        SELECT
          ${identity.organizationId}::uuid,
          ${candidateName},
          ${phone},
          ${source},
          NULL::uuid,
          NULLIF(${notes}, ''),
          ${identity.userId}::uuid
        WHERE ${interestId} = ''
        RETURNING id, reference_no, organization_id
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
          'member_recruitment.created',
          'member_recruitment_card',
          inserted.id::text,
          jsonb_build_object('reference_no', inserted.reference_no)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;

    const rows = Array.isArray(result) ? result : (result as unknown as { rows: unknown[] }).rows;
    created = Boolean(rows?.length);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown recruitment error";
    console.error("[member-recruitment] Create failed:", message);
    if (message.toLowerCase().includes("unique")) redirect(resultUrl("recruitment-duplicate"));
    redirect(resultUrl("recruitment-error"));
  }

  if (!created) {
    redirect(resultUrl("recruitment-unavailable"));
  }

  afterWrite();
  redirect(resultUrl("recruitment-created"));
}

/**
 * Memindahkan kartu antar tahap rekrutmen. Tahap aktif (prospek/dihubungi/
 * mendaftar) bebas berpindah satu sama lain; diterima/ditolak bersifat final
 * dan tidak dapat ditinggalkan. Setiap perpindahan tercatat sebagai pembaruan.
 */
export async function moveRecruitmentCard(formData: FormData): Promise<void> {
  const identity = await requireIdentity("secretariat:members:write");
  const id = String(formData.get("id") ?? "").trim();
  const next = String(formData.get("next") ?? "").trim() as CardStage;
  const note = String(formData.get("note") ?? "").trim();

  if (!UUID_RE.test(id)) redirect(resultUrl("recruitment-invalid"));
  if (!(CARD_STAGES as readonly string[]).includes(next)) redirect(resultUrl("recruitment-invalid"));
  if (note.length > 2000) redirect(resultUrl("recruitment-invalid"));

  let rows: unknown[] = [];
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH target AS (
        SELECT id, stage, organization_id
        FROM v9.member_recruitment_cards
        WHERE id = ${id}
          AND organization_id = ${identity.organizationId}
        FOR UPDATE
      ),
      allowed_transition AS (
        SELECT id
        FROM target
        WHERE stage IN ('prospek', 'dihubungi', 'mendaftar')
          AND ${next} IN ('prospek', 'dihubungi', 'mendaftar', 'diterima', 'ditolak')
          AND stage <> ${next}
      ),
      updated AS (
        UPDATE v9.member_recruitment_cards AS card
        SET
          stage = ${next},
          moved_at = now()
        FROM allowed_transition
        WHERE card.id = allowed_transition.id
        RETURNING card.id, card.reference_no, card.organization_id, card.stage
      ),
      logged AS (
        INSERT INTO v9.member_recruitment_updates (
          organization_id,
          card_id,
          note,
          stage_after,
          created_by
        )
        SELECT
          updated.organization_id,
          updated.id,
          CASE
            WHEN ${note} <> '' THEN ${note}
            ELSE 'Tahap menjadi ' || updated.stage
          END,
          updated.stage,
          ${identity.userId}
        FROM updated
        RETURNING id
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
          'member_recruitment.stage.' || updated.stage,
          'member_recruitment_card',
          updated.id::text,
          jsonb_build_object('reference_no', updated.reference_no, 'stage', updated.stage)
        FROM updated
        RETURNING id
      )
      SELECT updated.id
      FROM updated
      INNER JOIN logged ON true
      INNER JOIN audit ON true
    `;

    rows = Array.isArray(result) ? result : (result as unknown as { rows: unknown[] }).rows;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown recruitment move error";
    console.error("[member-recruitment] Move failed:", message);
    redirect(resultUrl("recruitment-error"));
  }

  if (!rows?.length) {
    redirect(resultUrl("recruitment-transition"));
  }

  afterWrite();
  redirect(resultUrl("recruitment-moved"));
}

/**
 * Menambahkan catatan tindak lanjut pada kartu tanpa mengubah tahap.
 */
export async function addRecruitmentNote(formData: FormData): Promise<void> {
  const identity = await requireIdentity("secretariat:members:write");
  const id = String(formData.get("id") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();

  if (!UUID_RE.test(id)) redirect(resultUrl("recruitment-invalid"));
  if (note.length < 2 || note.length > 2000) redirect(resultUrl("recruitment-invalid"));

  let rows: unknown[] = [];
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH target AS (
        SELECT id, organization_id
        FROM v9.member_recruitment_cards
        WHERE id = ${id}
          AND organization_id = ${identity.organizationId}
      ),
      logged AS (
        INSERT INTO v9.member_recruitment_updates (
          organization_id,
          card_id,
          note,
          stage_after,
          created_by
        )
        SELECT
          target.organization_id,
          target.id,
          ${note},
          NULL,
          ${identity.userId}
        FROM target
        RETURNING id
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
          target.organization_id,
          ${identity.userId},
          'member_recruitment.note',
          'member_recruitment_card',
          target.id::text,
          jsonb_build_object('note', ${note}::text)
        FROM target
        INNER JOIN logged ON true
        RETURNING id
      )
      SELECT logged.id
      FROM logged
      INNER JOIN audit ON true
    `;

    rows = Array.isArray(result) ? result : (result as unknown as { rows: unknown[] }).rows;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown recruitment note error";
    console.error("[member-recruitment] Note failed:", message);
    redirect(resultUrl("recruitment-error"));
  }

  if (!rows?.length) {
    redirect(resultUrl("recruitment-unavailable"));
  }

  afterWrite();
  redirect(resultUrl("recruitment-note-added"));
}
