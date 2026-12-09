import { getV9Sql, rowsFromResult } from "@/lib/db";

/**
 * loadKatalogProduk — satu-satunya API katalog publik (2026-12-09).
 * Kueri kanonik: organisasi "srikandi-buana" aktif + field "usaha" + produk
 * aktif + terbit, lengkap dengan gambar utama. Semua permukaan (ruang kerja,
 * landing) memakai loader ini agar data & urutan konsisten dari satu sumber.
 * (Katalog publik lama tetap memegang kuerinya sendiri sebagai pin kontrak.)
 */
export interface ProdukKatalogItem {
  id: string;
  slug: string;
  product_name: string;
  category_label: string | null;
  unit_label: string | null;
  selling_price: string | null;
  producer_label: string | null;
  description: string | null;
  image_path: string | null;
}

export async function loadKatalogProduk({ limit = 200 }: { limit?: number } = {}): Promise<ProdukKatalogItem[]> {
  const sql = getV9Sql();
  const result = await sql`
    SELECT
      product.id::text AS id,
      product.slug,
      product.product_name,
      product.category_label,
      product.unit_label,
      product.selling_price::text AS selling_price,
      product.producer_label,
      product.description,
      (
        SELECT product_image.image_path
        FROM v9.business_product_images AS product_image
        WHERE product_image.product_id = product.id
        ORDER BY product_image.position
        LIMIT 1
      ) AS image_path
    FROM v9.business_products AS product
    INNER JOIN v9.organizations AS organization
      ON organization.id = product.organization_id
    WHERE organization.slug = 'srikandi-buana'
      AND organization.status = 'active'
      AND product.field_key = 'usaha'
      AND product.status = 'active'
      AND product.publication_status = 'published'
    ORDER BY product.category_label NULLS LAST, product.product_name
    LIMIT ${limit}
  `;
  return rowsFromResult<ProdukKatalogItem>(result);
}
