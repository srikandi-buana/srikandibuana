#!/usr/bin/env node
/**
 * Verify D3 — guardrail keuangan (kontrak sumber + skema):
 * (a) periode tutup: trigger DB finance_journals_period_guard + penutupan
 *     periode berjejak (finance_period.closed, closed_by) dan transaksi di
 *     periode tertutup ditolak; (b) peran: kasir (write) ≠ bendahara (approve)
 *     dipisah lewat izin RBAC yang berbeda.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const migrasi = readFileSync(resolve("db/migrations/0034_finance_period_locking.sql"), "utf8");
const aksi = readFileSync(resolve("src/app/actions/finance.ts"), "utf8");

expect(migrasi, /CREATE TRIGGER finance_journals_period_guard/,
  "trigger DB finance_journals_period_guard ada (blok transaksi di periode tertutup)");
expect(aksi, /finance_period\.closed/,
  "penutupan periode meninggalkan jejak audit finance_period.closed");
expect(aksi, /SET status = 'closed'/,
  "periode ditutup eksplisit (status = 'closed')");
expect(aksi, /closed_by/,
  "penutupan periode mencatat siapa yang menutup (closed_by)");
expect(aksi, /can\(identity, "finance:accounts:write"\)/,
  "peran kasir/penginput memakai izin finance:accounts:write");
expect(aksi, /can\(identity, "finance:accounts:approve"\)/,
  "peran bendahara/penyetuju memakai izin finance:accounts:approve (terpisah dari write)");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-finance-guards: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-finance-guards: OK — periode-tutup + peran kasir/bendahara terkontrak");
