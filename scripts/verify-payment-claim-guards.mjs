#!/usr/bin/env node
/**
 * Verify D4 — guard klaim & pembayaran (kontrak sumber + skema):
 * (a) pemisahan tugas: pembuat klaim tidak boleh memverifikasi klaimnya sendiri;
 * (b) konflik verifikasi ganda: keputusan hanya pada status 'menunggu_verifikasi'
 *     (sekali-putuskan) dengan baris dikunci (FOR UPDATE);
 * (c) klaim hanya untuk order berstatus fulfilled;
 * (d) status klaim persis tiga nilai per kontrak domain.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const aksi = readFileSync(resolve("src/app/actions/pembayaran-digital.ts"), "utf8");
const migrasi = readFileSync(resolve("db/migrations/0119_digital_payment_channels.sql"), "utf8");

expect(aksi, /klaim\.created_by === identity\.userId/,
  "verifikasi atas klaim sendiri ditolak (created_by === verifier → gagal)");
expect(aksi, /status = 'menunggu_verifikasi'/,
  "keputusan klaim hanya memakai guard status 'menunggu_verifikasi' (sekali-putuskan)");
expect(aksi, /FOR UPDATE/,
  "baris klaim dikunci saat keputusan (konflik verifikasi ganda terkendali)");
expect(aksi, /'fulfilled'/,
  "klaim/pembayaran mensyaratkan order berstatus fulfilled");
expect(aksi, /payment_claim\.approved|payment_claim\.rejected/,
  "keputusan klaim meninggalkan jejak audit payment_claim.approved|rejected");
expect(migrasi, /IN \('menunggu_verifikasi', 'diterima', 'ditolak'\)/,
  "status klaim di skema persis: menunggu_verifikasi | diterima | ditolak");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-payment-claim-guards: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-payment-claim-guards: OK — pemisahan tugas, sekali-putuskan, FOR UPDATE, order fulfilled terkontrak");
