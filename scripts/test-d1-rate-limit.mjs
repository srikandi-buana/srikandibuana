#!/usr/bin/env node
/**
 * test-d1-rate-limit.mjs — D1: rate-limit login teruji batasnya (Standards §6.2;
 * acceptance D1 §14 "uji rate-limit").
 *
 * Modul ASLI auth-service.ts dijalankan terhadap PostgreSQL NYATA (PGlite,
 * rantai migrasi penuh + seed harness) sehingga logika SQL `v9.login_rate_limits`
 * (jendela 15 menit, ambang 8 gagal → kunci 15 menit) teruji apa adanya.
 * Hanya batas `@/lib/password` yang dimock (keberhasilan kredensial = pilihan uji).
 *
 * Klaim yang dibuktikan:
 *  1. 7 kegagalan = hitungan naik, belum terkunci.
 *  2. kegagalan ke-8 = locked_until ≈ now()+15 menit.
 *  3. saat terkunci, kredensial BENAR pun ditolak "15 menit" — dan penghitung
 *     tidak bertambah (cek kunci mendahului kredensial).
 *  4. jendela >15 menit = hitungan direset ke 1 (bukan akumulasi abadi).
 *  5. kunci kedaluwarsa → login benar sukses; token tersimpan sebagai hash.
 *  6. isolasi subjek: penguncian email A tidak mempengaruhi email B.
 */
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { startLocalDatabase } from "./lib/local-app-db.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText
  ).toString("base64");

const { db } = await startLocalDatabase();
const query = (text, params = []) => db.query(text, params);

