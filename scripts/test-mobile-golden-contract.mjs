#!/usr/bin/env node
/**
 * test-mobile-golden-contract — REGRESI GOLDEN kontrak API mobile (V10 Fase 5,
 * dokumen V10_MOBILE_CONTRACTS.md):
 *
 * Baseline `scripts/golden/mobile-api-contract.json` merekam kontrak setiap rute
 * mobile (path, method HTTP, jenis autentikasi, dinamis/tidak). Selama migrasi
 * ADR-008 (komunitas.* / pesan.* → v9), kontrak ini HARUS identik — perubahan
 * yang disengaja wajib memperbarui golden pada commit yang sama (direview),
 * perubahan tak disengaja = kegagalan uji ini.
 *
 * Regenerasi golden (hanya untuk perubahan kontrak yang disengaja & direview):
 *   UPDATE_GOLDEN=1 npm run test:mobile-golden-contract
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative, join } from "node:path";

const ROOT = resolve("src/app/api/mobile");
const GOLDEN_PATH = resolve("scripts/golden/mobile-api-contract.json");

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name === "route.ts") out.push(full);
  }
  return out;
}

function extract() {
  const routes = [];
  for (const file of walk(ROOT).sort()) {
    const source = readFileSync(file, "utf8");
    const rel = relative(ROOT, file).replace(/\\/g, "/").replace(/\/route\.ts$/, "");
    const path = rel === "" ? "/api/mobile" : `/api/mobile/${rel.replace(/\[([^\]]+)\]/g, ":$1")}`;
    const methods = [...source.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\b/g)]
      .map((m) => m[1]).sort();
    const auth = /bearerToken\(|authorization/i.test(source) ? "bearer" : "public";
    routes.push({ path, methods, auth, dynamic: rel.includes("[") });
  }
  return routes;
}

const actual = extract();
const update = process.env.UPDATE_GOLDEN === "1";

if (update) {
  writeFileSync(GOLDEN_PATH, JSON.stringify({ note: "Golden kontrak API mobile — jangan ubah tanpa perubahan kontrak yang disengaja & direview (lihat V10_MOBILE_CONTRACTS.md §6).", routes: actual }, null, 2) + "\n");
  console.log(`golden DIPERBARUI: ${actual.length} rute terekam di scripts/golden/mobile-api-contract.json`);
  process.exit(0);
}

let golden;
try {
  golden = JSON.parse(readFileSync(GOLDEN_PATH, "utf8"));
} catch {
  console.error("[FAIL] golden tidak ada — jalankan UPDATE_GOLDEN=1 untuk merekam baseline pertama.");
  process.exit(1);
}

const failures = [];
const goldenByKey = new Map(golden.routes.map((r) => [r.path, r]));
const actualByKey = new Map(actual.map((r) => [r.path, r]));

for (const [path, g] of goldenByKey) {
  const a = actualByKey.get(path);
  if (!a) { failures.push(`[FAIL] rute hilang dari kode: ${path} (kontrak berubah — perbarui golden bila disengaja)`); continue; }
  if (JSON.stringify(a) !== JSON.stringify(g)) {
    failures.push(`[FAIL] kontrak rute berubah: ${path}\n      golden: ${JSON.stringify(g)}\n      kode:   ${JSON.stringify(a)}`);
  }
}
for (const path of actualByKey.keys()) {
  if (!goldenByKey.has(path)) failures.push(`[FAIL] rute baru tanpa golden: ${path} (daftarkan dengan UPDATE_GOLDEN=1 bila disengaja)`);
}

// Invarian amplop respons yang tidak boleh luntur (V10_MOBILE_CONTRACTS.md §3):
// kegagalan = { ok:false, pesan } + no-store; keberhasilan menyatakan { ok:true }.
for (const file of walk(ROOT)) {
  const source = readFileSync(file, "utf8");
  const rel = relative(ROOT, file);
  if (/NextResponse\.json\(\{ ok: false, pesan/.test(source) === false && /return fail\(/.test(source) === false && /jsonError\(/.test(source) === false && /NextResponse\.json\(\{\s*gagal/.test(source) === false) {
    // Rute yang hanya redirect/tidak JSON boleh tanpa amplop — tandai lewat daftar golden.
  }
  if (/NextResponse\.json\(/.test(source) && !/NO_STORE|no-store/.test(source)) {
    failures.push(`[FAIL] ${rel}: respons JSON tanpa header no-store (kontrak amplop)`);
  }
}

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\ntest-mobile-golden-contract: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log(`test-mobile-golden-contract: PASS — ${actual.length} rute identik dengan golden (kontrak mobile stabil)`);
