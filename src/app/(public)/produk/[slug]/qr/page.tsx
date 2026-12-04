import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { ArrowLeft, Printer, Scissors } from "lucide-react";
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
  unit_label: string;
  category_label: string | null;
}

async function findPublishedProductForLabel(slug: string): Promise<LabelProduct | null> {
  const sql = getV9Sql();
  const result = await sql`
    SELECT product.product_name, product.origin_label, product.unit_label, product.category_label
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
  const qrDataUrl = await productQrDataUrl(slug, 320);
  const targetUrl = productPublicUrl(slug);

  return (
    <div className="sb-shell py-10">
      <style>{`@page { size: A4 portrait; margin: 10mm; }`}</style>

      <nav className="print:hidden mb-5 flex items-center gap-2 text-[12px] text-muted">
        <Link href={`/produk/${encodeURIComponent(slug)}`} className="inline-flex items-center gap-1 hover:underline">
          <ArrowLeft size={13} /> Kembali ke halaman produk
        </Link>
      </nav>

      <div className="print:hidden">
        <div className="sb-label mb-2">Rancangan label cetak</div>
        <h1 className="font-display text-[26px] font-semibold text-ink">Label kemasan — {product.product_name}</h1>
        <div className="mt-3 max-w-2xl">
          <Notice tone="info" title="Keterangan jujur">
            Label di bawah memuat kode QR yang mengarah ke halaman publik produk
            ({targetUrl}). Kode ini bukan sertifikat ketertelusuran maupun sertifikasi.
            Cetak pada kertas stiker A4, potong mengikuti garis putus-putus, lalu tempel
            pada kemasan produk Anda.
          </Notice>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-ink">Cara pakai</h2>
            <ol className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-ink2">
              <li>1. Gunakan kertas stiker A4 (bisa juga kertas biasa + lem).</li>
              <li>2. Cetak halaman ini lewat menu cetak peramban (Ctrl+P), skala 100%.</li>
              <li>3. Potong mengikuti garis putus-putus — satu lembar menghasilkan 6 label.</li>
              <li>4. Tempel pada kemasan; pembeli memindai QR untuk cerita petani &amp; asal produk.</li>
            </ol>
            <div className="mt-4 flex items-center gap-2 text-[12px] text-ink2">
              <Printer size={14} /> Gunakan menu cetak peramban (Ctrl+P) untuk mencetak lembar ini.
            </div>
          </div>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/produk/contoh-label-kemasan.jpg"
              alt="Ilustrasi label kemasan yang sudah ditempel pada pouch produk"
              className="rounded-xl border border-line"
            />
            <figcaption className="mt-2 text-[10.5px] leading-relaxed text-muted">
              Ilustrasi hasil jadi pada kemasan (citra contoh, bukan foto produk asli).
            </figcaption>
          </figure>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 print:mt-0 print:gap-3 sm:grid-cols-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="flex h-[50mm] w-[88mm] max-w-full items-stretch gap-2.5 rounded-[3mm] border-[0.6mm] border-dashed border-ink2/50 bg-white p-[3mm] print:break-inside-avoid"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`Kode QR menuju halaman produk ${product.product_name}`}
              width={98}
              height={98}
              className="mt-[6mm] size-[26mm] shrink-0 rounded-[2mm] border border-line bg-white p-[1mm]"
            />
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between gap-1.5 rounded-[2mm] bg-[#127e2f] px-[2.5mm] py-[1.2mm] text-white">
                <span className="truncate text-[7pt] font-semibold tracking-[0.14em] uppercase">KWT Srikandi Buana</span>
                <span className="hidden truncate rounded-full bg-white/20 px-[1.8mm] text-[6pt] font-semibold sm:block print:block">
                  {product.category_label ?? "Produk"}
                </span>
              </div>
              <div className="mt-[1.6mm] font-display text-[9.5pt] font-semibold leading-tight text-ink">
                {lines.name}
              </div>
              <div className="mt-[0.6mm] text-[7pt] leading-snug text-ink2">
                Netto {product.unit_label} · {lines.origin}
              </div>
              <div className="mt-auto border-t border-dashed border-line pt-[1.2mm] text-[6.5pt] leading-snug text-muted">
                <span className="font-semibold text-ink2">{lines.hint}</span>
                <span className="ml-1">· pindai kode di samping.</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="print:hidden mt-6 flex items-center gap-2 text-[11px] text-muted">
        <Scissors size={13} /> Garis putus-putus adalah garis potong. Pastikan skala cetak 100% agar QR tetap terbaca.
      </div>
    </div>
  );
}
