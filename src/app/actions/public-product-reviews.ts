"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

/**
 * Ulasan agribisnis publik (moderasi).
 *
 * `submitProductReview` — formulir publik tanpa login: honeypot + rate-limit
 * advisory-lock (15 menit per nama+produk), ulasan masuk sebagai `pending` +
 * peristiwa outbox, belum pernah tayang sebelum dimoderasi.
 * `decideProductReview` — keputusan moderator (`field:usaha:review`):
 * terbit/tolak/sembunyikan dengan penanda moderator yang melekat pada baris.
 */

export interface ProductReviewState {
  ok: boolean;
  message: string;
  nama?: string;
}

const AWAL: ProductReviewState = { ok: false, message: "" };

const GAGAL_UMUM = "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali.";

const TRANSISI_IZIN: Record<string, string[]> = {
  published: ["pending", "rejected", "hidden"],
  rejected: ["pending"],
  hidden: ["published"],
};

export async function submitProductReview(
  _prev: ProductReviewState,
  formData: FormData,
): Promise<ProductReviewState> {
  const nama = String(formData.get("nama") ?? "").trim().replace(/\s+/g, " ");
  const kontak = String(formData.get("kontak") ?? "").trim();
  const isi = String(formData.get("isi") ?? "").trim();
  const ratingRaw = String(formData.get("rating") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const website = String(formData.get("website") ?? "").trim();
  const rateName = nama.toLowerCase();

  if (website.length > 0) return { ...AWAL, message: GAGAL_UMUM };
  if (nama.length < 2 || nama.length > 80) {
    return { ...AWAL, message: "Nama harus terdiri dari 2–80 karakter." };
  }
  if (kontak.length > 0 && (kontak.length < 3 || kontak.length > 200)) {
    return { ...AWAL, message: "Kontak yang Anda isi tidak valid (3–200 karakter)." };
  }
  const rating = Number.parseInt(ratingRaw, 10);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ...AWAL, message: "Beri penilaian bintang 1–5 terlebih dahulu." };
  }
  if (isi.length < 2 || isi.length > 1000) {
    return { ...AWAL, message: "Ulasan harus terdiri dari 2–1.000 karakter." };
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) {
    return { ...AWAL, message: GAGAL_UMUM };
  }

  const sql = getV9Sql();
  const queryResult = await sql`
    WITH product AS MATERIALIZED (
      SELECT product.id, product.organization_id
      FROM v9.business_products AS product
      INNER JOIN v9.organizations AS org
        ON org.id = product.organization_id
      WHERE product.slug = ${slug}
        AND product.publication_status = 'published'
        AND product.status = 'active'
        AND org.status = 'active'
        AND org.slug = 'srikandi-buana'
        AND NOT EXISTS (
          SELECT 1 FROM v9.system_settings AS setting
          WHERE setting.organization_id = product.organization_id
            AND setting.setting_key = 'public_site'
            AND setting.visibility = 'public'
            AND setting.setting_value #> '{features,productReviews}' = 'false'::jsonb
        )
      LIMIT 1
    ),
    lock_key AS MATERIALIZED (
      SELECT pg_advisory_xact_lock(
        hashtextextended(product.id::text || ':product-review:' || ${rateName}, 0)
      ) AS acquired
      FROM product
    ),
    recent_submission AS MATERIALIZED (
      SELECT EXISTS (
        SELECT 1
        FROM v9.business_product_reviews AS existing
        INNER JOIN product ON product.id = existing.product_id
        WHERE lower(btrim(existing.reviewer_name)) = ${rateName}
          AND existing.created_at >= now() - interval '15 minutes'
      ) AS rate_limited
      FROM product
      CROSS JOIN lock_key
    ),
    submitted AS (
      INSERT INTO v9.business_product_reviews (
        organization_id, product_id, reviewer_name, reviewer_contact, rating, body, status
      )
      SELECT
        product.organization_id,
        product.id,
        ${nama},
        NULLIF(${kontak}, ''),
        ${rating}::smallint,
        ${isi},
        'pending'
      FROM product
      CROSS JOIN recent_submission
      WHERE recent_submission.rate_limited = false
      RETURNING id, organization_id
    ),
    queued AS (
      INSERT INTO v9.outbox_events (organization_id, event_type, dedupe_key, payload)
      SELECT
        submitted.organization_id,
        'product.review.submitted',
        'product-review:' || submitted.id::text,
        jsonb_build_object('product_review_id', submitted.id, 'rating', ${rating}::smallint)
      FROM submitted
      RETURNING id
    )
    SELECT
      (SELECT id FROM product) AS product_id,
      (SELECT rate_limited FROM recent_submission) AS rate_limited
  `;
  const rows = rowsFromResult<{ product_id: string | null; rate_limited: boolean | null }>(queryResult);
  const hasil = rows[0];

  if (!hasil?.product_id) {
    return { ...AWAL, message: "Produk tidak ditemukan atau belum tayang." };
  }
  if (hasil.rate_limited) {
    return { ...AWAL, message: "Anda baru saja mengirim ulasan untuk produk ini. Coba lagi beberapa saat lagi." };
  }
  return {
    ok: true,
    message: "Terima kasih. Ulasan Anda kami terima dan akan tayang setelah melalui moderasi.",
    nama,
  };
}

function resultPath(result: string): string {
  return `/app/bidang/usaha/ulasan?result=${encodeURIComponent(result)}`;
}

/**
 * Keputusan moderasi ulasan publik. Transisi dibatasi di SQL:
 * pending → published/rejected, published → hidden, dan published ulang dari
 * rejected/hidden (pencabutan keputusan). Setiap keputusan menyetel penanda
 * moderator baru; isi ulasan tidak pernah berubah (penjaga trigger).
 */
export async function decideProductReview(formData: FormData): Promise<void> {
  const identity = await requireIdentity("field:usaha:review");
  const id = String(formData.get("id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = String(formData.get("moderation_note") ?? "").trim();

  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(id) || !TRANSISI_IZIN[decision] || note.length > 500) {
    redirect(resultPath("invalid"));
  }

  const sql = getV9Sql();
  const result = await sql`
    WITH target AS (
      SELECT id
      FROM v9.business_product_reviews
      WHERE id = ${id}
        AND organization_id = ${identity.organizationId}
        AND status = ANY(${TRANSISI_IZIN[decision]}::text[])
        AND EXISTS (
          SELECT 1 FROM v9.organizations
          WHERE id = ${identity.organizationId} AND status = 'active'
        )
      FOR UPDATE
    ),
    updated AS (
      UPDATE v9.business_product_reviews AS review
      SET
        status = ${decision},
        moderated_by = ${identity.userId},
        moderated_at = now(),
        moderation_note = NULLIF(${note}, '')
      FROM target
      WHERE review.id = target.id
      RETURNING review.id
    )
    SELECT (SELECT count(*)::int FROM updated) AS diubah
  `;
  const rows = rowsFromResult<{ diubah: number }>(result);
  const diubah = rows[0]?.diubah ?? 0;

  revalidatePath("/produk");
  revalidatePath("/app/bidang/usaha/ulasan");
  if (diubah < 1) {
    redirect(resultPath("stale"));
  }
  redirect(resultPath(`ok-${decision}`));
}
