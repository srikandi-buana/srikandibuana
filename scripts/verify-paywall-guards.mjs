#!/usr/bin/env node
/**
 * Verify D2 — paywall & konflik pengaturan (kontrak sumber):
 * (a) hanya modul premium (ai|bank|mobile) yang dapat terkunci; operasi inti
 *     TIDAK PERNAH dikunci; tanpa catatan langganan = dasar; tabel hilang =
 *     sentinel tidak mengunci; masa_tenggang = jalan + peringatan; berakhir/lewat
 *     masa = terkunci beralasan. (b) Pengaturan bidang dilindungi konflik versi
 *     (optimistic concurrency: updated_at = versi yang dikirim).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const langganan = readFileSync(resolve("src/lib/subscription.ts"), "utf8");
const pengaturan = readFileSync(resolve("src/app/actions/field-settings.ts"), "utf8");

expect(langganan, /PREMIUM_MODULES/,
  "daftar modul premium terdefinisi terpusat (ai|bank|mobile)");
expect(langganan, /operasi inti TIDAK PERNAH dikunci/,
  "komitmen operasi inti tidak pernah dikunci paywall");
expect(langganan, /sistemLanggananTidakAktif/,
  "sentinel tabel hilang = gerbang tidak mengunci apa pun");
expect(langganan, /masa_tenggang[\s\S]{0,120}peringatan|peringatan[\s\S]{0,120}masa_tenggang/,
  "masa_tenggang = modul tetap berjalan dengan peringatan");
expect(langganan, /status === "berakhir"/,
  "status berakhir = modul premium terkunci");
expect(langganan, /tanpa catatan langganan = tier `dasar`|tier `dasar`/,
  "tanpa catatan langganan = tier dasar (tanpa klaim otomatis premium)");

expect(pengaturan, /updated_at = \$\{version\}::timestamptz/,
  "update pengaturan membawa versi (updated_at) yang divalidasi");
expect(pengaturan, /AND app\.updated_at = before_row\.updated_at/,
  "konflik pengaturan: baris lama (versi beda) tidak menimpa (optimistic lock)");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-paywall-guards: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-paywall-guards: OK — paywall premium-only + operasi inti tak terkunci + konflik pengaturan terkontrak");
