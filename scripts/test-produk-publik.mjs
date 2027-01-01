#!/usr/bin/env node
/**
 * test-produk-publik.mjs — keputusan #E7 = A (user, 2026-12-24): listing /produk
 * kembali publik sesuai mandat §4.
 *
 *  (a) redirect next.config.ts utk /produk & /produk/pemesanan DICABUT;
 *      redirect /dokumen → /app/dokumen MASIH ADA (keputusan terpisah, #E8);
 *  (b) audit paparan tamu: query listing hanya status='active' AND
 *      publication_status='published' — produk belum terbit TIDAK bocor;
 *  (c) halaman menjaga flag productCatalogue + copy jujur "Harga pokok,
 *      persediaan, dan catatan usaha tidak kami tampilkan di sini";
 *  (d) JSON-LD Breadcrumb (G6) kini benar-benar terender utk publik.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (p) => readFileSync(resolve(p), "utf8");
let passed = 0;
const ok = (label) => {
  passed++;
  console.log("✓", label);
};

const config = read("next.config.ts");
assert.equal(/source:\s*"\/produk",\s*destination:\s*"\/app\/produk"/.test(config), false);
assert.equal(/source:\s*"\/produk\/pemesanan"/.test(config), false);
ok("#E7=A: redirect /produk & /produk/pemesanan → /app/produk DICABUT");
assert.equal(/source:\s*"\/dokumen",\s*destination:\s*"\/app\/dokumen"/.test(config), true);
ok("#E8 (terpisah): redirect /dokumen → /app/dokumen masih berlaku — perubahan harus disengaja");

const listing = read("src/app/(public)/produk/page.tsx");
assert.match(listing, /product\.status = 'active'/);
assert.match(listing, /product\.publication_status = 'published'/);
ok("audit tamu: hanya produk active + published yang di-query (belum terbit tidak bocor)");
assert.match(listing, /features\.productCatalogue/);
assert.match(listing, /Harga\s*\n?\s*pokok, persediaan, dan catatan usaha tidak kami tampilkan di sini/);
assert.match(listing, /buildBreadcrumbJsonLd/);
ok("halaman menjaga flag + copy jujur + BreadcrumbList kini terender untuk publik");

const pemesanan = read("src/app/(public)/produk/pemesanan/page.tsx");
assert.match(pemesanan, /features\.productCatalogue/);
assert.match(pemesanan, /tidak pernah meminta pembayaran melalui rekening pribadi/);
ok("pemesanan tetap alur informasional RFQ (anti-penipuan, tanpa checkout)");

console.log(`\nPASS · test-produk-publik (${passed} pemeriksaan)`);
