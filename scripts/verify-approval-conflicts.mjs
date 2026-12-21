#!/usr/bin/env node
/**
 * Verify D7 — konflik & peran persetujuan (kontrak sumber):
 * keputusan hanya pada status 'submitted' (sekali-putuskan — persetujuan ganda
 * berbenturan), penyetuju ≠ pembuat, peran persetujuan eksplisit
 * (organization:team:approve), setiap keputusan beralasan 3–1000 dan berjejak
 * audit field_workplan.approved.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const aksi = readFileSync(resolve("src/app/actions/workplan-approvals.ts"), "utf8");

expect(aksi, /can\(identity, "organization:team:approve"\)/,
  "peran persetujuan eksplisit (organization:team:approve) — kasus ditolak bila tanpa izin");
expect(aksi, /created_by IS DISTINCT FROM \$\{identity\.userId\}/,
  "penyetuju tidak boleh pembuat dokumen (creator ≠ approver)");
expect(aksi, /status = 'submitted'/,
  "keputusan hanya pada status 'submitted' (konflik persetujuan ganda terkendali)");
expect(aksi, /field_workplan\.approved/,
  "persetujuan berjejak audit field_workplan.approved");
expect(aksi, /note\.length < 3 \|\| note\.length > 1000/,
  "setiap keputusan wajib beralasan 3–1000 karakter");
expect(aksi, /approved_by = \$\{identity\.userId\}[\s\S]{0,80}approved_at = now\(\)/,
  "pelaku & waktu persetujuan tercatat (approved_by/approved_at)");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-approval-conflicts: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-approval-conflicts: OK — sekali-putuskan + creator≠approver + peran + alasan + jejak terkontrak");
