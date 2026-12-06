import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer, Scissors } from "lucide-react";
import { Notice } from "@/components/ui";
import { PrintPageButton } from "@/components/print-page-button";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { lotPublicUrl, lotQrDataUrl, lotQrLabelLines } from "@/lib/product-qr";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Label lot panen",
  robots: { index: false, follow: false },
};

interface LabelLot {
  lot_code: string;
  product_name: string;
  harvest_date: string | null;
}

function dateShort(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

export default async function LotLabelSheet({
  params,
}: {
  params: Promise<{ field: string; slug: string }>;
}) {
  const { field, slug } = await params;
  if (field !== "usaha") notFound();
  const identity = await requireIdentity("field:usaha:read");

  const sql = getV9Sql();
  const result = await sql`
    SELECT lot.lot_code, product.product_name, lot.harvest_date::text AS harvest_date
    FROM v9.business_product_lots AS lot
    INNER JOIN v9.business_products AS product
      ON product.id = lot.product_id
      AND product.organization_id = lot.organization_id
      AND product.field_key = lot.field_key
    WHERE lot.organization_id = ${identity.organizationId}
      AND lot.field_key = 'usaha'
      AND lot.slug = ${slug}
      AND lot.status = 'active'
      AND lot.publication_status = 'published'
    LIMIT 1
  `;
  const lot = rowsFromResult<LabelLot>(result)[0] ?? null;
  if (!lot) notFound();

  const lines = lotQrLabelLines(lot.lot_code, lot.product_name, dateShort(lot.harvest_date));
  const qrDataUrl = await lotQrDataUrl(slug, 320);
  const targetUrl = lotPublicUrl(slug);

  return (
    <div className="mx-auto max-w-4xl pb-10">
      <style>{`@page { size: A4 portrait; margin: 10mm; }`}</style>

      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/app/bidang/usaha/katalog" className="sb-btn sb-btn-ghost !h-9">
          <ArrowLeft size={14} /> Kembali ke daftar lot
        </Link>
        <PrintPageButton label="Cetak label lot" />
      </div>

      <div className="no-print">
        <div className="sb-label mb-2">Rancangan label cetak</div>
        <h1 className="font-display text-[26px] font-semibold text-ink">Label lot — {lot.lot_code}</h1>
        <div className="mt-3 max-w-2xl">
          <Notice tone="info" title="Keterangan jujur">
            Label di bawah memuat kode QR yang mengarah ke halaman publik lot
            ({targetUrl}). Kode ini bukan sertifikat ketertelusuran maupun sertifikasi.
            Cetak pada kertas stiker A4, potong mengikuti garis putus-putus, lalu tempel
            pada kemasan lot ini.
          </Notice>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-ink">Cara pakai</h2>
            <ol className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-ink2">
              <li>1. Tekan tombol Cetak label lot di atas, skala 100%.</li>
              <li>2. Potong mengikuti garis putus-putus — satu lembar menghasilkan 6 label lot.</li>
              <li>3. Tempel pada kemasan dari lot {lot.lot_code} yang sama.</li>
              <li>4. Pembeli memindai QR untuk melihat rantai petak → lot → produk.</li>
            </ol>
            <div className="mt-4 flex items-center gap-2 text-[12px] text-ink2">
              <Printer size={14} /> Halaman ini hanya untuk pengelola; pembeli cukup memindai QR pada kemasan.
            </div>
          </div>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/produk/contoh-label-kemasan.jpg"
              alt="Ilustrasi label lot yang sudah ditempel pada pouch produk"
              className="rounded-xl border border-line"
            />
            <figcaption className="mt-2 text-[10.5px] leading-relaxed text-muted">
              Ilustrasi hasil jadi pada kemasan (citra contoh, bukan foto produk asli).
            </figcaption>
          </figure>
        </div>
      </div>

      <div id="sb-generated-document-print" className="mt-8 grid grid-cols-1 gap-4 print:mt-0 print:gap-3 sm:grid-cols-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="flex h-[50mm] w-[88mm] max-w-full items-stretch gap-2.5 rounded-[3mm] border-[0.6mm] border-dashed border-ink2/50 bg-white p-[3mm] print:break-inside-avoid"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`Kode QR menuju halaman lot ${lot.lot_code}`}
              width={98}
              height={98}
              className="mt-[6mm] size-[26mm] shrink-0 rounded-[2mm] border border-line bg-white p-[1mm]"
            />
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between gap-1.5 rounded-[2mm] bg-[var(--sb-primary)] px-[2.5mm] py-[1.2mm] text-white">
                <span className="truncate text-[7pt] font-semibold tracking-[0.14em] uppercase">KWT Srikandi Buana</span>
                <span className="hidden truncate rounded-full bg-white/20 px-[1.8mm] text-[6pt] font-semibold sm:block print:block">
                  Lot panen
                </span>
              </div>
              <div className="mt-[1.4mm] font-mono text-[8pt] font-semibold text-ink">{lines.code}</div>
              <div className="mt-[0.6mm] font-display text-[9pt] font-semibold leading-tight text-ink">
                {lines.product}
              </div>
              <div className="mt-[0.4mm] text-[7pt] leading-snug text-ink2">{lines.harvest}</div>
              <div className="mt-auto border-t border-dashed border-line pt-[1.2mm] text-[6.5pt] leading-snug text-muted">
                <span className="font-semibold text-ink2">{lines.hint}</span>
                <span className="ml-1">· pindai kode di samping.</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="no-print mt-6 flex items-center gap-2 text-[11px] text-muted">
        <Scissors size={13} /> Garis putus-putus adalah garis potong. Pastikan skala cetak 100% agar QR tetap terbaca.
      </div>
    </div>
  );
}
