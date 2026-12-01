"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { ASSIGNMENT_ROLE_KEYS } from "@/lib/governance";

/**
 * Registry penugasan peran (role binding) — Matriks Role & Workflow v1.0
 * Bagian 1.3–1.4 & Lampiran C.
 *
 * Aturan yang dijalankan:
 * - pembuatan penugasan hanya oleh pemegang `organization:tasks:write`
 *   (Admin Organisasi / Ketua — Matriks 2.4);
 * - SK-gating (Bagian 1.4): "tanpa SK tercatat, sebuah penugasan tidak boleh
 *   diaktifkan" — nomor & tanggal SK wajib sebelum is_active = true;
 * - masa tugas (valid_from/valid_until) wajib dicatat; satu orang boleh
 *   memegang banyak penugasan pada satu akun (P1);
 * - setiap perubahan tercatat pada audit (P7).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const SCOPES = new Set(["organization", "unit", "self"]);

function fail(result: string): never {
  redirect(`/app/pengurus/struktur?result=${result}`);
}

export async function createRoleAssignment(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const userId = String(formData.get("user_id") ?? "").trim();
  const roleKey = String(formData.get("role_key") ?? "").trim();
  const scopeKind = String(formData.get("scope_kind") ?? "").trim();
  const scopeUnitId = String(formData.get("scope_unit_id") ?? "").trim();
  const validFrom = String(formData.get("valid_from") ?? "").trim();
  const validUntil = String(formData.get("valid_until") ?? "").trim();
  const skNomor = String(formData.get("sk_nomor") ?? "").trim();
  const skTanggal = String(formData.get("sk_tanggal") ?? "").trim();
  const note = String(formData.get("catatan") ?? "").trim();

  if (!UUID.test(userId) || !(ASSIGNMENT_ROLE_KEYS as readonly string[]).includes(roleKey)) fail("invalid");
  if (!SCOPES.has(scopeKind)) fail("invalid");
  if (scopeKind === "unit" && !UUID.test(scopeUnitId)) fail("invalid");
  if (!DATE.test(validFrom) || (validUntil && !DATE.test(validUntil))) fail("invalid");
  if (validUntil && validUntil < validFrom) fail("invalid");
  // SK-gating: tanpa SK tercatat, penugasan tidak boleh diaktifkan (Matriks 1.4).
  if (skNomor.length < 3 || skNomor.length > 100 || !DATE.test(skTanggal)) fail("sk-required");
  if (note.length > 1000) fail("invalid");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH target AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid
          AND account.status = 'active'
          AND NOT EXISTS (
            SELECT 1 FROM v9.role_assignments AS existing
            WHERE existing.user_id = account.id
              AND existing.organization_id = ${identity.organizationId}
              AND existing.role_key = ${roleKey}
              AND existing.is_active = true
              AND existing.scope_kind = ${scopeKind}
              AND existing.scope_unit_id IS NOT DISTINCT FROM NULLIF(${scopeUnitId}, '')::uuid
          )
      ),
      inserted AS (
        INSERT INTO v9.role_assignments (
          organization_id, user_id, role_key, scope_kind, scope_unit_id,
          conditions, is_active, valid_from, valid_until
        )
        SELECT
          ${identity.organizationId}, target.id, ${roleKey}, ${scopeKind},
          CASE WHEN ${scopeKind} = 'unit' THEN NULLIF(${scopeUnitId}, '')::uuid ELSE NULL END,
          jsonb_build_object(
            'sk_nomor', ${skNomor},
            'sk_tanggal', ${skTanggal},
            'catatan', NULLIF(${note}, '')
          ),
          true, ${validFrom}::date, NULLIF(${validUntil}, '')::date
        FROM target
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'role_assignment.created',
          'role_assignment', inserted.id::text,
          jsonb_build_object(
            'user_id', ${userId}, 'role_key', ${roleKey}, 'scope_kind', ${scopeKind},
            'scope_unit_id', NULLIF(${scopeUnitId}, ''),
            'valid_from', ${validFrom}, 'valid_until', NULLIF(${validUntil}, ''),
            'sk_nomor', ${skNomor}, 'sk_tanggal', ${skTanggal}, 'catatan', NULLIF(${note}, '')
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
    `);
    if (!rows.length) fail("stale");
  } catch (reason) {
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] create failed", errorType);
    fail("error");
  }
  revalidatePath("/app/pengurus/struktur");
  redirect("/app/pengurus/struktur?result=assignment-created");
}

export async function endRoleAssignment(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "organization:tasks:write")) redirect("/app");

  const assignmentId = String(formData.get("assignment_id") ?? "").trim();
  const reason = String(formData.get("catatan") ?? "").trim();
  if (!UUID.test(assignmentId) || reason.length < 3 || reason.length > 1000) fail("invalid");

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH ended AS (
        UPDATE v9.role_assignments AS assignment
        SET is_active = false,
            valid_until = LEAST(COALESCE(assignment.valid_until, current_date), current_date),
            conditions = assignment.conditions || jsonb_build_object('alasan_berakhir', ${reason})
        WHERE assignment.id = ${assignmentId}::uuid
          AND assignment.organization_id = ${identity.organizationId}
          AND assignment.is_active = true
        RETURNING assignment.id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'role_assignment.ended',
          'role_assignment', ended.id::text,
          jsonb_build_object('alasan_berakhir', ${reason})
        FROM ended
        RETURNING id
      )
      SELECT ended.id::text AS id FROM ended JOIN audit ON true
    `);
    if (!rows.length) fail("stale");
  } catch (reason) {
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[role-assignment] end failed", errorType);
    fail("error");
  }
  revalidatePath("/app/pengurus/struktur");
  redirect("/app/pengurus/struktur?result=assignment-ended");
}
