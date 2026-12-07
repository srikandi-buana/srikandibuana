"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

type LotRow = { id: string };

function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function slugify(value: string): string {
  return normalize(value).toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function lotPath(result: string): string {
  return `/app/bidang/usaha/katalog?result=${encodeURIComponent(result)}`;
}

function refreshLots(): void {
  revalidatePath("/app/bidang/usaha/katalog");
  revalidatePath("/lot");
}

interface LotInput {
  ok: boolean;
  productId: string;
  lotCode: string;
  slug: string;
  harvestDate: string;
  plotLabel: string;
  geoPoint: string;
  quantityLabel: string;
  notes: string;
}

function readLotInput(formData: FormData): LotInput {
  const productId = String(formData.get("product_id") ?? "").trim();
  const lotCode = normalize(String(formData.get("lot_code") ?? ""));
  const slug = slugify(String(formData.get("slug") ?? "") || lotCode);
  const harvestDate = String(formData.get("harvest_date") ?? "").trim();
  const plotLabel = normalize(String(formData.get("plot_label") ?? ""));
  const geoPoint = normalize(String(formData.get("geo_point") ?? ""));
  const quantityLabel = normalize(String(formData.get("quantity_label") ?? ""));
  const notes = String(formData.get("notes") ?? "").trim();
  const ok =
    validUuid(productId) &&
    lotCode.length >= 2 && lotCode.length <= 60 &&
    slug.length >= 2 && slug.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
    (harvestDate === "" || /^\d{4}-\d{2}-\d{2}$/.test(harvestDate)) &&
    plotLabel.length <= 160 &&
    geoPoint.length <= 120 &&
    quantityLabel.length <= 80 &&
    notes.length <= 2000;
  return { ok, productId, lotCode, slug, harvestDate, plotLabel, geoPoint, quantityLabel, notes };
}

export async function createBusinessProductLot(formData: FormData): Promise<void> {
  const identity = await requireIdentity("field:usaha:manage");
  const input = readLotInput(formData);
  if (!input.ok) redirect(lotPath("lot-invalid"));

  let created = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.business_product_lots (
          organization_id, field_key, product_id, lot_code, slug, harvest_date,
          plot_label, geo_point, quantity_label, notes,
          status, publication_status, created_by, updated_by
        )
        SELECT
          product.organization_id,
          product.field_key,
          product.id,
          ${input.lotCode},
          ${input.slug},
          ${input.harvestDate}::date,
          NULLIF(${input.plotLabel}, ''),
          NULLIF(${input.geoPoint}, ''),
          NULLIF(${input.quantityLabel}, ''),
          NULLIF(${input.notes}, ''),
          'active',
          'private',
          ${identity.userId},
          ${identity.userId}
        FROM v9.business_products AS product
        WHERE product.id = ${input.productId}
          AND product.organization_id = ${identity.organizationId}
          AND product.field_key = 'usaha'
          AND product.status <> 'archived'
        RETURNING id, organization_id, lot_code, slug, harvest_date, plot_label, quantity_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${identity.userId}, 'business_product_lot.created',
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug, 'harvest_date', harvest_date,
            'plot_label', plot_label, 'quantity_label', quantity_label,
            'note', 'lot panen ketertelusuran')
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;
    created = rowsFromResult<LotRow>(result).length === 1;
  } catch (reason) {
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("business_product_lots_organization_id_lot_code_key")) redirect(lotPath("lot-duplicate-code"));
    if (message.includes("business_product_lots_organization_id_slug_key")) redirect(lotPath("lot-duplicate-slug"));
    redirect(lotPath("lot-error"));
  }

  if (!created) redirect(lotPath("lot-product-stale"));
  refreshLots();
  redirect(lotPath("lot-created"));
}

