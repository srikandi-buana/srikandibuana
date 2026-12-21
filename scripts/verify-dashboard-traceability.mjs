#!/usr/bin/env node
/**
 * Verify D7 — traceability angka dashboard (kontrak sumber):
 * (a) setiap widget di dashboard-spec punya penyaji data di dashboard-data
 *     (tidak ada widget tanpa sumber → angka statis/hilang);
 * (b) setiap tabel yang dideklarasikan pada `source` widget benar-benar dikueri
 *     di dashboard-data (angka dapat ditelusuri ke query sumber, aturan #2);
 * (c) tidak ada angka literal yang dikembalikan sebagai nilai widget (semua
 *     berasal dari kueri — dilarang angka dashboard statis);
 * (d) setiap case penyaji merujuk widget yang ada (tidak ada kode mati).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
const spec = readFileSync(resolve("src/lib/dashboard-spec.ts"), "utf8");
const data = readFileSync(resolve("src/lib/dashboard-data.ts"), "utf8");

const widgetKeys = [...spec.matchAll(/key: "([a-z0-9-]+)"/g)].map((m) => m[1]);
const caseKeys = [...data.matchAll(/case "([a-z0-9-]+)"/g)].map((m) => m[1]);
const caseKeySet = new Set(caseKeys);

if (widgetKeys.length < 3) failures.push("[FAIL] widget dashboard-spec tidak terbaca (pola key berubah)");

for (const key of widgetKeys) {
  if (!caseKeySet.has(key)) {
    failures.push(`[FAIL] widget '${key}' tidak punya penyaji data di dashboard-data (angka tanpa sumber)`);
  }
}
for (const key of caseKeySet) {
  if (!widgetKeys.includes(key)) {
    failures.push(`[FAIL] case '${key}' di dashboard-data tidak merujuk widget mana pun (kode mati)`);
  }
}

const sourceTables = new Set();
for (const m of spec.matchAll(/source: "([^"]+)"/g)) {
  for (const t of m[1].matchAll(/v9\.[a-z_]+/g)) sourceTables.add(t[0]);
}
if (sourceTables.size < 5) failures.push("[FAIL] deklarasi sumber widget tidak terbaca (pola source berubah)");
for (const table of sourceTables) {
  if (!data.includes(table)) {
    failures.push(`[FAIL] tabel '${table}' dideklarasikan sebagai sumber widget tetapi tidak dikueri di dashboard-data`);
  }
}

const literalValues = data.match(/value: "\d[\d.,]*"/g) ?? [];
if (literalValues.length > 0) {
  failures.push(`[FAIL] nilai widget literal (angka statis) ditemukan: ${literalValues.join(", ")}`);
}
if (!/SELECT/i.test(data)) {
  failures.push("[FAIL] dashboard-data tidak memuat kueri SELECT sama sekali — angka tidak berasal dari sumber");
}

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-dashboard-traceability: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log(`verify-dashboard-traceability: OK — ${widgetKeys.length} widget terlacak ke ${sourceTables.size} tabel sumber (tanpa angka statis, tanpa kode mati)`);
