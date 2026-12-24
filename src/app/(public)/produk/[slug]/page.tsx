import { RichTextContent } from "@/components/rich-text-content";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { ArrowLeft, Package, Store } from "lucide-react";
import { Badge, Card, EmptyState, Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { loadPublicData } from "@/lib/public-data";
import { PublicDataUnavailable } from "@/components/public-data-unavailable";
import { productQrDataUrl } from "@/lib/product-qr";
import { ProductGallery, type ProductImageItem } from "@/components/product-gallery";
import { ProductReviewForm } from "@/components/product-review-form";
import { JsonLd } from "@/components/json-ld";
import {
  buildBreadcrumbJsonLd,
  buildProductJsonLd,
  jsonLdGraph,
} from "@/lib/public-jsonld";

export const dynamic = "force-dynamic";
const SITE_ORIGIN = new URL(process.env.APP_URL || "https://srikandibuana.vercel.app").origin;

interface PublicProduct {
  id: string;
  slug: string;
  reference_no: string;
  product_name: string;
  category_label: string | null;
  product_kind: "physical" | "service";
  unit_label: string;
  selling_price: string;
  description: string | null;
  producer_label: string | null;
  origin_label: string | null;
  farmer_story: string | null;
  partner_labels: string[];
}

async function findPublishedProduct(slug: string) {
  return loadPublicData(
    "product-detail",
    async () => {
      const sql = getV9Sql();
      const result = await sql`
        SELECT
          product.id::text AS id,
          product.slug,
          product.reference_no,
          product.product_name,
          product.category_label,
          product.product_kind,
          product.unit_label,
          product.selling_price::text AS selling_price,
          product.description,
          product.producer_label,
          product.origin_label,
          product.farmer_story,
          product.partner_labels
        FROM v9.business_products AS product
        INNER JOIN v9.organizations AS organization
          ON organization.id = product.organization_id
        WHERE organization.slug = 'srikandi-buana'
          AND organization.status = 'active'
          AND product.field_key = 'usaha'
          AND product.slug = ${slug}
          AND product.status = 'active'
          AND product.publication_status = 'published'
        LIMIT 1
      `;
      return rowsFromResult<PublicProduct>(result)[0] ?? null;
    },
    null as PublicProduct | null,
  );
}

function priceLabel(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount)
    : "Hubungi Sekretariat untuk informasi harga";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.productCatalogue) return { title: "Informasi tidak tersedia" };
  const { slug } = await params;
  const lookup = await findPublishedProduct(slug);
  if (lookup.unavailable) {
    return {
      title: "Informasi produk sedang tidak tersedia",
      description: "Informasi produk kami sedang tidak dapat dimuat. Silakan coba lagi nanti.",
    };
  }
  const product = lookup.data;
  if (!product) return { title: "Produk tidak ditemukan" };
  return {
    title: product.product_name,
    description: product.description ?? `Informasi produk ${product.product_name} dari KWT Srikandi Buana.`,
  };
}

