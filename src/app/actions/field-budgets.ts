"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import type { AppIdentity } from "@/lib/identity";
import { FIELDS_BY_SLUG } from "@/config/fields";

/**
 * Anggaran formal & realisasi bidang — Blueprint seksi "Anggaran & Realisasi".
 *
 * Tautan anggaran↔bidang dibuat eksplisit lewat v9.field_budget_links
 * (bukan derivasi teks penanggung jawab), dan pemetaan baris anggaran ke
 * program bidang dicatat di v9.field_budget_line_programs. Realisasi tidak
 * pernah ditulis dari sini — angka realisasi selalu diturunkan dari jurnal
 * yang sudah diposting pada modul Keuangan.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(fieldSlug: string, result: string): never {
  redirect(`/app/bidang/${fieldSlug}/anggaran?result=${result}`);
}

function bolehKelola(identity: AppIdentity, fieldSlug: string): boolean {
  return (
    can(identity, `field:${fieldSlug}:budget:write`) || can(identity, "finance:budget:write")
  );
}

export async function tautkanAnggaranBidang(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldSlug = String(formData.get("field_slug") ?? "").trim();
  const field = FIELDS_BY_SLUG[fieldSlug];
  if (!field) redirect("/app");
  if (!bolehKelola(identity, fieldSlug)) redirect("/app");

  const budgetId = String(formData.get("budget_id") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  if (!UUID.test(budgetId) || note.length > 500) fail(fieldSlug, "invalid");

  const sql = getV9Sql();
  const anggaran = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM v9.finance_budgets
    WHERE id = ${budgetId}::uuid
      AND organization_id = ${identity.organizationId}
    LIMIT 1
  `);
  if (!anggaran.length) fail(fieldSlug, "budget-not-found");

  const rows = rowsFromResult<{ id: string }>(await sql`
    WITH inserted AS (
      INSERT INTO v9.field_budget_links (organization_id, field_key, budget_id, note, created_by)
      VALUES (${identity.organizationId}, ${field.slug}, ${budgetId}::uuid, ${note}, ${identity.userId})
      ON CONFLICT (organization_id, field_key, budget_id) DO NOTHING
      RETURNING id
    ),
    audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      SELECT ${identity.organizationId}, ${identity.userId}, 'field_budget_link.created',
        'field_budget_link', inserted.id::text,
        jsonb_build_object('field_key', ${field.slug}::text, 'budget_id', ${budgetId}::text, 'catatan', ${note}::text)
      FROM inserted
      RETURNING id
    )
    SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
  `);
  if (!rows.length) fail(fieldSlug, "duplicate");

  revalidatePath(`/app/bidang/${fieldSlug}/anggaran`);
  redirect(`/app/bidang/${fieldSlug}/anggaran?result=linked`);
}

export async function lepasTautanAnggaranBidang(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldSlug = String(formData.get("field_slug") ?? "").trim();
  const field = FIELDS_BY_SLUG[fieldSlug];
  if (!field) redirect("/app");
  if (!bolehKelola(identity, fieldSlug)) redirect("/app");

  const linkId = String(formData.get("link_id") ?? "").trim();
  if (!UUID.test(linkId)) fail(fieldSlug, "invalid");

  const sql = getV9Sql();
  const rows = rowsFromResult<{ id: string }>(await sql`
    WITH removed AS (
      DELETE FROM v9.field_budget_links
      WHERE id = ${linkId}::uuid
        AND organization_id = ${identity.organizationId}
        AND field_key = ${field.slug}
      RETURNING id, budget_id::text AS budget_id, note
    ),
    audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      SELECT ${identity.organizationId}, ${identity.userId}, 'field_budget_link.removed',
        'field_budget_link', removed.id::text,
        jsonb_build_object('field_key', ${field.slug}::text, 'budget_id', removed.budget_id, 'catatan', removed.note)
      FROM removed
      RETURNING id
    )
    SELECT removed.id::text AS id FROM removed JOIN audit ON true
  `);
  if (!rows.length) fail(fieldSlug, "stale");

  revalidatePath(`/app/bidang/${fieldSlug}/anggaran`);
  redirect(`/app/bidang/${fieldSlug}/anggaran?result=unlinked`);
}

export async function simpanPetaanBarisProgram(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const fieldSlug = String(formData.get("field_slug") ?? "").trim();
  const field = FIELDS_BY_SLUG[fieldSlug];
  if (!field) redirect("/app");
  if (!bolehKelola(identity, fieldSlug)) redirect("/app");

  const lineId = String(formData.get("budget_line_id") ?? "").trim();
  const programId = String(formData.get("program_id") ?? "").trim();
  if (!UUID.test(lineId) || (programId !== "" && !UUID.test(programId))) fail(fieldSlug, "invalid");

  const sql = getV9Sql();
  // Baris hanya dapat dipetakan bila anggarannya ditautkan ke bidang ini.
  const baris = rowsFromResult<{ id: string }>(await sql`
    SELECT line.id
    FROM v9.finance_budget_lines AS line
    INNER JOIN v9.field_budget_links AS taut
      ON taut.budget_id = line.budget_id
      AND taut.organization_id = line.organization_id
      AND taut.field_key = ${field.slug}
    WHERE line.id = ${lineId}::uuid
      AND line.organization_id = ${identity.organizationId}
    LIMIT 1
  `);
  if (!baris.length) fail(fieldSlug, "stale");

  if (programId === "") {
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH removed AS (
        DELETE FROM v9.field_budget_line_programs
        WHERE budget_line_id = ${lineId}::uuid
          AND organization_id = ${identity.organizationId}
        RETURNING id, field_program_id::text AS field_program_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'field_budget_line_program.unmapped',
          'field_budget_line_program', removed.id::text,
          jsonb_build_object('field_key', ${field.slug}::text, 'budget_line_id', ${lineId}::text, 'field_program_id', removed.field_program_id)
        FROM removed
        RETURNING id
      )
      SELECT removed.id::text AS id FROM removed JOIN audit ON true
    `);
    if (!rows.length) fail(fieldSlug, "stale");
    revalidatePath(`/app/bidang/${fieldSlug}/anggaran`);
    redirect(`/app/bidang/${fieldSlug}/anggaran?result=unmapped`);
  }

  const program = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM v9.field_programs
    WHERE id = ${programId}::uuid
      AND organization_id = ${identity.organizationId}
      AND field_key = ${field.slug}
    LIMIT 1
  `);
  if (!program.length) fail(fieldSlug, "invalid");

  const rows = rowsFromResult<{ id: string }>(await sql`
    WITH removed AS (
      DELETE FROM v9.field_budget_line_programs
      WHERE budget_line_id = ${lineId}::uuid
        AND organization_id = ${identity.organizationId}
      RETURNING id
    ),
    inserted AS (
      INSERT INTO v9.field_budget_line_programs (organization_id, budget_line_id, field_program_id, created_by)
      VALUES (${identity.organizationId}, ${lineId}::uuid, ${programId}::uuid, ${identity.userId})
      RETURNING id
    ),
    audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      SELECT ${identity.organizationId}, ${identity.userId}, 'field_budget_line_program.mapped',
        'field_budget_line_program', inserted.id::text,
        jsonb_build_object('field_key', ${field.slug}::text, 'budget_line_id', ${lineId}::text, 'field_program_id', ${programId}::text)
      FROM inserted
      RETURNING id
    )
    SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
  `);
  if (!rows.length) fail(fieldSlug, "stale");

  revalidatePath(`/app/bidang/${fieldSlug}/anggaran`);
  redirect(`/app/bidang/${fieldSlug}/anggaran?result=mapped`);
}
