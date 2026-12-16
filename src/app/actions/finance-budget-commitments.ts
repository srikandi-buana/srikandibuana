"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";

type MutationRow = { id: string; reference_no: string };

function fail(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  const detail = reason instanceof Error ? reason.message : String(reason ?? "");
  console.warn(`[${area}] Unavailable`, errorType, detail);
}

function anggaranPath(result: string): string {
  return `/app/keuangan/anggaran?result=${result}`;
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function validAmount(value: number): boolean {
  return Number.isFinite(value) && value > 0 && Math.round(value * 100) === value * 100 && value <= 9999999999999999;
}

function mapCommitmentError(message: string): string {
  if (message.includes("exceeds the available amount")) return "commitment-exceeds";
  if (message.includes("require an approved finance budget")) return "commitment-budget-not-approved";
  if (message.includes("must reference a planned line")) return "commitment-line-mismatch";
  return "commitment-blocked";
}

function mapTransitionError(message: string): string {
  if (message.includes("same budget")) return "commitment-journal-mismatch";
  if (message.includes("posted journal")) return "commitment-journal-not-posted";
  if (message.includes("recorded reason")) return "commitment-release-invalid";
  return "commitment-blocked";
}

export async function createFinanceBudgetCommitment(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:budget:write")) redirect("/app");

  const budgetId = String(formData.get("budget_id") ?? "").trim();
  const budgetLineId = String(formData.get("budget_line_id") ?? "").trim();
  const accountId = String(formData.get("account_id") ?? "").trim();
  const description = normalize(String(formData.get("description") ?? ""));
  const amount = Number(String(formData.get("amount") ?? "").trim());

  if (!budgetId || !budgetLineId || !accountId) redirect(anggaranPath("commitment-invalid"));
  if (description.length < 3 || description.length > 180) redirect(anggaranPath("commitment-invalid"));
  if (!validAmount(amount)) redirect(anggaranPath("commitment-invalid"));

  let gate: { budget_status: string; line_ok: boolean; account_ok: boolean } | undefined;
  try {
    const sql = getV9Sql();
    gate = rowsFromResult<{ budget_status: string; line_ok: boolean; account_ok: boolean }>(await sql`
      SELECT
        budget.status AS budget_status,
        (line.id IS NOT NULL AND line.budget_id = ${budgetId}::uuid) AS line_ok,
        (line.account_id = ${accountId}::uuid) AS account_ok
      FROM v9.finance_budgets AS budget
      LEFT JOIN v9.finance_budget_lines AS line
        ON line.organization_id = budget.organization_id
        AND line.id = ${budgetLineId}::uuid
      WHERE budget.id = ${budgetId}::uuid
        AND budget.organization_id = ${identity.organizationId}::uuid
    `)[0];
  } catch (reason) {
    fail("finance-budget-commitment-gate", reason);
    redirect(anggaranPath("commitment-blocked"));
  }
  if (!gate) redirect(anggaranPath("commitment-blocked"));
  if (gate.budget_status !== "approved") redirect(anggaranPath("commitment-budget-not-approved"));
  if (!gate.line_ok || !gate.account_ok) redirect(anggaranPath("commitment-line-mismatch"));

  let created: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.finance_budget_commitments (
          organization_id, budget_id, budget_line_id, account_id,
          description, amount, status, created_by
        )
        VALUES (
          ${identity.organizationId}::uuid,
          ${budgetId}::uuid,
          ${budgetLineId}::uuid,
          ${accountId}::uuid,
          ${description},
          ${amount}::numeric(18,2),
          'open',
          ${identity.userId}::uuid
        )
        RETURNING id, reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid,
          ${identity.userId}::uuid,
          'finance_budget_commitment.opened',
          'finance_budget_commitment',
          inserted.id::text,
          jsonb_build_object('reference_no', inserted.reference_no,
            'budget_id', ${budgetId}::text, 'amount', ${amount}::numeric,
            'status', 'open')
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    created = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("finance-budget-commitment-create", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    redirect(anggaranPath(mapCommitmentError(message)));
  }

  if (!created) redirect(anggaranPath("commitment-blocked"));
  revalidatePath("/app/keuangan/anggaran");
  redirect(anggaranPath("commitment-created"));
}

export async function settleFinanceBudgetCommitment(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:budget:write")) redirect("/app");

  const commitmentId = String(formData.get("commitment_id") ?? "").trim();
  const journalId = String(formData.get("journal_id") ?? "").trim();
  if (!commitmentId || !journalId) redirect(anggaranPath("commitment-invalid"));

  let updated: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.finance_budget_commitments AS commitment
        SET status = 'settled',
          settled_journal_id = ${journalId}::uuid,
          settled_by = ${identity.userId}::uuid,
          settled_at = now(),
          updated_at = now()
        WHERE commitment.id = ${commitmentId}::uuid
          AND commitment.organization_id = ${identity.organizationId}::uuid
          AND commitment.status = 'open'
        RETURNING commitment.id, commitment.reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid,
          ${identity.userId}::uuid,
          'finance_budget_commitment.settled',
          'finance_budget_commitment',
          updated.id::text,
          jsonb_build_object('reference_no', updated.reference_no,
            'settled_journal_id', ${journalId}::text, 'status', 'settled')
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id, updated.reference_no
      FROM updated
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    updated = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("finance-budget-commitment-settle", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    redirect(anggaranPath(mapTransitionError(message)));
  }

  if (!updated) redirect(anggaranPath("commitment-not-eligible"));
  revalidatePath("/app/keuangan/anggaran");
  redirect(anggaranPath("commitment-settled"));
}

export async function releaseFinanceBudgetCommitment(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:budget:write")) redirect("/app");

  const commitmentId = String(formData.get("commitment_id") ?? "").trim();
  const releaseNote = normalize(String(formData.get("release_note") ?? ""));
  if (!commitmentId || releaseNote.length < 3) redirect(anggaranPath("commitment-release-invalid"));

  let updated: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.finance_budget_commitments AS commitment
        SET status = 'released',
          released_by = ${identity.userId}::uuid,
          released_at = now(),
          release_note = ${releaseNote},
          updated_at = now()
        WHERE commitment.id = ${commitmentId}::uuid
          AND commitment.organization_id = ${identity.organizationId}::uuid
          AND commitment.status = 'open'
        RETURNING commitment.id, commitment.reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid,
          ${identity.userId}::uuid,
          'finance_budget_commitment.released',
          'finance_budget_commitment',
          updated.id::text,
          jsonb_build_object('reference_no', updated.reference_no,
            'release_note', ${releaseNote}::text, 'status', 'released')
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id, updated.reference_no
      FROM updated
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    updated = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("finance-budget-commitment-release", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    redirect(anggaranPath(mapTransitionError(message)));
  }

  if (!updated) redirect(anggaranPath("commitment-not-eligible"));
  revalidatePath("/app/keuangan/anggaran");
  redirect(anggaranPath("commitment-released"));
}
