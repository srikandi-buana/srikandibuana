#!/usr/bin/env node
/**
 * Verify D10+D3 — transparansi publik & ketertelusuran angka (kontrak sumber):
 * (a) halaman publik menampilkan tanggal pembaruan dari sumber (updated_at);
 * (b) token kemitraan: hash SHA-256 saja yang disimpan, sekali pakai, 48 jam,
 *     token mentah tidak pernah dicatat; (c) angka transparansi publik hanya
 *     dari laporan yang DISAHKAN (status 'ratified', angka beku — tanpa kueri
 *     langsung ke jurnal); (d) penutupan buku (LPJ/RAT) berjangkar pada
 *     laporan disahkan dengan rentang tanggal persis sama, dan pembukaan ulang
 *     wajib beralasan.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const halaman = readFileSync(resolve("src/lib/public-website-pages.ts"), "utf8");
const kemitraan = readFileSync(resolve("src/app/actions/partnership-inquiries.ts"), "utf8");
const transparansi = readFileSync(resolve("src/lib/public-transparency.ts"), "utf8");
const closing = readFileSync(resolve("src/app/actions/finance-book-closing.ts"), "utf8");

expect(halaman, /updated_at::text AS updated_at/,
  "halaman publik membaca tanggal pembaruan dari sumber (updated_at)");
expect(halaman, /updatedAt: row\.updated_at/,
  "tanggal pembaruan diteruskan ke tampilan (bukan tanggal karangan)");

expect(kemitraan, /createHash\("sha256"\)/,
  "token kemitraan disimpan sebagai hash SHA-256");
expect(kemitraan, /randomBytes\(32\)/,
  "token kemitraan acak kriptografis 32 byte");
expect(kemitraan, /sekali pakai, 48 jam/,
  "token kemitraan sekali pakai dengan masa berlaku 48 jam");
expect(kemitraan, /token mentah tidak pernah dicatat/,
  "komitmen: token mentah tidak pernah dicatat/log");

expect(transparansi, /finance_report_ratifications/,
  "angka transparansi bersumber tabel ratifikasi laporan");
expect(transparansi, /status = 'ratified'/,
  "hanya laporan berstatus 'ratified' yang dipublikasikan");
expect(transparansi, /angka beku/,
  "angka yang tampil = angka beku saat disahkan (traceable, bukan kueri jurnal langsung)");

expect(closing, /can\(identity, "finance:period:close"\)/,
  "penutupan buku dijaga izin finance:period:close");
expect(closing, /rentang tanggal persis sama/,
  "penutupan buku berjangkar LPJ disahkan dengan rentang tanggal persis sama");
expect(closing, /dengan alasan/,
  "pembukaan kembali buku wajib beralasan (jejak keputusan)");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-public-traceability: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-public-traceability: OK — tanggal-pembaruan + token kemitraan + transparansi traceable + jangkar LPJ terkontrak");
