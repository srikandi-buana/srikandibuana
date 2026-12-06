/**
 * Verifikasi kontrak Horizon 1 ketertelusuran produk — cerita petani,
 * asal usaha, label mitra, QR kemasan, dan kualifikasi jujur.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const migration = readFileSync(`${root}db/migrations/0060_product_story_traceability.sql`, "utf8");
const catalog = readFileSync(`${root}src/app/actions/business-catalog.ts`, "utf8");
const admin = readFileSync(`${root}src/components/field-business-catalog-section.tsx`, "utf8");
const detail = readFileSync(`${root}src/app/(public)/produk/[slug]/page.tsx`, "utf8");
const labelSheet = readFileSync(`${root}src/app/app/(area)/bidang/[field]/label/produk/[slug]/page.tsx`, "utf8");
const publicQrRedirect = readFileSync(`${root}src/app/(public)/produk/[slug]/qr/page.tsx`, "utf8");
const productQr = readFileSync(`${root}src/lib/product-qr.ts`, "utf8");

// Migrasi wajib file+commit sebelum diterapkan; kolom mengikuti namanya persis.
assert.match(migration, /ADD COLUMN IF NOT EXISTS origin_label text/);
assert.match(migration, /ADD COLUMN IF NOT EXISTS farmer_story text/);
assert.match(migration, /ADD COLUMN IF NOT EXISTS partner_labels text\[\] NOT NULL DEFAULT '\{\}'/);
assert.match(migration, /0060_product_story_traceability\.sql/);

// Aksi create & update menulis kolom ketertelusuran tanpa melemahkan penjaga lama.
assert.match(catalog, /from "@\/lib\/business-product-input"/);
assert.match(catalog, /parsePartnerLabels/);
assert.equal((catalog.match(/origin_label/g) ?? []).length >= 3, true, "origin_label dipakai di insert & update");
assert.match(catalog, /partner_labels = \$\{partners\.labels\}::text\[\]/);
assert.match(catalog, /requireIdentity\("field:usaha:manage"\)/);
assert.match(catalog, /business_product\.created/);
assert.match(catalog, /business_product\.updated/);
assert.match(catalog, /duplicate-sku/);
assert.match(catalog, /duplicate-slug/);

// Form admin menyediakan ketiga isian + tautan QR kemasan.
assert.match(admin, /name="origin_label"/);
assert.match(admin, /name="farmer_story"/);
assert.match(admin, /name="partner_labels"/);
assert.match(admin, /Cetak QR kemasan/);
assert.match(admin, /Lihat halaman publik/);

// Halaman publik menampilkan cerita, asal, label mitra, dan QR.
assert.match(detail, /product\.farmer_story/);
assert.match(detail, /Cerita dari kebun/);
assert.match(detail, /Mitra &amp; sertifikasi/);
assert.match(detail, /product\.origin_label/);
assert.match(detail, /product\.partner_labels/);
assert.match(detail, /productQrDataUrl/);
assert.match(detail, /bukan sertifikat ketertelusuran/i);
// Halaman publik tidak menaut lembar cetak; petunjuk diarahkan ke dashboard pengelola.
assert.equal(/\/qr/.test(detail), false, "halaman publik produk tidak menaut lembar cetak");
assert.match(detail, /tersedia di dashboard pengelola/);

// Halaman cetak label TIDAK publik: rute dashboard berpagar sesi + bungkus cetak global.
assert.match(labelSheet, /requireIdentity\("field:usaha:read"\)/);
assert.match(labelSheet, /identity\.organizationId/);
assert.match(labelSheet, /sb-generated-document-print/);
assert.match(labelSheet, /PrintPageButton/);
// Rute publik hanya redirect ke dashboard; tanpa konten label.
assert.match(publicQrRedirect, /redirect\(/);
assert.match(publicQrRedirect, /app\/bidang\/usaha\/label\/produk/);
assert.equal(/88mm|KWT Srikandi Buana|productQrDataUrl/.test(publicQrRedirect), false, "qr publik tanpa konten label");

// Lembar label cetak: enam label, QR absolut, kualifikasi jujur, tidak diindeks.
assert.match(labelSheet, /length: 6/);
assert.match(labelSheet, /productQrDataUrl/);
assert.match(labelSheet, /productPublicUrl/);
assert.match(labelSheet, /bukan sertifikat ketertelusuran/i);
assert.match(labelSheet, /robots: \{ index: false/);
assert.match(labelSheet, /publication_status = 'published'/);

// Rancangan label cetak: stiker 88mm, pita merek, netto, garis potong, ilustrasi.
assert.match(labelSheet, /88mm/);
assert.match(labelSheet, /50mm/);
assert.match(labelSheet, /KWT Srikandi Buana/);
assert.match(labelSheet, /Netto/);
assert.match(labelSheet, /border-dashed/);
assert.match(labelSheet, /contoh-label-kemasan\.jpg/);
assert.match(labelSheet, /bukan foto produk asli/i);
assert.match(labelSheet, /potong/i);

// Pustaka QR: asal HTTPS tepercaya + fallback resmi.
assert.match(productQr, /DOCUMENT_VERIFICATION_ORIGIN/);
assert.match(productQr, /https:\/\/srikandibuana\.vercel\.app/);
assert.match(productQr, /must be trusted HTTPS/);

// Pin bahasa antarmuka: "Produk", bukan "Katalog".
assert.equal(/Katalog/.test(detail), false);
assert.equal(/Katalog/.test(labelSheet), false);
assert.match(admin, /Kelola identitas produk/);

// Galeri foto + hapus produk: tabel 0061, jejak deleted, penjaga riwayat.
const imagesMigration = readFileSync(`${root}db/migrations/0061_business_product_images.sql`, "utf8");
assert.match(imagesMigration, /business_product_images/);
assert.match(imagesMigration, /ON DELETE CASCADE/);
assert.match(catalog, /deleteBusinessProduct/);
assert.match(catalog, /business_product\.deleted/);
assert.match(catalog, /business_product_images/);
assert.match(catalog, /business_inventory_movements/);
assert.match(catalog, /product-deleted/);
assert.match(admin, /name="image_paths"/);
assert.match(admin, /deleteBusinessProduct/);
assert.match(admin, /Hapus/);
assert.match(admin, /product-deleted/);
assert.match(detail, /ProductGallery/);
assert.match(detail, /business_product_images/);
const listing = readFileSync(`${root}src/app/(public)/produk/page.tsx`, "utf8");
assert.match(listing, /image_path/);
assert.match(listing, /business_product_images/);
const gallery = readFileSync(`${root}src/components/product-gallery.tsx`, "utf8");
assert.match(gallery, /"use client"/);
assert.match(gallery, /useState/);
// Foto mockup contoh sudah dibersihkan dari repo beserta seed galerinya;
// hanya ilustrasi label yang tetap (dipakai lembar label cetak).
assert.equal(existsSync(`${root}db/seeds/0002_sample_product_images.sql`), false, "seed foto contoh sudah dihapus");
const produkImages = readdirSync(`${root}public/images/produk/`);
assert.equal(produkImages.includes("keripik-pisang-manis-gintung-kemasan.jpg"), false, "foto produk contoh sudah dibersihkan");
assert.ok(produkImages.includes("contoh-label-kemasan.jpg"), "ilustrasi label tetap tersedia");

console.log("Verifikasi kontrak ketertelusuran produk: 63 pemeriksaan lulus");
