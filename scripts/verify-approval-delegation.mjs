/**
 * verify-approval-delegation.mjs — D7 Pengurus & Analitik: delegasi persetujuan.
 * Kontrak sumber (tanpa dependensi) sesuai kewajiban V10_DOMAIN_PENGURUS_ANALITIK.md
 * ("wajib uji masa berlaku/delegasi"): setiap delegasi beralasan, berrantang waktu,
 * kekuasaan terbatas daftar resmi, delegator ≠ penerima, tercatat di audit, dan
 * konsumsinya hanya saat masih berlaku + belum dicabut + dalam organisasi yang sama.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(resolve(root, p), "utf8");

const delegasi = read("src/app/actions/approval-delegations.ts");
const session = read("src/lib/session.ts");
const governance = read("src/lib/governance.ts");

/* 1. Pembuatan: delegator ≠ penerima, rentang waktu valid, alasan wajib. */
assert.match(delegasi, /delegatorUserId === delegateUserId/, "delegator tidak boleh dirinya sendiri");
assert.match(delegasi, /new Date\(validUntil\) <= new Date\(validFrom\)/, "rentang waktu wajib valid (berakhir setelah mulai)");
assert.match(delegasi, /reason\.length < 3 \|\| reason\.length > 500/, "alasan dibatasi panjangnya");

/* 2. Kekuasaan terbatas daftar resmi (DELEGATABLE_POWERS). */
assert.match(delegasi, /DELEGATABLE_POWERS as readonly string\[\]/, "kuasa diperiksa terhadap daftar resmi");
assert.match(governance, /export const DELEGATABLE_POWERS = \[/, "daftar kuasa terdelegasi terdefinisi di governance");
assert.match(governance, /"organization:team:approve"/, "daftar memuat kuasa persetujuan kepengurusan");

/* 3. Jejak audit lengkap untuk buat + cabut (creator ≠ verifier; terlacak). */
assert.match(delegasi, /'approval_delegation\.created'/, "pembuatan delegasi diaudit");
assert.match(delegasi, /'approval_delegation\.revoked'/, "pencabutan delegasi diaudit");
assert.match(delegasi, /created_by/, "pembuat delegasi tercatat");

/* 4. Konsumsi (session.ts): hanya yang masih berlaku, belum dicabut, dan seorganisasi. */
assert.match(session, /delegation\.revoked_at IS NULL/, "delegasi dicabut tidak lagi memberi kuasa");
assert.match(session, /delegation\.valid_from <= now\(\)/, "kuasa aktif setelah valid_from");
assert.match(session, /delegation\.valid_until > now\(\)/, "kuasa berakhir setelah valid_until");
assert.match(session, /delegation\.organization_id = assignment\.organization_id/, "kuasa hanya berlaku di organisasi pemberi");
assert.match(session, /unnest\(delegation\.powers\)/, "kuasa dikumpulkan per-kekuasaan (bukan seluruh hak)");

console.log("Delegasi persetujuan (masa berlaku + batas kuasa + audit): PASS");
