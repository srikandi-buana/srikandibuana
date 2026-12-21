#!/usr/bin/env node
/**
 * Verify D1 — guardrail identitas (kontrak sumber):
 * (a) sesi kedaluwarsa ditegakkan; (b) token aktivasi/reset berbatas waktu
 *     (expires_at) dan disimpan sebagai hash; (c) kata sandi minimal 12 karakter
 *     di kedua jalur (komunitas & formal); (d) dua jalur pendaftaran terpisah.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const sesi = readFileSync(resolve("src/lib/session.ts"), "utf8");
const auth = readFileSync(resolve("src/app/actions/auth.ts"), "utf8");
const komunitas = readFileSync(resolve("src/app/actions/gabung-registration.ts"), "utf8");
const formal = readFileSync(resolve("src/app/actions/member-onboarding.ts"), "utf8");
const reset = readFileSync(resolve("src/app/actions/lupa-sandi.ts"), "utf8");
const jalur = readFileSync(resolve("src/app/actions/registration-pathways.ts"), "utf8");

expect(sesi, /expires_at > now\(\)/,
  "sesi kedaluwarsa ditolak saat resolusi identitas (expires_at > now())");
expect(auth, /token_hash/,
  "token disimpan sebagai hash, bukan mentah");
expect(auth, /expires_at/,
  "token aktivasi/reset punya batas kedaluwarsa (expires_at)");
expect(komunitas, /password\.length < 12/,
  "jalur komunitas: kata sandi minimal 12 karakter");
expect(formal, /password\.length < 12/,
  "jalur formal: kata sandi minimal 12 karakter");
expect(reset, /password\.length < 12/,
  "reset kata sandi: minimal 12 karakter");
expect(jalur, /komunitas/,
  "dua jalur pendaftaran (komunitas vs formal) terdefinisi terpisah");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-identity-guards: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-identity-guards: OK — kedaluwarsa sesi/token, kata sandi ≥12, dua jalur terkontrak");
