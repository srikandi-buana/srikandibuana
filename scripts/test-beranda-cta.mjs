#!/usr/bin/env node
/**
 * test-beranda-cta.mjs — kontrak layout CTA beranda publik.
 *
 * CTA harus melipat dan bounds-nya berada pada element CTA sendiri, serta
 * setiap Link beranda punya tujuan href nyata (tanpa tombol dekoratif "#").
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
const hero = read("src/components/public-home-hero.tsx");

assert.match(beranda, /<div className="flex min-w-0 flex-wrap items-center gap-2 sm:grid sm:grid-cols-2">/);
assert.ok((beranda.match(/min-w-0 max-w-full !whitespace-normal/g) || []).length >= 3);
assert.match(beranda, /<div className="sb-action-group mt-6 flex flex-wrap gap-2\.5">/);
assert.match(hero, /<div className="sb-action-group mt-7 flex flex-wrap items-center gap-2\.5">/);
ok("CTA beranda memiliki flex-wrap dan bounds pada markup element");

const hrefs = [...beranda.matchAll(/<Link\s+href="([^"]+)"/g)].map((m) => m[1]);
assert.ok(hrefs.length >= 10, `CTA terdeteksi: ${hrefs.length}`);
for (const href of hrefs) {
  assert.notEqual(href, "#", "href # = tombol dekoratif");
  assert.ok(href.startsWith("/") || href.startsWith("http"), `href tak wajar: ${href}`);
}
ok(`semua ${hrefs.length} Link beranda punya tujuan nyata (tanpa '#' dekoratif)`);

console.log(`\nPASS · test-beranda-cta (${passed} pemeriksaan)`);
