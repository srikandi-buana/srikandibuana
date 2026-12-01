"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { DELEGATABLE_POWERS } from "@/lib/governance";

/**
 * Delegasi persetujuan — Blueprint 7.4 / Matriks Bagian 4.
 *
 * Setiap delegasi: tercatat, beralasan, dan memiliki rentang waktu
 * (mulai–berakhir). Kekuasaan terbatas daftar persetujuan resmi. Delegasi
 * tidak pernah melampaui guard "pengaju ≠ penyetuju" — guard tersebut tetap
 * berjalan di SQL tiap aksi persetujuan.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(result: string): never {
  redirect(`/app/pengurus/persetujuan?result=${result}`);
}

export async function createApprovalDelegation(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const delegatorUserId = String(formData.get("delegator_user_id") ?? identity.userId).trim();
  const delegateUserId = String(formData.get("delegate_user_id") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const validFrom = String(formData.get("valid_from") ?? "").trim();
  const validUntil = String(formData.get("valid_until") ?? "").trim();
  const powers = formData.getAll("powers").map((value) => String(value).trim()).filter(Boolean);

  if (!UUID.test(delegatorUserId) || !UUID.test(delegateUserId) || delegatorUserId === delegateUserId) fail("invalid");
  if (reason.length < 3 || reason.length > 500) fail("reason-required");
  if (!validFrom || !validUntil || new Date(validUntil) <= new Date(validFrom)) fail("invalid");
  if (!powers.length || powers.some((power) => !(DELEGATABLE_POWERS as readonly string[]).includes(power))) fail("invalid");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH delegator AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.id = ${delegatorUserId}::uuid AND account.status = 'active'
      ),
      delegate AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.id = ${delegateUserId}::uuid AND account.status = 'active'
      ),
      inserted AS (
        INSERT INTO v9.approval_delegations (
          organization_id, delegator_user_id, delegate_user_id, powers,
          reason, valid_from, valid_until, created_by
        )
        SELECT ${identity.organizationId}, delegator.id, delegate.id, ${powers}::text[],
          ${reason}, ${validFrom}::timestamptz, ${validUntil}::timestamptz, ${identity.userId}
        FROM delegator, delegate
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'approval_delegation.created',
          'approval_delegation', inserted.id::text,
          jsonb_build_object(
            'delegator_user_id', ${delegatorUserId}::text, 'delegate_user_id', ${delegateUserId}::text,
            'powers', to_jsonb(${powers}::text[]), 'reason', ${reason}::text,
            'valid_from', ${validFrom}::text, 'valid_until', ${validUntil}::text
          ))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
    `);
    if (!rows.length) fail("stale");
  } catch (reason) {
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[approval-delegation] create failed", errorType);
    fail("error");
  }
  revalidatePath("/app/pengurus/persetujuan");
  redirect("/app/pengurus/persetujuan?result=delegation-created");
}

export async function revokeApprovalDelegation(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const delegationId = String(formData.get("delegation_id") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!UUID.test(delegationId) || reason.length < 3 || reason.length > 500) fail("reason-required");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH revoked AS (
        UPDATE v9.approval_delegations AS delegation
        SET revoked_at = now()
        WHERE delegation.id = ${delegationId}::uuid
          AND delegation.organization_id = ${identity.organizationId}
          AND delegation.revoked_at IS NULL
        RETURNING delegation.id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'approval_delegation.revoked',
          'approval_delegation', revoked.id::text,
          jsonb_build_object('alasan', ${reason}::text))
        FROM revoked
        RETURNING id
      )
      SELECT revoked.id::text AS id FROM revoked JOIN audit ON true
    `);
    if (!rows.length) fail("stale");
  } catch (reason) {
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[approval-delegation] revoke failed", errorType);
    fail("error");
  }
  revalidatePath("/app/pengurus/persetujuan");
  redirect("/app/pengurus/persetujuan?result=delegation-revoked");
}
