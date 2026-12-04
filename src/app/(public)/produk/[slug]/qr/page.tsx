import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { ArrowLeft, Printer } from "lucide-react";
import { Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { productPublicUrl, productQrDataUrl, productQrLabelLines } from "@/lib/product-qr";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Label kemasan",
  robots: { index: false, follow: false },
};

interface LabelProduct {
  product_name: string;
  origin_label: string | null;
}

async function findPublishedProductForLabel(slug: string): Promise<LabelProduct | null> {
  const sql = getV9Sql();
  const result = await sql`
    SELECT product.product_name, product.origin_label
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
  return rowsFromResult<LabelProduct>(result)[0] ?? null;
}

export default async function ProductLabelSheet({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.productCatalogue) notFound();
  const { slug } = await params;
  const product = await findPublishedProductForLabel(slug);
  if (!product) notFound();

  const lines = productQrLabelLines(product.product_name, product.origin_label);
  const qrDataUrl = await productQrDataUrl(slug, 168);
  const targetUrl = productPublicUrl(slug);

  return (
    <div className="sb-shell py-10">
      <style>{`@page { size: A4 portrait; margin: 12mm; }`}</style>

      <nav className="print:hidden mb-5 flex items-center gap-2 text-[12px] text-muted">
        <Link href={`/produk/${encodeURIComponent(slug)}`} className="inline-flex items-center gap-1 hover:underline">
          <ArrowLeft size={13} /> Kembali ke halaman produk
        </Link>
      </nav>

      <div className="print:hidden">
        <h1 className="font-display text-[26px] font-semibold text-ink">Label kemasan — {product.product_name}</h1>
        <div className="mt-3 max-w-2xl">
          <Notice tone="info" title="Keterangan jujur">
            Label di bawah memuat kode QR yang mengarah ke halaman publik produk
            ({targetUrl}). Kode ini bukan sertifikat ketertelusuran maupun sertifikasi.
            Cetak, potong, dan tempel pada kemasan produk Anda.
          </Notice>
        </div>
        <div className="mt-5 flex items-center gap-2 text-[12px] text-ink2">
          <Printer size={14} /> Gunakan menu cetak peramban (Ctrl+P) untuk mencetak lembar ini.
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 print:mt-0 print:gap-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-lg border border-line bg-white p-3 print:break-inside-avoid"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`Kode QR menuju halaman produk ${product.product_name}`}
              width={112}
              height={112}
              className="shrink-0 rounded border border-line p-1"
            />
            <div className="min-w-0">
              <div className="font-display text-[13px] font-semibold leading-tight text-ink">{lines.name}</div>
              <div className="mt-0.5 text-[9.5px] leading-tight text-muted">{lines.origin}</div>
              <div className="mt-1 text-[9px] leading-tight text-ink2">{lines.hint}</div>
              <div className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-muted2">{lines.footer}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
