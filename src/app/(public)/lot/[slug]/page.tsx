import { RichTextContent } from "@/components/rich-text-content";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { ArrowLeft, MapPin, Package } from "lucide-react";
import { Badge, Card, Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { loadPublicData } from "@/lib/public-data";
import { PublicDataUnavailable } from "@/components/public-data-unavailable";
import { lotQrDataUrl, lotPublicUrl } from "@/lib/product-qr";

export const dynamic = "force-dynamic";

interface PublicLot {
  id: string;
  lot_code: string;
  slug: string;
  harvest_date: string | null;
  plot_label: string | null;
  geo_point: string | null;
  geo_polygon: string | null;
  quantity_label: string | null;
  notes: string | null;
  product_name: string;
  product_slug: string;
  product_origin: string | null;
}

async function findPublishedLot(slug: string) {
  return loadPublicData(
    "lot-detail",
    async () => {
      const sql = getV9Sql();
      const result = await sql`
        SELECT
          lot.id::text AS id, lot.lot_code, lot.slug,
          lot.harvest_date::text AS harvest_date,
          lot.plot_label, lot.geo_point, lot.geo_polygon,
          lot.quantity_label, lot.notes,
          product.product_name, product.slug AS product_slug,
          product.origin_label AS product_origin
        FROM v9.business_product_lots AS lot
        INNER JOIN v9.business_products AS product
          ON product.id = lot.product_id
          AND product.organization_id = lot.organization_id
          AND product.field_key = lot.field_key
        INNER JOIN v9.organizations AS organization
          ON organization.id = lot.organization_id
        WHERE organization.slug = 'srikandi-buana'
          AND organization.status = 'active'
          AND lot.field_key = 'usaha'
          AND lot.slug = ${slug}
          AND lot.status = 'active'
          AND lot.publication_status = 'published'
        LIMIT 1
      `;
      return rowsFromResult<PublicLot>(result)[0] ?? null;
    },
    null as PublicLot | null,
  );
}

function dateLabel(value: string | null): string {
  if (!value) return "Belum dicatat";
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.productCatalogue) return { title: "Informasi tidak tersedia" };
  const { slug } = await params;
  const lookup = await findPublishedLot(slug);
  if (lookup.unavailable) {
    return {
      title: "Informasi lot sedang tidak tersedia",
      description: "Informasi lot panen kami sedang tidak dapat dimuat. Silakan coba lagi nanti.",
    };
  }
  const lot = lookup.data;
  if (!lot) return { title: "Lot tidak ditemukan" };
  return {
    title: `Lot ${lot.lot_code} — ${lot.product_name}`,
    description: `Riwayat lot panen ${lot.product_name} (${lot.lot_code}) dari KWT Srikandi Buana.`,
  };
}

