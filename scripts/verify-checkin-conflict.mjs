#!/usr/bin/env node
/**
 * Verify D5 — konflik check-in ganda (kontrak sumber):
 * satu pengguna satu kali absen per kegiatan (kind + ref_id) per hari; percobaan
 * kedua ditolak 409 (conflict). Plus batas harian, validasi GPS, dan keanggotaan
 * aktif — semua guard wajib ada di rute check-in mobile.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const source = readFileSync(resolve("src/app/api/mobile/checkins/route.ts"), "utf8");

expect(/MAKS_ABSENSI_PER_HARI/.test(source) ? /MAKS_ABSENSI_PER_HARI/ : /(?!)/,
  "batas check-in per hari (MAKS_ABSENSI_PER_HARI) ada");
expect(/fail\(429/.test(source) ? /fail\(429/ : /(?!)/,
  "melebihi batas harian ditolak 429");
expect(/fail\(409/.test(source) ? /fail\(409/ : /(?!)/,
  "check-in ganda untuk kegiatan yang sama ditolak 409 (conflict)");
expect(/AND kind = \$\{jenis\}[\s\S]{0,120}AND ref_id = \$\{refId\}/,
  "guard konflik membandingkan kind + ref_id kegiatan yang sama");
expect(/AT TIME ZONE 'Asia\/Jakarta' >= \(now\(\) AT TIME ZONE 'Asia\/Jakarta'\)::date/,
  "guard konflik membatasi pada hari yang sama (zona Asia/Jakarta)");
expect(/validasiTitikGps/,
  "titik GPS tervalidasi sebelum disimpan");
expect(/membership\.status = 'active'/,
  "hanya keanggotaan aktif yang boleh check-in");
expect(/identity\.organizationId/,
  "check-in tercakup organisasi sesi (isolasi tenant)");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-checkin-conflict: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-checkin-conflict: OK — guard konflik check-in ganda + batas harian + GPS + keanggotaan aktif terkontrak");