export default async function ProductDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.productCatalogue) notFound();
  const { slug } = await params;
  const lookup = await findPublishedProduct(slug);
  if (lookup.unavailable) {
    return (
      <div className="sb-shell py-10">
        <PublicDataUnavailable
          resource="Informasi produk"
          retryHref={`/produk/${encodeURIComponent(slug)}`}
        />
      </div>
    );
  }
  const product = lookup.data;
  if (!product) notFound();

  const relatedResult = await loadPublicData(
    "related-products",
    async () => {
      if (!product.category_label) return [];
      const sql = getV9Sql();
      const result = await sql`
        SELECT id::text AS id, slug, product_name, category_label, unit_label, selling_price::text AS selling_price
        FROM v9.business_products
        WHERE organization_id = (
          SELECT id FROM v9.organizations
          WHERE slug = 'srikandi-buana' AND status = 'active'
          LIMIT 1
        )
          AND field_key = 'usaha'
          AND publication_status = 'published'
          AND status = 'active'
          AND category_label = ${product.category_label}
          AND id <> ${product.id}::uuid
        ORDER BY product_name
        LIMIT 3
      `;
      return rowsFromResult<Pick<PublicProduct, "id" | "slug" | "product_name" | "category_label" | "unit_label" | "selling_price">>(result);
    },
    [] as Pick<PublicProduct, "id" | "slug" | "product_name" | "category_label" | "unit_label" | "selling_price">[],
  );
  const related = relatedResult.data;
  const qrDataUrl = await productQrDataUrl(product.slug);
  const gallerySql = getV9Sql();
  const galleryResult = await gallerySql`
    SELECT id::text AS id, image_path, alt_text, caption
    FROM v9.business_product_images
    WHERE product_id = ${product.id}
    ORDER BY position, created_at
    LIMIT 10
  `;
  const images = rowsFromResult<ProductImageItem>(galleryResult);
  const lotsResult = await gallerySql`
    SELECT lot.lot_code, lot.slug, lot.harvest_date::text AS harvest_date,
      lot.plot_label, lot.quantity_label
    FROM v9.business_product_lots AS lot
    WHERE lot.product_id = ${product.id}
      AND lot.status = 'active'
      AND lot.publication_status = 'published'
    ORDER BY lot.harvest_date DESC NULLS LAST
    LIMIT 6
  `;
  const lots = rowsFromResult<{
    lot_code: string;
    slug: string;
    harvest_date: string | null;
    plot_label: string | null;
    quantity_label: string | null;
  }>(lotsResult);

  const reviewsResult = await gallerySql`
    SELECT id::text AS id, reviewer_name, rating, body, created_at::text AS created_at
    FROM v9.business_product_reviews
    WHERE product_id = ${product.id}
      AND status = 'published'
    ORDER BY created_at DESC
    LIMIT 20
  `;
  const reviews = rowsFromResult<{
    id: string;
    reviewer_name: string;
    rating: number;
    body: string;
    created_at: string;
  }>(reviewsResult);
  const ratingResult = await gallerySql`
    SELECT count(*)::int AS jumlah, COALESCE(round(avg(rating)::numeric, 1), 0)::text AS rerata
    FROM v9.business_product_reviews
    WHERE product_id = ${product.id}
      AND status = 'published'
  `;
  const ratingSummary = rowsFromResult<{ jumlah: number; rerata: string }>(ratingResult)[0] ?? { jumlah: 0, rerata: "0" };

  // Structured data (G6) — cermin data yang SUDAH dirender di halaman ini.
  // `offers` hanya bila harga NYATA > 0; tanpa availability/stok/sertifikasi;
  // aggregateRating hanya dari ulasan published yang tampil di atas.
  const productJsonLd = jsonLdGraph([
    buildProductJsonLd({
      origin: SITE_ORIGIN,
      name: product.product_name,
      description:
        product.description ?? `Informasi produk ${product.product_name} dari KWT Srikandi Buana.`,
      images: images.map((image) => image.image_path),
      sku: product.reference_no,
      category: product.category_label,
      brandName: product.producer_label,
      priceAmount: Number(product.selling_price),
      ratingValue: Number(ratingSummary.rerata),
      ratingCount: ratingSummary.jumlah,
    }),
    buildBreadcrumbJsonLd(SITE_ORIGIN, [
      { name: "Beranda", path: "/" },
      { name: "Produk", path: "/produk" },
      { name: product.product_name, path: "/produk/" + product.slug },
    ]),
  ]);

  return (
    <div className="sb-shell py-10">
      <JsonLd data={productJsonLd} />
      <nav className="mb-5 flex items-center gap-2 text-[12px] text-muted">
        <Link href="/produk" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft size={13} /> Daftar produk</Link>
        <span>/</span>
        <span className="text-ink2">{product.product_name}</span>
      </nav>

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)]">
        {images.length ? (
          <Card className="h-fit bg-paper p-4">
            <ProductGallery images={images} productName={product.product_name} />
          </Card>
        ) : (
          <Card className="flex min-h-[300px] flex-col items-center justify-center bg-paper p-8 text-center">
            <div className="flex size-20 items-center justify-center rounded-full border border-line bg-white text-primary-800">
              {product.product_kind === "physical" ? <Package size={34} strokeWidth={1.4} /> : <Store size={32} strokeWidth={1.4} />}
            </div>
            <div className="mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted2">{product.reference_no}</div>
            <div className="mt-2 font-display text-[20px] font-semibold text-ink">{product.product_name}</div>
            <div className="mt-1 text-[11px] text-muted">{product.category_label ?? "Produk anggota"}</div>
          </Card>
        )}

        <div>
          <Badge tone="neutral">{product.category_label ?? "Produk"}</Badge>
          <h1 className="mt-3 font-display text-[32px] font-semibold leading-tight text-ink sm:text-[38px]">{product.product_name}</h1>
          <p className="mt-2 text-[12px] text-muted">
            {product.producer_label ? <>Diproduksi oleh <span className="font-semibold text-ink2">{product.producer_label}</span> · </> : null}
            {product.origin_label ? <>Asal <span className="font-semibold text-ink2">{product.origin_label}</span> · </> : null}
            {product.unit_label}
          </p>
          <div className="mt-5 font-display text-[26px] font-semibold text-primary-800">{priceLabel(product.selling_price)}</div>
          {product.description ? <RichTextContent value={product.description} className="mt-4 max-w-lg text-ink2" /> : null}
          <div className="mt-6">
            <Notice tone="info" title="Konfirmasi pesanan">
              Sebelum pesanan disepakati, ketersediaan, harga akhir, dan jadwal pengiriman akan
              kami konfirmasi bersama Anda. Stok gudang tidak kami tampilkan di sini.
            </Notice>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/kontak?tujuan=produk" className="sb-btn sb-btn-primary">Hubungi Sekretariat</Link>
            <Link href="/produk" className="sb-btn sb-btn-outline">Kembali ke daftar produk</Link>
          </div>
          <dl className="mt-7 grid grid-cols-2 gap-3 border-t border-line pt-5 text-[12px]">
            <div><dt className="text-muted">Kategori</dt><dd className="font-semibold text-ink2">{product.category_label ?? "Produk anggota"}</dd></div>
            <div><dt className="text-muted">Kemasan / satuan</dt><dd className="font-semibold text-ink2">{product.unit_label}</dd></div>
            <div><dt className="text-muted">Pelaku usaha</dt><dd className="font-semibold text-ink2">{product.producer_label ?? "Belum dicatat"}</dd></div>
            <div><dt className="text-muted">Asal usaha</dt><dd className="font-semibold text-ink2">{product.origin_label ?? "Belum dicatat"}</dd></div>
            <div><dt className="text-muted">Asal organisasi</dt><dd className="font-semibold text-ink2">KWT Srikandi Buana</dd></div>
          </dl>

          {product.farmer_story ? (
            <section aria-label="Cerita petani" className="mt-8 border-t border-line pt-5">
              <h2 className="font-display text-[18px] font-semibold text-ink">Cerita dari kebun</h2>
              <RichTextContent value={product.farmer_story} className="mt-2 max-w-lg text-ink2" />
            </section>
          ) : null}

          {product.partner_labels.length ? (
            <section aria-label="Mitra dan sertifikasi" className="mt-8 border-t border-line pt-5">
              <h2 className="font-display text-[18px] font-semibold text-ink">Mitra &amp; sertifikasi</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {product.partner_labels.map((label) => (
                  <Badge key={label} tone="neutral">{label}</Badge>
                ))}
              </div>
              <p className="mt-2 max-w-lg text-[11px] leading-relaxed text-muted">
                Keterangan mitra yang dicatat oleh kelompok. Label ini bukan sertifikat ketertelusuran
                dan tidak menyatakan status sertifikasi resmi.
              </p>
            </section>
          ) : null}

          <section aria-label="QR kemasan" className="mt-8 border-t border-line pt-5">
            <h2 className="font-display text-[18px] font-semibold text-ink">QR kemasan</h2>
            <div className="mt-3 flex items-start gap-4">
              <img src={qrDataUrl} alt={`Kode QR menuju halaman produk ${product.product_name}`} width={132} height={132} className="rounded-lg border border-line bg-white p-1.5" />
              <div className="min-w-0">
                <p className="text-[12px] leading-relaxed text-ink2">
                  Kode tercetak pada kemasan. Pindai untuk membuka halaman ini lengkap dengan cerita
                  petani dan asal usaha produk. Lembar label siap cetak tersedia di dashboard pengelola.
                </p>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Kode ini menaut ke halaman publik produk; bukan sertifikat ketertelusuran.
            </p>
          </section>

          {lots.length ? (
            <section aria-label="Riwayat lot panen" className="mt-8 border-t border-line pt-5">
              <h2 className="font-display text-[18px] font-semibold text-ink">Riwayat lot panen</h2>
              <ul className="mt-3 space-y-2">
                {lots.map((lot) => (
                  <li key={lot.slug} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                    <Link href={`/lot/${lot.slug}`} className="font-semibold text-primary-700 underline">{lot.lot_code}</Link>
                    <span className="text-muted">
                      · panen {lot.harvest_date ? new Date(`${lot.harvest_date}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "belum dicatat"}
                      {lot.plot_label ? ` · ${lot.plot_label}` : ""}
                      {lot.quantity_label ? ` · ${lot.quantity_label}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Rantai petak → lot → produk dicatat kelompok; bukan sertifikat ketertelusuran.
              </p>
            </section>
          ) : null}
        </div>
      </div>

      <section aria-label="Ulasan pembeli" className="mt-14 border-t border-line pt-8">
        <h2 className="font-display text-[22px] font-semibold text-ink">Ulasan pembeli</h2>
        <p className="mt-1 text-[12px] text-muted">
          {ratingSummary.jumlah > 0
            ? `Rerata ${ratingSummary.rerata} dari 5 · ${ratingSummary.jumlah} ulasan yang telah dimoderasi.`
            : "Belum ada ulasan yang tayang untuk produk ini."}
        </p>
        {reviews.length ? (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {reviews.map((ulasan) => (
              <li key={ulasan.id} className="rounded-sb-sm border border-line bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[12.5px] font-semibold text-ink">{ulasan.reviewer_name}</div>
                  <div className="text-[11px] text-[var(--sb-warning)]" aria-label={`Penilaian ${ulasan.rating} dari 5`}>
                    {"★".repeat(ulasan.rating)}
                    <span className="text-line">{"★".repeat(5 - ulasan.rating)}</span>
                  </div>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-ink2">{ulasan.body}</p>
                <div className="mt-2 text-[10.5px] text-muted">
                  {new Date(ulasan.created_at).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-8 rounded-sb-sm border border-line bg-paper p-5">
          <h3 className="font-display text-[16px] font-semibold text-ink">Tulis ulasan</h3>
          <p className="mt-1 text-[11.5px] text-muted">
            Ulasan Anda tayang setelah melalui moderasi petugas. Anda tidak perlu membuat akun.
          </p>
          <div className="mt-4">
            <ProductReviewForm slug={product.slug} productName={product.product_name} />
          </div>
        </div>
      </section>

      {related.length ? (
        <section className="mt-14">
          <h2 className="font-display text-[22px] font-semibold text-ink">Produk dalam kategori yang sama</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {related.map((item) => (
              <Link key={item.id} href={`/produk/${item.slug}`} className="group">
                <Card className="h-full p-4 transition-shadow group-hover:shadow-md">
                  <Badge tone="neutral">{item.category_label ?? "Produk"}</Badge>
                  <div className="mt-3 font-display text-[16px] font-semibold text-ink group-hover:text-primary-800">{item.product_name}</div>
                  <div className="mt-1 text-[10.5px] text-muted">{item.unit_label}</div>
                  <div className="mt-3 text-[13px] font-semibold text-primary-800">{priceLabel(item.selling_price)}</div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
