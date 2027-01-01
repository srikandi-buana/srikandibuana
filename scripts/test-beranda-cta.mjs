#!/usr/bin/env node
/**
 * test-beranda-cta.mjs — kontrak CTA beranda publik (rekomendasi R3 + R6 G1).
 *
 *  (a) R3: section agenda memuat tautan "Dokumentasi kegiatan" → /galeri;
 *  (b) R6: beranda memuat CTA eksplisit "Ajukan kerja sama" → /kemitraan,
 *      dijaga feature flag `settings.features.partnerships` (halaman kemitraan
 *      sendiri notFound() bila flag mati — CTA tidak boleh menggantung);
 *  (c) setiap CTA beranda punya tujuan href nyata (tanpa tombol dekoratif "#");
 *  (d) kelompok CTA transparansi memiliki flex-wrap dan bounds pada markup
 *      elementnya sendiri, sehingga tidak bergantung pada CSS tombol global.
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

const beranda = read("src/app/(public)/page.tsx");

// CTA harus melipat dan bounds-nya berada pada element CTA sendiri.
assert.match(beranda, /<div className="flex min-w-0 flex-wrap items-center gap-2 sm:grid sm:grid-cols-2">/);
assert.ok((beranda.match(/min-w-0 max-w-full !whitespace-normal/g) || []).length >= 4);
ok("CTA transparansi beranda memiliki flex-wrap dan bounds pada markup element");

// (a) R3
assert.match(beranda, /href="\/galeri"[\s\S]{0,300}Dokumentasi kegiatan/);
ok("R3: tautan 'Dokumentasi kegiatan' → /galeri ada di beranda");

// (b) R6 — CTA + penjaga flag yang sama dengan halaman /kemitraan
assert.match(beranda, /settings\.features\.partnerships \? <Link href="\/kemitraan"[^>]*>\s*\n?\s*Ajukan kerja sama/);
ok("R6: CTA 'Ajukan kerja sama' → /kemitraan, dijaga flag features.partnerships");

const kemitraan = read("src/app/(public)/kemitraan/page.tsx");
assert.match(kemitraan, /features\.partnerships/);
ok("R6 konsistensi: /kemitraan menjaga flag yang sama (CTA tak pernah menggantung)");

// (c) tidak ada CTA dekoratif di beranda
const hrefs = [...beranda.matchAll(/<Link\s+href="([^"]+)"/g)].map((m) => m[1]);
assert.ok(hrefs.length >= 10, `CTA terdeteksi: ${hrefs.length}`);
for (const href of hrefs) {
  assert.notEqual(href, "#", "href # = tombol dekoratif");
  assert.ok(href.startsWith("/") || href.startsWith("http"), `href tak wajar: ${href}`);
}
ok(`semua ${hrefs.length} Link beranda punya tujuan nyata (tanpa '#' dekoratif)`);

console.log(`\nPASS · test-beranda-cta (${passed} pemeriksaan)`);
