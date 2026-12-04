/**
 * Verifikasi kontrak Horizon 1 ketertelusuran produk — cerita petani,
 * asal usaha, label mitra, QR kemasan, dan kualifikasi jujur.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url).pathname;
const migration = readFileSync(`${root}db/migrations/0060_product_story_traceability.sql`, "utf8");
const catalog = readFileSync(`${root}src/app/actions/business-catalog.ts`, "utf8");
const admin = readFileSync(`${root}src/components/field-business-catalog-section.tsx`, "utf8");
const detail = readFileSync(`${root}src/app/(public)/produk/[slug]/page.tsx`, "utf8");
const labelSheet = readFileSync(`${root}src/app/(public)/produk/[slug]/qr/page.tsx`, "utf8");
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
assert.match(detail, /produk\/\$\{product\.slug\}\/qr/);

// Lembar label cetak: enam label, QR absolut, kualifikasi jujur, tidak diindeks.
assert.match(labelSheet, /length: 6/);
assert.match(labelSheet, /productQrDataUrl/);
assert.match(labelSheet, /productPublicUrl/);
assert.match(labelSheet, /bukan sertifikat ketertelusuran/i);
assert.match(labelSheet, /robots: \{ index: false/);
assert.match(labelSheet, /publication_status = 'published'/);

// Pustaka QR: asal HTTPS tepercaya + fallback resmi.
assert.match(productQr, /DOCUMENT_VERIFICATION_ORIGIN/);
assert.match(productQr, /https:\/\/srikandibuana\.vercel\.app/);
assert.match(productQr, /must be trusted HTTPS/);

// Pin bahasa antarmuka: "Produk", bukan "Katalog".
assert.equal(/Katalog/.test(detail), false);
assert.equal(/Katalog/.test(labelSheet), false);
assert.match(admin, /Kelola identitas produk/);

console.log("Verifikasi kontrak ketertelusuran produk: 35 pemeriksaan lulus");
