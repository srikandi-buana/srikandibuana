import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { excerptFromRichHtml } from "@/lib/rich-text";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;

interface ProductRow {
  id: string;
  slug: string;
  product_name: string;
  category_label: string | null;
  unit_label: string;
  selling_price: string;
  producer_label: string | null;
  description: string | null;
  image_path: string | null;
}

export async function GET(request: Request) {
  try {
    const settings = await getPublicSiteSettings();
    if (!settings.features.productCatalogue) {
      return NextResponse.json({ ok: false, pesan: "Katalog produk belum tersedia." }, { status: 404, headers: NO_STORE });
    }

    const url = new URL(request.url);
    const query = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
    const category = (url.searchParams.get("kategori") ?? "").trim().slice(0, 80);
    const pattern = query ? `%${query.replace(/[%_\\]/g, (m) => `\\${m}`)}%` : null;
    const sql = getV9Sql();
    const rows = rowsFromResult<ProductRow>(await sql`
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
          SELECT image.image_path
          FROM v9.business_product_images AS image
          WHERE image.product_id = product.id
          ORDER BY image.position
          LIMIT 1
        ) AS image_path
      FROM v9.business_products AS product
      INNER JOIN v9.organizations AS organization ON organization.id = product.organization_id
      WHERE organization.slug = 'srikandi-buana'
        AND organization.status = 'active'
        AND product.field_key = 'usaha'
        AND product.status = 'active'
        AND product.publication_status = 'published'
        AND (${pattern}::text IS NULL OR product.product_name ILIKE ${pattern})
        AND (${category || null}::text IS NULL OR product.category_label = ${category || null})
      ORDER BY product.category_label NULLS LAST, product.product_name
      LIMIT 200
    `);

    const products = rows.map((product) => ({
      id: product.id,
      slug: product.slug,
      name: product.product_name,
      category: product.category_label,
      unit: product.unit_label,
      price: product.selling_price,
      producer: product.producer_label,
      description: product.description ? excerptFromRichHtml(product.description) : null,
      imageUrl: product.image_path
    }));
    const categories = [...new Set(products.map((product) => product.category).filter((value): value is string => Boolean(value)))];

    return NextResponse.json({ ok: true, products, categories }, { headers: NO_STORE });
  } catch {
    console.error("[mobile-products] Public catalogue unavailable");
    return NextResponse.json({ ok: false, pesan: "Katalog produk sementara tidak dapat dimuat." }, { status: 503, headers: NO_STORE });
  }
}
