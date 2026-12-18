"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";

type MutationRow = { id: string; reference_no: string };

const KATEGORI = new Set([
  "utilitas", "atk", "sewa", "transport", "konsumsi", "pemeliharaan", "komunikasi", "lainnya",
]);

function fail(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  const detail = reason instanceof Error ? reason.message : String(reason ?? "");
  console.warn(`[${area}] Unavailable`, errorType, detail);
}

function biayaPath(result: string): string {
  return `/app/keuangan/biaya-kantor?result=${result}`;
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function validAmount(value: number): boolean {
  return Number.isFinite(value) && value > 0 && Math.round(value * 100) === value * 100 && value <= 9999999999999999;
}

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

function mapCostError(message: string): string {
  if (message.includes("expense account")) return "cost-account-invalid";
  if (message.includes("asset account")) return "cost-paid-from-invalid";
  if (message.includes("immutable") || message.includes("retained permanently")) return "cost-immutable";
  if (message.includes("Booking may only")) return "cost-immutable";
  if (message.includes("recorded reason")) return "cost-cancel-invalid";
  return "cost-blocked";
}

export async function createOfficeCost(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:write")) redirect("/app");

  const costDate = String(formData.get("cost_date") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const description = normalize(String(formData.get("description") ?? ""));
  const amount = Number(String(formData.get("amount") ?? "").trim());
  const accountId = String(formData.get("account_id") ?? "").trim();
  const paidFromAccountId = String(formData.get("paid_from_account_id") ?? "").trim();
  const vendorName = normalize(String(formData.get("vendor_name") ?? ""));
  const note = normalize(String(formData.get("note") ?? ""));

  if (!validDate(costDate) || !KATEGORI.has(category) || !accountId || !paidFromAccountId || accountId === paidFromAccountId) {
    redirect(biayaPath("cost-invalid"));
  }
  if (description.length < 3 || description.length > 180) redirect(biayaPath("cost-invalid"));
  if (!validAmount(amount)) redirect(biayaPath("cost-invalid"));
  if (vendorName.length > 160 || note.length > 500) redirect(biayaPath("cost-invalid"));

  let created: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.finance_office_costs (
          organization_id, cost_date, category, description, amount,
          account_id, paid_from_account_id, vendor_name, note,
          status, created_by
        )
        VALUES (
          ${identity.organizationId}, ${costDate}::date, ${category}, ${description}, ${amount}::numeric(18,2),
          ${accountId}::uuid, ${paidFromAccountId}::uuid, NULLIF(${vendorName}, ''), NULLIF(${note}, ''),
          'draft', ${identity.userId}::uuid
        )
        RETURNING id, reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'finance_office_cost.created',
          'finance_office_cost', inserted.id::text,
          jsonb_build_object('reference_no', inserted.reference_no, 'cost_date', ${costDate}::text,
            'category', ${category}::text, 'amount', ${amount}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    created = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("office-cost-create", reason);
    redirect(biayaPath(mapCostError(reason instanceof Error ? reason.message : "")));
  }

  if (!created) redirect(biayaPath("cost-blocked"));
  revalidatePath("/app/keuangan/biaya-kantor");
  redirect(biayaPath("cost-created"));
}

export async function updateOfficeCost(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:write")) redirect("/app");

  const costId = String(formData.get("cost_id") ?? "").trim();
  const costDate = String(formData.get("cost_date") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const description = normalize(String(formData.get("description") ?? ""));
  const amount = Number(String(formData.get("amount") ?? "").trim());
  const accountId = String(formData.get("account_id") ?? "").trim();
  const paidFromAccountId = String(formData.get("paid_from_account_id") ?? "").trim();
  const vendorName = normalize(String(formData.get("vendor_name") ?? ""));
  const note = normalize(String(formData.get("note") ?? ""));

  if (!costId || !validDate(costDate) || !KATEGORI.has(category) || !accountId || !paidFromAccountId || accountId === paidFromAccountId) {
    redirect(biayaPath("cost-invalid"));
  }
  if (description.length < 3 || description.length > 180) redirect(biayaPath("cost-invalid"));
  if (!validAmount(amount)) redirect(biayaPath("cost-invalid"));
  if (vendorName.length > 160 || note.length > 500) redirect(biayaPath("cost-invalid"));

  let updated: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH locked AS (
        SELECT id, organization_id, reference_no
        FROM v9.finance_office_costs
        WHERE id = ${costId}::uuid
          AND organization_id = ${identity.organizationId}
          AND status = 'draft'
        FOR UPDATE
      ),
      changed AS (
        UPDATE v9.finance_office_costs AS cost
        SET cost_date = ${costDate}::date,
          category = ${category},
          description = ${description},
          amount = ${amount}::numeric(18,2),
          account_id = ${accountId}::uuid,
          paid_from_account_id = ${paidFromAccountId}::uuid,
          vendor_name = NULLIF(${vendorName}, ''),
          note = NULLIF(${note}, ''),
          updated_by = ${identity.userId}::uuid,
          updated_at = now()
        FROM locked
        WHERE cost.id = locked.id
          AND cost.organization_id = locked.organization_id
          AND cost.status = 'draft'
        RETURNING cost.id, cost.reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'finance_office_cost.updated',
          'finance_office_cost', changed.id::text,
          jsonb_build_object('reference_no', changed.reference_no, 'cost_date', ${costDate}::text,
            'category', ${category}::text, 'amount', ${amount}::text)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id, changed.reference_no
      FROM changed
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    updated = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("office-cost-update", reason);
    redirect(biayaPath(mapCostError(reason instanceof Error ? reason.message : "")));
  }

  if (!updated) redirect(biayaPath("cost-immutable"));
  revalidatePath("/app/keuangan/biaya-kantor");
  redirect(biayaPath("cost-updated"));
}

export async function bookOfficeCost(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:write")) redirect("/app");

  const costId = String(formData.get("cost_id") ?? "").trim();
  if (!costId) redirect(biayaPath("cost-invalid"));

  let booked: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH locked AS (
        SELECT cost.id, cost.organization_id, cost.reference_no, cost.cost_date,
          cost.description, cost.amount, cost.account_id, cost.paid_from_account_id
        FROM v9.finance_office_costs AS cost
        WHERE cost.id = ${costId}::uuid
          AND cost.organization_id = ${identity.organizationId}
          AND cost.status = 'draft'
        FOR UPDATE
      ),
      inserted AS (
        INSERT INTO v9.finance_journals (
          organization_id, journal_date, description, source_type,
          source_reference, idempotency_key, status, created_by
        )
        SELECT
          locked.organization_id,
          locked.cost_date,
          'Biaya operasional kantor ' || locked.reference_no || ' — ' || locked.description,
          'office_cost',
          locked.reference_no,
          'office-cost-' || locked.id::text,
          'draft',
          ${identity.userId}::uuid
        FROM locked
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.finance_journals AS existing
          WHERE existing.organization_id = locked.organization_id
            AND existing.source_type = 'office_cost'
            AND existing.source_reference = locked.reference_no
        )
        RETURNING id, organization_id, reference_no
      ),
      inserted_lines AS (
        INSERT INTO v9.finance_journal_lines (
          organization_id, journal_id, account_id, line_number, memo, debit, credit
        )
        SELECT locked.organization_id, inserted.id, locked.account_id, 1,
          locked.description, locked.amount, 0
        FROM inserted
        CROSS JOIN locked
        UNION ALL
        SELECT locked.organization_id, inserted.id, locked.paid_from_account_id, 2,
          'Pembayaran ' || locked.reference_no, 0, locked.amount
        FROM inserted
        CROSS JOIN locked
        RETURNING journal_id
      ),
      booked AS (
        UPDATE v9.finance_office_costs AS cost
        SET status = 'booked',
          journal_id = inserted.id,
          booked_by = ${identity.userId}::uuid,
          booked_at = now(),
          updated_by = ${identity.userId}::uuid,
          updated_at = now()
        FROM inserted
        WHERE cost.id = (SELECT id FROM locked)
          AND cost.organization_id = inserted.organization_id
          AND cost.status = 'draft'
          AND (SELECT count(*) FROM inserted_lines) = 2
        RETURNING cost.id, cost.reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'finance_office_cost.booked',
          'finance_office_cost', booked.id::text,
          jsonb_build_object('reference_no', booked.reference_no,
            'journal_reference_no', (SELECT reference_no FROM inserted))
        FROM booked
        RETURNING id
      )
      SELECT booked.id::text AS id, booked.reference_no
      FROM booked
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    booked = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("office-cost-book", reason);
    redirect(biayaPath(mapCostError(reason instanceof Error ? reason.message : "")));
  }

  if (!booked) redirect(biayaPath("cost-blocked"));
  revalidatePath("/app/keuangan/biaya-kantor");
  revalidatePath("/app/keuangan/jurnal");
  redirect(biayaPath("cost-booked"));
}

export async function cancelOfficeCost(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:write")) redirect("/app");

  const costId = String(formData.get("cost_id") ?? "").trim();
  const cancelNote = normalize(String(formData.get("cancel_note") ?? ""));
  if (!costId || cancelNote.length < 3 || cancelNote.length > 500) redirect(biayaPath("cost-cancel-invalid"));

  let cancelled: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH locked AS (
        SELECT id, organization_id, reference_no
        FROM v9.finance_office_costs
        WHERE id = ${costId}::uuid
          AND organization_id = ${identity.organizationId}
          AND status = 'draft'
        FOR UPDATE
      ),
      changed AS (
        UPDATE v9.finance_office_costs AS cost
        SET status = 'cancelled',
          cancel_note = ${cancelNote},
          cancelled_by = ${identity.userId}::uuid,
          cancelled_at = now(),
          updated_by = ${identity.userId}::uuid,
          updated_at = now()
        FROM locked
        WHERE cost.id = locked.id
          AND cost.organization_id = locked.organization_id
          AND cost.status = 'draft'
        RETURNING cost.id, cost.reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'finance_office_cost.cancelled',
          'finance_office_cost', changed.id::text,
          jsonb_build_object('reference_no', changed.reference_no, 'cancel_note', ${cancelNote}::text)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id, changed.reference_no
      FROM changed
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    cancelled = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("office-cost-cancel", reason);
    redirect(biayaPath(mapCostError(reason instanceof Error ? reason.message : "")));
  }

  if (!cancelled) redirect(biayaPath("cost-immutable"));
  revalidatePath("/app/keuangan/biaya-kantor");
  redirect(biayaPath("cost-cancelled"));
}
