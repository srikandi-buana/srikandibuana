/**
 * public-jsonld — pembangun structured data (JSON-LD) untuk halaman publik.
 *
 * Rancangan & acceptance criteria: `docs/v10/RANCANGAN_JSONLD_PUBLIK.md` (gap G6,
 * mandat website publik §9). PRINSIP MENGIKAT:
 *  1. Structured data = CERMIN isi halaman nyata — tidak ada field yang dikarang.
 *     Harga dari DB; tanpa harga (null/0) → TANPA `offers`. `availability`,
 *     `inventoryLevel`, sertifikasi, atau rating buatan = DILARANG.
 *  2. Input kosong/null → key DIHILANGKAN (bukan string kosong).
 *  3. Murni (tanpa DB/env) — pemanggil memasok data yang SUDAH dirender di halaman.
 *  4. Halaman "belum ditetapkan" non-Bab-28 TIDAK memakai modul ini.
 *  5. Serialisasi WAJIB lewat `serializeJsonLd` (escape `<` → `\\u003c`) —
 *     mencegah breakout `</script>` dari konten CMS/DB.
 */

export interface OrganizationJsonLdInput {
  origin: string;
  legalName: string;
  alternateName?: string | null;
  logoUrl?: string | null;
  address?: string | null;
  email?: string | null;
  telephone?: string | null;
  /** Hanya tautan sosial yang TAMPIL di halaman (footer) — bukan semua yang tersimpan. */
  sameAs?: string[];
}

export interface WebsiteJsonLdInput {
  origin: string;
  name: string;
  inLanguage?: string;
}

export interface ProductJsonLdInput {
  origin: string;
  name: string;
  description?: string | null;
  /** Path/URL gambar galeri NYATA (`business_product_images`); kosong → key hilang. */
  images?: string[];
  sku?: string | null;
  category?: string | null;
  /** Produsen sebenarnya (produk anggota) — bukan otomatis nama organisasi. */
  brandName?: string | null;
  /** Harga dari DB. null/0/NaN → TANPA `offers` (bukan harga nol). */
  priceAmount?: number | null;
  /** Rating NYATA yang tampil di halaman; count 0 → TANPA `aggregateRating`. */
  ratingValue?: number | null;
  ratingCount?: number | null;
}

export interface BreadcrumbItemInput {
  name: string;
  /** Path relatif ("/produk/x") atau URL absolut. */
  path: string;
}

export function absolutize(origin: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = origin.replace(/\/$/, "");
  return base + (pathOrUrl.startsWith("/") ? pathOrUrl : "/" + pathOrUrl);
}

export function buildOrganizationJsonLd(input: OrganizationJsonLdInput): Record<string, unknown> {
  const node: Record<string, unknown> = {
    "@type": "Organization",
    name: input.legalName,
    url: input.origin,
  };
  if (input.alternateName) node.alternateName = input.alternateName;
  if (input.logoUrl) node.logo = absolutize(input.origin, input.logoUrl);
  if (input.address) {
    node.address = {
      "@type": "PostalAddress",
      streetAddress: input.address,
      addressCountry: "ID",
    };
  }
  if (input.email) node.email = input.email;
  if (input.telephone) node.telephone = input.telephone;
  const sameAs = (input.sameAs ?? []).filter((href) => /^https?:\/\//i.test(href));
  if (sameAs.length > 0) node.sameAs = sameAs;
  return node;
}

export function buildWebsiteJsonLd(input: WebsiteJsonLdInput): Record<string, unknown> {
  return {
    "@type": "WebSite",
    name: input.name,
    url: input.origin,
    inLanguage: input.inLanguage ?? "id-ID",
  };
}

export function buildProductJsonLd(input: ProductJsonLdInput): Record<string, unknown> {
  const node: Record<string, unknown> = {
    "@type": "Product",
    name: input.name,
  };
  if (input.description) node.description = input.description;
  const images = (input.images ?? []).filter((path) => path.trim().length > 0);
  if (images.length > 0) node.image = images.map((path) => absolutize(input.origin, path));
  if (input.sku) node.sku = input.sku;
  if (input.category) node.category = input.category;
  if (input.brandName) node.brand = { "@type": "Brand", name: input.brandName };
  const price = input.priceAmount;
  if (typeof price === "number" && Number.isFinite(price) && price > 0) {
    // Harga NYATA dari DB. TIDAK ada availability/inventoryLevel — stok tidak
    // diklaim di halaman ("Sebelum pesanan disepakati, ketersediaan …").
    node.offers = {
      "@type": "Offer",
      priceCurrency: "IDR",
      price: String(price),
    };
  }
  const ratingCount = input.ratingCount ?? 0;
  const ratingValue = input.ratingValue ?? 0;
  if (
    typeof ratingCount === "number" &&
    Number.isFinite(ratingCount) &&
    ratingCount > 0 &&
    typeof ratingValue === "number" &&
    Number.isFinite(ratingValue) &&
    ratingValue > 0
  ) {
    // Skala nyata formulir ulasan produk = 1..5 ("dari 5" di product-review-form).
    node.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue,
      ratingCount,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return node;
}

export function buildBreadcrumbJsonLd(
  origin: string,
  items: BreadcrumbItemInput[],
): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absolutize(origin, item.path),
    })),
  };
}

/** Bungkus node-node menjadi satu `@graph` berkonteks schema.org. */
export function jsonLdGraph(nodes: Record<string, unknown>[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": nodes,
  };
}

/** Serialisasi AMAN: `<` → `\\u003c` agar konten tak bisa keluar dari tag script. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