const dbUrl = moduleUrl(
  "export const rowsFromResult=x=>x;export const withConnectRetry=fn=>fn();export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__rlDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};"
);
globalThis.__rlDb = db;
const passwordUrl = moduleUrl(
  "export async function verifyPasswordOrDummy(password,hash){return password==='kata-sandi-benar-12345' && !!hash;}export function isLegacyPasswordHash(){return false;}export async function hashPassword(){throw new Error('tidak diharapkan');}"
);
const authSource = read("src/lib/auth-service.ts")
  .replace(/import ['"]server-only['"];/g, "")
  .replaceAll('"@/lib/db"', JSON.stringify(dbUrl))
  .replaceAll('"@/lib/password"', JSON.stringify(passwordUrl));
const { authenticateCredentials } = await import(moduleUrl(authSource));

process.env.V9_HASH_PEPPER = "uji-rate-limit-bukan-pepper-produksi-1";

let passed = 0;
const ok = (label) => {
  passed++;
  console.log("✓", label);
};

/* ── Fixtures: akun harness siap pakai (anggota@example.test = peran member) ── */
const emailA = "anggota@example.test";
const emailB = "sekretaris@example.test";
const BENAR = "kata-sandi-benar-12345";
const SALAH = "kata-sandi-salah-12345";

/* Kunci baris = HMAC persis seperti auth-service (email sudah lowercase). */
const hmac = (value) => createHmac("sha256", process.env.V9_HASH_PEPPER).update(value).digest("hex");
const subjectHash = (email) => hmac(`email:${email}`);
async function limitRow(email) {
  const rows = (
    await query(
      `SELECT attempt_count, locked_until FROM v9.login_rate_limits WHERE subject_hash=$1`,
      [subjectHash(email)]
    )
  ).rows;
  return rows[0];
}
const fail = (result) => {
  assert.equal(result.ok, false);
  return result;
};

/* 1–2. Tujuh kegagalan lalu ke-8 mengunci. */
for (let i = 1; i <= 7; i++) {
  const result = await authenticateCredentials(emailA, SALAH, { ipAddress: "192.0.2.10" });
  assert.match(fail(result).error, /belum tepat/, `kegagalan ke-${i} pesan netral`);
  const row = await limitRow(emailA);
  assert.equal(row.attempt_count, i, `hitungan ${i} setelah ${i} kegagalan`);
  assert.equal(row.locked_until, null, `belum terkunci pada hitungan ${i}`);
}
ok("7 kegagalan: hitungan naik per percobaan, pesan netral (tanpa bocorkan akun)");

const eighth = await authenticateCredentials(emailA, SALAH, { ipAddress: "192.0.2.10" });
assert.match(fail(eighth).error, /belum tepat/);
const lockedRow = await limitRow(emailA);
assert.equal(lockedRow.attempt_count, 8, "hitungan 8 pada kegagalan pemicu");
assert.ok(lockedRow.locked_until, "locked_until terisi pada kegagalan ke-8");
const lockMs = new Date(lockedRow.locked_until).getTime() - Date.now();
assert.ok(lockMs > 14 * 60 * 1000 && lockMs <= 15 * 60 * 1000 + 5000, `kunci ≈ 15 menit (nyata ${Math.round(lockMs / 1000)}s)`);
ok("kegagalan ke-8 mengunci 15 menit (locked_until ≈ now()+15m)");

/* 3. Saat terkunci: kredensial BENAR ditolak, penghitung tidak bertambah. */
const whileLocked = await authenticateCredentials(emailA, BENAR, { ipAddress: "192.0.2.10" });
assert.match(fail(whileLocked).error, /15 menit/, "terkunci = jujur menyebut waktu tunggu");
assert.equal((await limitRow(emailA)).attempt_count, 8, "cek kunci mendahului kredensial (hitungan tetap 8)");
ok("kredensial benar saat terkunci tetap ditolak '15 menit' tanpa menambah hitungan");

/* 4. Jendela >15 menit → hitungan direset ke 1. */
await query(
  `UPDATE v9.login_rate_limits SET window_started_at = now() - interval '16 minutes', locked_until = NULL WHERE subject_hash = $1`,
  [await subjectHash(emailA)]
);
await authenticateCredentials(emailA, SALAH, { ipAddress: "192.0.2.10" });
assert.equal((await limitRow(emailA)).attempt_count, 1, "jendela lewat = reset ke 1");
ok("jendela 15 menit: hitungan direset, bukan akumulasi abadi");

/* 5. Kunci kedaluwarsa → login benar sukses; token disimpan sebagai hash. */
await query(
  `UPDATE v9.login_rate_limits SET attempt_count = 8, locked_until = now() - interval '1 minute' WHERE subject_hash = $1`,
  [await subjectHash(emailA)]
);
const success = await authenticateCredentials(emailA, BENAR, { ipAddress: "192.0.2.10", userAgent: "uji" });
assert.equal(success.ok, true, "setelah kunci kedaluwarsa, kredensial benar diterima");
assert.ok(success.token.length >= 43, "token acak base64url");
assert.equal(success.redirectTo, "/app/anggota", "arah sesuai peran member");
const sessionRow = (
  await query(`SELECT id FROM v9.sessions WHERE token_hash = $1`, [
    createHash("sha256").update(success.token).digest("hex"),
  ])
).rows[0];
assert.ok(sessionRow, "sesi tersimpan dengan token_hash = SHA-256(token)");
const rawRow = (await query(`SELECT id FROM v9.sessions WHERE token_hash = $1`, [success.token])).rows[0];
assert.equal(rawRow, undefined, "token mentah TIDAK pernah disimpan");
ok("kunci kedaluwarsa → login sukses; token disimpan sebagai hash (bukan mentah)");

/* 6. Isolasi subjek: email B tidak terpengaruh kunci A. Login sukses juga
      MEMBERSIHKAN penghitung (DELETE baris) — kontrak tambahan yang teruji. */
assert.equal(await limitRow(emailA), undefined, "login sukses menghapus penghitung gagal (baris bersih)");
for (let i = 1; i <= 8; i++) {
  await authenticateCredentials(emailA, SALAH, { ipAddress: "192.0.2.10" });
}
assert.ok((await limitRow(emailA)).locked_until, "8 kegagalan setelah reset mengunci lagi");
const other = await authenticateCredentials(emailB, BENAR, { ipAddress: "192.0.2.10" });
assert.equal(other.ok, true, "subjek B login normal walau subjek A terkunci");
const blockedAgain = await authenticateCredentials(emailA, BENAR, { ipAddress: "192.0.2.10" });
assert.match(fail(blockedAgain).error, /15 menit/, "subjek A tetap terkunci");
ok("isolasi subjek + pembersihan penghitung saat sukses (kunci tidak menular ke akun lain)");

console.log(`\ntest-d1-rate-limit: PASS — ${passed} kelompok uji (jendela 15 menit, ambang 8, kunci, reset, hash token, isolasi)`);
process.exit(0);
