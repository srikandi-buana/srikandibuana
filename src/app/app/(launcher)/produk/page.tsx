import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Package, Store } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { formatIDR } from "@/lib/format";
import { excerptFromRichHtml } from "@/lib/rich-text";
import { loadKatalogProduk, type ProdukKatalogItem } from "@/lib/produk-data";
import { WorkspaceHero, HeroStat } from "@/components/workspace-hero";
import { WorkspaceTabs } from "@/components/workspace-tabs";
import { Badge, Card, EmptyState, Notice } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Produk" };

type DashboardProduct = ProdukKatalogItem;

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

  // Satu sumber data: loadKatalogProduk (src/lib/produk-data.ts).
  const products = await loadKatalogProduk();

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
      {/* Hero — widget WorkspaceHero (keluarga Jelajahi) */}
      <WorkspaceHero
        eyebrow="Jelajahi"
        title="Produk"
        description="Katalog produk anggota dan kelompok usaha di lingkungan dashboard. Detail produk dapat dibuka publik lewat label QR pada kemasan."
        chips={
          <>
            <HeroStat label="Produk tampil" value={visible.length} />
            <HeroStat label="Kategori" value={categories.length} />
          </>
        }
      />

      {categories.length ? (
        <div className="mb-5">
          <WorkspaceTabs
            ariaLabel="Penyaring kategori produk"
            items={[
              { key: "semua", label: "Semua", href: "/app/produk", active: !kategori },
              ...categories.map((category) => ({
                key: category,
                label: category,
                href: `/app/produk?kategori=${encodeURIComponent(category)}`,
                active: kategori === category,
              })),
            ]}
          />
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
