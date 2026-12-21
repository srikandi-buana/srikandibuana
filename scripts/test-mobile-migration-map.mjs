#!/usr/bin/env node
/**
 * test-mobile-migration-map — paritas PETA migrasi ADR-008 vs skema legacy
 * nyata (V10 Fase 5, dokumen V10_MOBILE_MIGRATION.md):
 *
 * Peta `scripts/golden/legacy-schema-map.json` (komunitas.* dan pesan.* → v9)
 * WAJIB: (a) mencakup SEMUA tabel legacy di rantai migrasi; (b) kolom kunci
 * yang diklaim benar-benar ada di DDL; (c) target unik & memakai awalan v9 yang
 * disepakati; (d) status tetap 'planned' sampai migrasi 0122+ diterapkan
 * (jangan menyamakan rencana dengan implementasi).
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
const map = JSON.parse(readFileSync(resolve("scripts/golden/legacy-schema-map.json"), "utf8"));

// 1. Ekstrak tabel legacy + kolom dari rantai migrasi (sumber kebenaran DDL).
const tables = {};
for (const f of readdirSync(resolve("db/migrations")).filter((n) => n.endsWith(".sql"))) {
  const sql = readFileSync(resolve("db/migrations", f), "utf8");
  for (const m of sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(komunitas|pesan)\.([a-z_]+) \(([\s\S]*?)\n\);/g)) {
    const cols = new Set(
      [...m[3].matchAll(/^\s{2}([a-z_]+) (text|uuid|timestamptz|integer|boolean|jsonb|numeric|date|bigint|varchar|char)/gm)].map((c) => c[1]),
    );
    tables[`${m[1]}.${m[2]}`] = cols;
  }
}
if (Object.keys(tables).length !== 28) {
  failures.push(`[FAIL] tabel legacy terbaca ${Object.keys(tables).length}, diharapkan 28 (komunitas 14 + pesan 14) — pola DDL berubah?`);
}

// 2. Cakupan: setiap tabel legacy harus punya entri peta.
for (const name of Object.keys(tables)) {
  if (!map.tables[name]) failures.push(`[FAIL] tabel legacy tanpa peta migrasi: ${name}`);
}
// 3. Kolom kunci yang diklaim ada di DDL.
for (const [name, entry] of Object.entries(map.tables)) {
  const cols = tables[name];
  if (!cols) { failures.push(`[FAIL] peta merujuk tabel yang tidak ada di migrasi: ${name}`); continue; }
  for (const key of entry.keyColumns) {
    if (!cols.has(key)) failures.push(`[FAIL] ${name}: kolom kunci '${key}' tidak ada di DDL legacy`);
  }
}
// 4. Target unik & awalan v9 yang disepakati (forum_/community_/messages_/msg).
const targets = Object.values(map.tables).map((e) => e.target);
if (new Set(targets).size !== targets.length) failures.push("[FAIL] ada target ganda dalam peta");
for (const t of targets) {
  if (!/^v9\.(forum|community|messages)(_[a-z_]+)?$/.test(t)) {
    failures.push(`[FAIL] nama target tidak konvensi: ${t} (harus berawalan v9.forum_/community_/messages; tabel inti pesan = v9.messages)`);
  }
}
// 5. Status jujur: 'planned'/'in-progress' selalu boleh; 'done' hanya bila SEMUA tabel berpenanda 'migrated'.
if (!["planned", "in-progress", "done"].includes(map.status)) {
  failures.push(`[FAIL] status peta tak dikenal: '${map.status}'`);
} else if (map.status === "done" && Object.values(map.tables).some((e) => !e.migrated)) {
  failures.push("[FAIL] status 'done' tapi ada tabel tanpa penanda 'migrated'");
}
if (!map.tables["komunitas.kategori"]?.migrated) {
  failures.push("[FAIL] pilot 0122 (komunitas.kategori) belum ditandai 'migrated' di peta");
}

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\ntest-mobile-migration-map: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log(`test-mobile-migration-map: PASS — ${Object.keys(map.tables).length}/28 tabel legacy terpetakan, kolom kunci cocok DDL, target unik-konvensi, status jujur '${map.status}' (pilot kategori migrated)`);