export default async function LotDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.productCatalogue) notFound();
  const { slug } = await params;
  const lookup = await findPublishedLot(slug);
  if (lookup.unavailable) {
    return (
      <div className="sb-shell py-10">
        <PublicDataUnavailable resource="Informasi lot panen" retryHref={`/lot/${encodeURIComponent(slug)}`} />
      </div>
    );
  }
  const lot = lookup.data;
  if (!lot) notFound();

  const qrDataUrl = await lotQrDataUrl(lot.slug);
  const targetUrl = lotPublicUrl(lot.slug);

  return (
    <div className="sb-shell py-10">
      <nav className="mb-5 flex items-center gap-2 text-[12px] text-muted">
        <Link href="/produk" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft size={13} /> Daftar produk</Link>
        <span>/</span>
        <Link href={`/produk/${lot.product_slug}`} className="hover:underline">{lot.product_name}</Link>
        <span>/</span>
        <span className="text-ink2">Lot {lot.lot_code}</span>
      </nav>

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
        <div>
          <Badge tone="neutral">Lot panen</Badge>
          <h1 className="mt-3 font-display text-[32px] font-semibold leading-tight text-ink sm:text-[38px]">
            {lot.lot_code}
          </h1>
          <p className="mt-2 text-[13px] text-muted">
            Bagian dari <Link href={`/produk/${lot.product_slug}`} className="font-semibold text-primary-700 underline">{lot.product_name}</Link>
            {lot.product_origin ? <> · {lot.product_origin}</> : null}
          </p>

          <section aria-label="Rantai ketertelusuran" className="mt-7">
            <h2 className="font-display text-[18px] font-semibold text-ink">Rantai ketertelusuran</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-line bg-paper p-3">
                <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted2">Petak</div>
                <div className="mt-1 text-[12px] font-semibold leading-snug text-ink2">{lot.plot_label ?? "Belum dicatat"}</div>
              </div>
              <div className="rounded-xl border border-line bg-paper p-3">
                <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted2">Lot</div>
                <div className="mt-1 text-[12px] font-semibold leading-snug text-ink2">{lot.lot_code}</div>
              </div>
              <div className="rounded-xl border border-line bg-paper p-3">
                <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted2">Produk</div>
                <div className="mt-1 text-[12px] font-semibold leading-snug text-ink2">{lot.product_name}</div>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Keterangan dicatat apa adanya oleh kelompok; rantai ini bukan sertifikat ketertelusuran.
            </p>
          </section>

          <dl className="mt-7 grid grid-cols-2 gap-3 border-t border-line pt-5 text-[12px]">
            <div><dt className="text-muted">Tanggal panen</dt><dd className="font-semibold text-ink2">{dateLabel(lot.harvest_date)}</dd></div>
            <div><dt className="text-muted">Volume</dt><dd className="font-semibold text-ink2">{lot.quantity_label ?? "Belum dicatat"}</dd></div>
            <div><dt className="text-muted">Petak / lokasi</dt><dd className="font-semibold text-ink2">{lot.plot_label ?? "Belum dicatat"}</dd></div>
            <div><dt className="text-muted">Geolokasi</dt><dd className="font-semibold text-ink2">{lot.geo_point ?? "Belum dicatat"}</dd></div>
          </dl>

          {lot.notes ? (
            <section aria-label="Catatan lot" className="mt-7 border-t border-line pt-5">
              <h2 className="font-display text-[18px] font-semibold text-ink">Catatan panen</h2>
              <RichTextContent value={lot.notes} className="mt-2 max-w-lg text-ink2" />
            </section>
          ) : null}
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="font-display text-[16px] font-semibold text-ink">QR lot panen</h2>
            <div className="mt-3 flex items-start gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataUrl} alt={`Kode QR menuju halaman lot ${lot.lot_code}`} width={120} height={120} className="rounded-lg border border-line bg-white p-1.5" />
              <div className="min-w-0">
                <p className="text-[12px] leading-relaxed text-ink2">
                  Pindai untuk membuka halaman ini. Gunakan label lot pada kemasan per panen.
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                  Lembar label siap cetak tersedia di dashboard pengelola.
                </p>
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              {targetUrl} — kode ini menaut ke halaman publik lot; bukan sertifikat ketertelusuran.
            </p>
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-[12px] text-ink2"><MapPin size={14} /> {lot.plot_label ?? "Petak belum dicatat"}</div>
            <div className="mt-2 flex items-center gap-2 text-[12px] text-ink2"><Package size={14} /> Produk: {lot.product_name}</div>
            <Link href={`/produk/${lot.product_slug}`} className="mt-3 inline-block sb-btn sb-btn-outline">Buka halaman produk</Link>
          </Card>
        </div>
      </div>

      <div className="mt-10">
        <Notice tone="info" title="Keterangan jujur">
          Data lot ini adalah catatan panen yang diisi kelompok. Halaman ini tidak menyatakan status
          sertifikasi maupun jaminan ketertelusuran pihak ketiga.
        </Notice>
      </div>
    </div>
  );
}
