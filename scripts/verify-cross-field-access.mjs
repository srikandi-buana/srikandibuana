#!/usr/bin/env node
/**
 * Verify D5 — akses lintas bidang (kontrak sumber):
 * kueri data bidang (pertanian/usaha/operasi) WAJIB menyaring field_key dan
 * organization_id sehingga data satu bidang tidak terbaca oleh konteks bidang
 * lain, dan data satu organisasi tidak terbaca organisasi lain.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];

const targets = [
  "src/app/actions/agriculture.ts",
  "src/app/actions/business-orders.ts",
  "src/app/actions/field-operations.ts",
  "src/app/actions/field-budgets.ts",
];

for (const rel of targets) {
  const source = readFileSync(resolve(rel), "utf8");
  if (!/field_key = /.test(source)) {
    failures.push(`[FAIL] ${rel}: tidak ada penyaringan field_key pada kueri bidang`);
  }
  if (!/organization_id/.test(source)) {
    failures.push(`[FAIL] ${rel}: tidak ada penyaringan organization_id (isolasi tenant)`);
  }
}

const exportRoute = readFileSync(resolve("src/app/studio/data/ekspor/[formId]/route.ts"), "utf8");
if (!/can\(identity, `field:\$\{form\.field_key\}:read`\)/.test(exportRoute)) {
  failures.push("[FAIL] ekspor formulir: izin baca per bidang (field:<bidang>:read) tidak ditegakkan");
}
if (!/organization_id = \$\{identity\.organizationId\}/.test(exportRoute)) {
  failures.push("[FAIL] ekspor formulir: kueri tidak tercakup organisasi sesi");
}

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-cross-field-access: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-cross-field-access: OK — penyaringan field_key + organization_id terkontrak di kueri bidang dan ekspor");
