/**
 * Verifikasi kontrak Horizon 2 — lot panen (petak → lot → produk).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const migration = readFileSync(`${root}db/migrations/0062_business_product_lots.sql`, "utf8");
const lotActions = readFileSync(`${root}src/app/actions/business-lots.ts`, "utf8");
const catalog = readFileSync(`${root}src/app/actions/business-catalog.ts`, "utf8");
const lotSection = readFileSync(`${root}src/components/field-business-lot-section.tsx`, "utf8");
const lotPage = readFileSync(`${root}src/app/(public)/lot/[slug]/page.tsx`, "utf8");
const lotLabel = readFileSync(`${root}src/app/app/(area)/bidang/[field]/label/lot/[slug]/page.tsx`, "utf8");
const lotQrRedirect = readFileSync(`${root}src/app/(public)/lot/[slug]/qr/page.tsx`, "utf8");
const productDetail = readFileSync(`${root}src/app/(public)/produk/[slug]/page.tsx`, "utf8");
const productQr = readFileSync(`${root}src/lib/product-qr.ts`, "utf8");
const seed = readFileSync(`${root}db/seeds/0003_sample_product_lots.sql`, "utf8");

// Migrasi 0062: tabel lot + penguncian riwayat + aturan publikasi.
assert.match(migration, /business_product_lots/);
assert.match(migration, /ON DELETE RESTRICT/);
assert.match(migration, /business_product_lots_publication_ck/);
assert.match(migration, /geo_polygon/);
assert.match(migration, /0062_business_product_lots\.sql/);

// Aksi lot: penjaga izin, jejak audit lengkap, validasi tanggal & kode.
assert.match(lotActions, /requireIdentity\("field:usaha:manage"\)/);
assert.equal((lotActions.match(/requireIdentity\("field:usaha:manage"\)/g) ?? []).length >= 4, true);
assert.match(lotActions, /business_product_lot\.created/);
assert.match(lotActions, /business_product_lot\.updated/);
assert.match(lotActions, /business_product_lot\.deleted/);
assert.match(lotActions, /business_product_lot\.publication\./);
assert.match(lotActions, /lot-duplicate-code/);
assert.match(lotActions, /harvest_date/);
assert.match(lotActions, /geo_point/);

// Produk berlot terlindungi dari penghapusan.
assert.match(catalog, /business_product_lots/);

// Form admin lot: judul, isian inti, aksi terbit & hapus.
assert.match(lotSection, /Lot panen \(ketertelusuran\)/);
assert.match(lotSection, /petak → lot → produk/);
assert.match(lotSection, /createBusinessProductLot/);
assert.match(lotSection, /deleteBusinessProductLot/);
assert.match(lotSection, /updateBusinessProductLotPublication/);
assert.match(lotSection, /name="lot_code"/);
assert.match(lotSection, /name="geo_point"/);
assert.match(lotSection, /name="harvest_date"/);
assert.match(lotSection, /Cetak label lot/);
assert.match(lotSection, /daftar-lot-panen/);

// Halaman publik lot: rantai ketertelusuran + kualifikasi jujur + QR.
assert.match(lotPage, /Rantai ketertelusuran/);
assert.match(lotPage, /bukan sertifikat ketertelusuran/i);
assert.match(lotPage, /lotQrDataUrl/);
assert.match(lotPage, /publication_status = 'published'/);
assert.match(lotPage, /plot_label/);
assert.match(lotPage, /geo_point/);

// Label lot cetak: 6 stiker, tidak diindeks, kualifikasi jujur.
assert.match(lotLabel, /length: 6/);
assert.match(lotLabel, /robots: \{ index: false/);
assert.match(lotLabel, /bukan sertifikat ketertelusuran/i);
assert.match(lotLabel, /lotPublicUrl/);
assert.match(lotLabel, /lotQrDataUrl/);
assert.match(lotLabel, /publication_status = 'published'/);
// Label cetak tersemat di dashboard (berpagar sesi) + bungkus cetak global.
assert.match(lotLabel, /requireIdentity\("field:usaha:read"\)/);
assert.match(lotLabel, /identity\.organizationId/);
assert.match(lotLabel, /sb-generated-document-print/);
// Rute publik lot/qr hanya redirect ke dashboard; tanpa konten label.
assert.match(lotQrRedirect, /redirect\(/);
assert.match(lotQrRedirect, /app\/bidang\/usaha\/label\/lot/);
assert.equal(/88mm|lotQrDataUrl/.test(lotQrRedirect), false, "qr publik lot tanpa konten label");

// Produk menautkan riwayat lot.
assert.match(productDetail, /Riwayat lot panen/);
assert.match(productDetail, /\/lot\//);
assert.match(productDetail, /business_product_lots/);

// Pustaka QR lot.
assert.match(productQr, /lotPublicUrl/);
assert.match(productQr, /lotQrDataUrl/);
assert.match(productQr, /lotQrLabelLines/);

// Data contoh terdokumentasi.
assert.match(seed, /DATA CONTOH/);
assert.match(seed, /LOT-2026-001/);
assert.match(seed, /titik perkiraan desa/);

console.log("Verifikasi kontrak lot panen: 42 pemeriksaan lulus");