export async function updateBusinessProductLot(formData: FormData): Promise<void> {
  const identity = await requireIdentity("field:usaha:manage");
  const lotId = String(formData.get("lot_id") ?? "").trim();
  const input = readLotInput(formData);
  if (!validUuid(lotId) || !input.ok) redirect(lotPath("lot-invalid"));

  let updated = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH changed AS (
        UPDATE v9.business_product_lots
        SET
          product_id = ${input.productId},
          lot_code = ${input.lotCode},
          harvest_date = ${input.harvestDate}::date,
          plot_label = NULLIF(${input.plotLabel}, ''),
          geo_point = NULLIF(${input.geoPoint}, ''),
          quantity_label = NULLIF(${input.quantityLabel}, ''),
          notes = NULLIF(${input.notes}, ''),
          updated_by = ${identity.userId},
          updated_at = now()
        WHERE id = ${lotId}
          AND organization_id = ${identity.organizationId}
          AND field_key = 'usaha'
          AND status <> 'archived'
        RETURNING id, organization_id, lot_code, slug, harvest_date, plot_label, quantity_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${identity.userId}, 'business_product_lot.updated',
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug, 'harvest_date', harvest_date,
            'plot_label', plot_label, 'quantity_label', quantity_label)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;
    updated = rowsFromResult<LotRow>(result).length === 1;
  } catch (reason) {
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("business_product_lots_organization_id_lot_code_key")) redirect(lotPath("lot-duplicate-code"));
    if (message.includes("business_product_lots_organization_id_slug_key")) redirect(lotPath("lot-duplicate-slug"));
    redirect(lotPath("lot-error"));
  }

  if (!updated) redirect(lotPath("lot-stale"));
  refreshLots();
  redirect(lotPath("lot-updated"));
}

export async function updateBusinessProductLotPublication(formData: FormData): Promise<void> {
  const identity = await requireIdentity("field:usaha:manage");
  const lotId = String(formData.get("lot_id") ?? "").trim();
  const target = String(formData.get("publication_status") ?? "").trim();
  if (!validUuid(lotId) || !["published", "hidden", "private"].includes(target)) redirect(lotPath("lot-invalid"));

  let updated = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH changed AS (
        UPDATE v9.business_product_lots
        SET
          publication_status = ${target},
          published_by = CASE WHEN ${target}::text = 'published' THEN ${identity.userId}::uuid ELSE NULL END,
          published_at = CASE WHEN ${target}::text = 'published' THEN now() ELSE NULL END,
          updated_by = ${identity.userId},
          updated_at = now()
        WHERE id = ${lotId}
          AND organization_id = ${identity.organizationId}
          AND field_key = 'usaha'
          AND status = 'active'
        RETURNING id, organization_id, lot_code, slug, publication_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${identity.userId},
          'business_product_lot.publication.' || publication_status,
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug, 'publication_status', publication_status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;
    updated = rowsFromResult<LotRow>(result).length === 1;
  } catch (reason) {
    redirect(lotPath("lot-error"));
  }

  if (!updated) redirect(lotPath("lot-stale"));
  refreshLots();
  redirect(lotPath("lot-publication-updated"));
}

export async function deleteBusinessProductLot(formData: FormData): Promise<void> {
  const identity = await requireIdentity("field:usaha:manage");
  const lotId = String(formData.get("lot_id") ?? "").trim();
  if (!validUuid(lotId)) redirect(lotPath("lot-invalid"));

  let deleted = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH removed AS (
        DELETE FROM v9.business_product_lots
        WHERE id = ${lotId}
          AND organization_id = ${identity.organizationId}
          AND field_key = 'usaha'
        RETURNING id, lot_code, slug, harvest_date, plot_label, quantity_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'business_product_lot.deleted',
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug,
            'note', 'lot dihapus dari form Produk/Persediaan; salinan audit dipertahankan')
        FROM removed
        RETURNING id
      )
      SELECT removed.id::text AS id FROM removed INNER JOIN audit ON true
    `;
    deleted = rowsFromResult<LotRow>(result).length === 1;
  } catch (reason) {
    redirect(lotPath("lot-error"));
  }

  if (!deleted) redirect(lotPath("lot-stale"));
  refreshLots();
  redirect(lotPath("lot-deleted"));
}
