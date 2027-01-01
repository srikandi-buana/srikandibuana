#!/usr/bin/env node
/**
 * test-public-jsonld.mjs — structured data JSON-LD halaman publik (gap G6).
 *
 * Rancangan + acceptance criteria: `docs/v10/RANCANGAN_JSONLD_PUBLIK.md`.
 *  (a) Organization/WebSite/Product/Breadcrumb memetakan input → schema.org jujur;
 *  (b) input kosong → key DIHILANGKAN (bukan string kosong);
 *  (c) harga null/0 → TANPA offers; TIDAK PERNAH ada availability/inventoryLevel/
 *      sertifikasi buatan; aggregateRating hanya dari ulasan nyata (count > 0);
 *  (d) serialisasi aman: `<` → \u003c (anti breakout `</script>`);
 *  (e) kontrak sumber-teks: 3 halaman publik memasang builder; halaman kebijakan
 *      ("belum ditetapkan" non-Bab-28) TIDAK disentuh.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const read = (p) => readFileSync(resolve(p), "utf8");
const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  ).toString("base64");

let passed = 0;
const ok = (label) => {
  passed++;
  console.log("✓", label);
};

const lib = await import(moduleUrl(read("src/lib/public-jsonld.ts")));
const {
  absolutize,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  buildProductJsonLd,
  buildBreadcrumbJsonLd,
  jsonLdGraph,
  serializeJsonLd,
} = lib;

const ORIGIN = "https://srikandibuana.vercel.app";

// ── T1: Organization lengkap ──────────────────────────────────────────────────
{
  const node = buildOrganizationJsonLd({
    origin: ORIGIN,
    legalName: "KWT Srikandi Buana",
    alternateName: "Srikandi Buana",
    logoUrl: "/brand/wordmark-alpha.png",
    address: "Desa Ngadimulyo, Kec. Kedu, Kab. Temanggung, Jawa Tengah",
    email: "kontak@example.org",
    telephone: "08123456789",
    sameAs: ["https://instagram.com/srikandibuana", "bukan-url"],
  });
  assert.equal(node["@type"], "Organization");
  assert.equal(node.name, "KWT Srikandi Buana");
  assert.equal(node.alternateName, "Srikandi Buana");
  assert.equal(node.logo, ORIGIN + "/brand/wordmark-alpha.png");
  assert.equal(node.address["@type"], "PostalAddress");
  assert.equal(node.address.addressCountry, "ID");
  assert.equal(node.email, "kontak@example.org");
  assert.deepEqual(node.sameAs, ["https://instagram.com/srikandibuana"]); // non-http dibuang
  ok("T1 Organization: input lengkap → field persis, sameAs hanya URL http(s)");
}

// ── T2: input kosong → key hilang ─────────────────────────────────────────────
{
  const node = buildOrganizationJsonLd({
    origin: ORIGIN,
    legalName: "KWT Srikandi Buana",
    alternateName: null,
    logoUrl: null,
    address: null,
    email: null,
    telephone: "",
    sameAs: [],
  });
  for (const key of ["alternateName", "logo", "address", "email", "telephone", "sameAs"]) {
    assert.equal(key in node, false, `key ${key} harus hilang`);
  }
  const web = buildWebsiteJsonLd({ origin: ORIGIN, name: "Srikandi Buana" });
  assert.equal(web.inLanguage, "id-ID");
  assert.equal("@type" in web && web["@type"] === "WebSite", true);
  ok("T2 input kosong → key dihilangkan (bukan string kosong); WebSite default id-ID");
}

// ── T3/T4: aturan harga — offers hanya bila nyata > 0 ─────────────────────────
{
  for (const priceAmount of [null, undefined, 0, -5, Number.NaN]) {
    const node = buildProductJsonLd({ origin: ORIGIN, name: "Produk X", priceAmount });
    assert.equal("offers" in node, false, `harga ${priceAmount} → tanpa offers`);
  }
  const dariNol = buildProductJsonLd({ origin: ORIGIN, name: "Produk X", priceAmount: Number("0") });
  assert.equal("offers" in dariNol, false);
  ok("T3 harga null/undefined/0/negatif/NaN → TANPA offers (bukan harga nol)");
}
{
  const node = buildProductJsonLd({ origin: ORIGIN, name: "Produk Y", priceAmount: 15000 });
  assert.deepEqual(node.offers, { "@type": "Offer", priceCurrency: "IDR", price: "15000" });
  ok("T4 harga 15000 → Offer IDR \"15000\" persis");
}

// ── Kejujuran mutlak: tidak pernah ada field terlarang ───────────────────────
{
  const node = buildProductJsonLd({
    origin: ORIGIN,
    name: "Produk Z",
    description: "Deskripsi",
    images: ["/images/a.jpg", ""],
    sku: "REF-001",
    category: "Pangan",
    brandName: "Kelompok Tani Rejo",
    priceAmount: 25000,
    ratingValue: 4.5,
    ratingCount: 2,
  });
  assert.deepEqual(node.image, [ORIGIN + "/images/a.jpg"]); // string kosong dibuang
  assert.equal(node.sku, "REF-001");
  assert.deepEqual(node.brand, { "@type": "Brand", name: "Kelompok Tani Rejo" });
  assert.equal(node.aggregateRating.ratingValue, 4.5);
  assert.equal(node.aggregateRating.ratingCount, 2);
  const keys = JSON.stringify(node);
  for (const terlarang of ["availability", "inventoryLevel", "certification", "review\"", "aggregateRatingBuatan"]) {
    assert.equal(keys.includes(terlarang), false, `tidak boleh ada ${terlarang}`);
  }
  ok("Produk lengkap: image/sku/category/brand/aggregateRating nyata; tanpa availability/stok/sertifikasi/ulasan buatan");
}
{
  const tanpaUlasan = buildProductJsonLd({ origin: ORIGIN, name: "P", ratingValue: 0, ratingCount: 0 });
  assert.equal("aggregateRating" in tanpaUlasan, false);
  const countNol = buildProductJsonLd({ origin: ORIGIN, name: "P", ratingValue: 4.9, ratingCount: 0 });
  assert.equal("aggregateRating" in countNol, false);
  ok("aggregateRating hanya dari ulasan nyata (count > 0)");
}

// ── T5: serialisasi aman anti-breakout </script> ──────────────────────────────
{
  const jahat = buildProductJsonLd({
    origin: ORIGIN,
    name: '</script><img src=x onerror=alert(1)>',
    description: "a < b </script>",
  });
  const graph = jsonLdGraph([jahat]);
  assert.equal(graph["@context"], "https://schema.org");
  const out = serializeJsonLd(graph);
  assert.equal(out.includes("<"), false, "tidak boleh ada '<' mentah");
  assert.equal(out.includes("\\u003c/script>"), true);
  assert.doesNotThrow(() => JSON.parse(out)); // tetap JSON valid
  ok("T5 serialisasi: '<' → \\u003c, tanpa '<' mentah, JSON tetap valid");
}

// ── T6: breadcrumb ────────────────────────────────────────────────────────────
{
  const node = buildBreadcrumbJsonLd(ORIGIN, [
    { name: "Beranda", path: "/" },
    { name: "Produk", path: "/produk" },
    { name: "Produk A", path: "/produk/produk-a" },
  ]);
  assert.equal(node["@type"], "BreadcrumbList");
  assert.equal(node.itemListElement.length, 3);
  assert.deepEqual(
    node.itemListElement.map((i) => [i.position, i.item]),
    [
      [1, ORIGIN + "/"],
      [2, ORIGIN + "/produk"],
      [3, ORIGIN + "/produk/produk-a"],
    ],
  );
  assert.equal(absolutize(ORIGIN, "https://contoh.id/x"), "https://contoh.id/x");
  ok("T6 breadcrumb: posisi 1..n + URL absolut; URL absolut tidak digandakan");
}

// ── T7: kontrak sumber-teks — 3 halaman memasang; kebijakan tak disentuh ─────
{
  const beranda = read("src/app/(public)/page.tsx");
  assert.match(beranda, /buildOrganizationJsonLd/);
  assert.match(beranda, /buildWebsiteJsonLd/);
  assert.match(beranda, /<JsonLd data=\{berandaJsonLd\}/);
  assert.match(beranda, /showSocial[\s\S]{0,120}social\.enabled/); // sameAs = yang tampil

  const produk = read("src/app/(public)/produk/page.tsx");
  assert.match(produk, /buildBreadcrumbJsonLd/);
  assert.match(produk, /<JsonLd/);

  const detail = read("src/app/(public)/produk/[slug]/page.tsx");
  assert.match(detail, /buildProductJsonLd/);
  assert.match(detail, /<JsonLd data=\{productJsonLd\}/);
  assert.match(detail, /priceAmount: Number\(product\.selling_price\)/);
  assert.match(detail, /images\.map\(\(image\) => image\.image_path\)/);

  const kebijakanDir = read("src/app/(public)/privasi/page.tsx");
  assert.equal(/jsonld|JsonLd/.test(kebijakanDir), false, "halaman privasi (dilindungi) tidak boleh memakai JSON-LD");
  const syaratDir = read("src/app/(public)/syarat/page.tsx");
  assert.equal(/jsonld|JsonLd/.test(syaratDir), false, "halaman syarat (dilindungi) tidak boleh memakai JSON-LD");
  ok("T7 kontrak sumber: beranda/produk/detail memakai builder; halaman privasi & syarat TIDAK disentuh");
}

console.log(`\nPASS · test-public-jsonld (${passed} pemeriksaan, 7 kelompok)`);
