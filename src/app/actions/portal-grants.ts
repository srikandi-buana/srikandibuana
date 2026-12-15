"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

/**
 * Pengelolaan grant dataset Portal Eksternal. Kewenangan berbagi data ke
 * penerima eksternal melekat pada Administrator Organisasi dan Ketua
 * (keputusan tata kelola organisasi), dengan super user di luar daftar peran.
 * Setiap pemberian dan pencabutan tercatat pada audit.
 */

const MANAJEMEN_PERAN = ["organization_admin", "chair"];

function path(result: string): string {
  return `/portal?result=${result}`;
}

function gagal(result: string): never {
  redirect(path(result));
}

function cekKewenangan(identity: Awaited<ReturnType<typeof requireIdentity>>): void {
  const berwenang = identity.roleKey === "super_admin"
    || MANAJEMEN_PERAN.includes(identity.roleKey)
    || identity.permissions.includes("*");
  if (!berwenang) gagal("forbidden");
}

export async function buatGrantPortal(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  cekKewenangan(identity);
  const dataset = String(formData.get("dataset") ?? "");
  const audience = String(formData.get("audience") ?? "");
  const purpose = String(formData.get("purpose") ?? "").trim();
  const validFrom = String(formData.get("valid_from") ?? "").trim();
  const validUntil = String(formData.get("valid_until") ?? "").trim();
  const datasets = ["program", "statistik", "katalog"];
  const audiences = ["government_viewer", "ngo_viewer", "partner_viewer"];
  const tanggal = /^\d{4}-\d{2}-\d{2}$/;
  if (
    !datasets.includes(dataset) || !audiences.includes(audience) ||
    purpose.length < 3 || purpose.length > 300 ||
    !tanggal.test(validFrom) ||
    (validUntil && (!tanggal.test(validUntil) || validUntil < validFrom))
  ) {
    gagal("invalid");
  }

  const sql = getV9Sql();
  await sql`
    WITH inserted AS (
      INSERT INTO v9.portal_dataset_grants
        (organization_id, dataset, audience, purpose, valid_from, valid_until, status, granted_by)
      VALUES (${identity.organizationId}, ${dataset}, ${audience}, ${purpose},
        ${validFrom}, ${validUntil ? validUntil : null}, 'active', ${identity.userId})
      RETURNING *
    ), audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      SELECT inserted.organization_id, ${identity.userId}, 'portal_grant.created', 'portal_dataset_grant', inserted.id,
        '{}'::jsonb, jsonb_build_object(
          'dataset', inserted.dataset, 'audience', inserted.audience,
          'purpose', inserted.purpose, 'valid_until', ${validUntil ? validUntil : "tanpa batas"}::text)
      FROM inserted RETURNING id
    ) SELECT id::text FROM audit
  `;
  revalidatePath("/portal", "layout");
  gagal("created");
}

export async function cabutGrantPortal(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  cekKewenangan(identity);
  const grantId = String(formData.get("grant_id") ?? "");
  if (!grantId) gagal("invalid");

  const sql = getV9Sql();
  const result = rowsFromResult<{ id: string }>(await sql`
    WITH changed AS (
      UPDATE v9.portal_dataset_grants
      SET status = 'revoked', revoked_by = ${identity.userId}, revoked_at = clock_timestamp()
      WHERE id = ${grantId}
        AND organization_id = ${identity.organizationId}
        AND status = 'active'
      RETURNING *
    ), audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      SELECT changed.organization_id, ${identity.userId}, 'portal_grant.revoked', 'portal_dataset_grant', changed.id,
        jsonb_build_object('status', 'active'),
        jsonb_build_object('status', 'revoked', 'dataset', changed.dataset, 'audience', changed.audience)
      FROM changed RETURNING id
    ) SELECT id::text FROM audit
  `);
  revalidatePath("/portal", "layout");
  gagal(result.length ? "revoked" : "stale");
}
