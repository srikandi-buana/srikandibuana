import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Package, Store } from "lucide-react";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { formatIDR } from "@/lib/format";
import { excerptFromRichHtml } from "@/lib/rich-text";
import { Badge, Card, EmptyState, Notice, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Produk" };

interface DashboardProduct {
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

/**
 * Produk di lingkungan dashboard (2026-12-09) — katalog anggota "layaknya
 * Komunitas": tersedia langsung bagi pemilik akun, dengan saringan mutu yang
 * sama seperti katalog publik (aktif + terbit). Detail produk tetap dapat
 * dibuka publik lewat label QR (ketertelusuran produk).
 */
export default async function ProdukDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ kategori?: string }>;
}) {
  await requireIdentity();
  const { kategori } = await searchParams;

  const sql = getV9Sql();
  const products = rowsFromResult<DashboardProduct>(await sql`
    SELECT
      product.id::text AS id,
      product.slug,
      product.product_name,
      product.category_label,
      product.unit_label,
      product.selling_price::text AS selling_price,
      product.producer_label,
      product.description,
      (SELECT img.image_path FROM v9.business_product_images AS img
        WHERE img.product_id = product.id ORDER BY img.position LIMIT 1) AS image_path
    FROM v9.business_products AS product
    INNER JOIN v9.organizations AS organization
      ON organization.id = product.organization_id
    WHERE organization.slug = 'srikandi-buana'
      AND organization.status = 'active'
      AND product.field_key = 'usaha'
      AND product.status = 'active'
      AND product.publication_status = 'published'
    ORDER BY product.category_label NULLS LAST, product.product_name
    LIMIT 200
  `);

  const categories = [
    ...new Set(
      products
        .map((product) => product.category_label)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  const visible = products.filter(
    (product) => !kategori || product.category_label === kategori,
  );

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Jelajahi"
        title="Produk"
        description="Katalog produk anggota dan kelompok usaha di lingkungan dashboard. Detail produk dapat dibuka publik lewat label QR pada kemasan."
      />

      {categories.length ? (
        <div className="mt-1 flex flex-wrap gap-2">
          <Link
            href="/app/produk"
            className={`sb-chip ${!kategori ? "!border-primary-600 !bg-primary-50 !text-primary-800" : ""}`}
          >
            Semua
          </Link>
          {categories.map((category) => (
            <Link
              key={category}
              href={`/app/produk?kategori=${encodeURIComponent(category)}`}
              className={`sb-chip ${kategori === category ? "!border-primary-600 !bg-primary-50 !text-primary-800" : ""}`}
            >
              {category}
            </Link>
          ))}
        </div>
      ) : null}

      {visible.length ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((product) => (
            <Link key={product.id} href={`/produk/${product.slug}`} className="group">
              <Card className="flex h-full flex-col overflow-hidden transition-shadow group-hover:shadow-md">
                <div className="flex aspect-[16/9] items-center justify-center overflow-hidden border-b border-line bg-paper">
                  {product.image_path ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={product.image_path} alt={`Foto ${product.product_name}`} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-primary-800">
                      <Package size={34} strokeWidth={1.4} />
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">{product.category_label ?? "Produk anggota"}</span>
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="neutral">{product.category_label ?? "Produk"}</Badge>
                    <span className="text-[10px] text-muted2">{product.unit_label}</span>
                  </div>
                  <h2 className="mt-3 font-display text-[18px] font-semibold leading-snug text-ink group-hover:text-primary-800">
                    {product.product_name}
                  </h2>
                  {product.producer_label ? <div className="mt-1 text-[11px] text-muted">Oleh {product.producer_label}</div> : null}
                  {product.description ? (
                    <p className="mt-3 line-clamp-3 text-[11.5px] leading-relaxed text-muted">
                      {excerptFromRichHtml(product.description)}
                    </p>
                  ) : null}
                  <div className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-4">
                    <span className="text-[14px] font-semibold text-primary-800">
                      {product.selling_price ? formatIDR(Number(product.selling_price)) : "Hubungi pengelola"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary-700">
                      Detail <ArrowRight size={12} />
                    </span>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-6">
          <Card className="px-5 py-10">
            <EmptyState
              icon={<Store size={22} />}
              title={products.length ? "Tidak ada produk pada kategori ini" : "Belum ada produk yang tampil"}
              body={
                products.length
                  ? "Coba pilih kategori lain untuk melihat produknya."
                  : "Produk anggota tampil di sini setelah diaktifkan dan diterbitkan pengurus melalui Bidang Usaha."
              }
            />
          </Card>
        </div>
      )}

      <div className="mt-6 max-w-3xl">
        <Notice tone="info" title="Cara memesan">
          Pemesanan dibantu langsung oleh Sekretariat atau pengelola usaha kami. Katalog ini
          menampilkan produk yang sudah aktif dan diterbitkan — harga pokok dan persediaan
          tetap menjadi catatan internal Bidang Usaha.
        </Notice>
      </div>
    </div>
  );
}
