#!/usr/bin/env node
/**
 * Kontrak retry koneksi (insiden 500 intermiten `write CONNECTION_DESTROYED`):
 *  1. Klasifikasi di src/lib/db-errors.ts harus benar secara fungsional:
 *     kueri baca + error soket → retry; kueri tulis / timeout guard → jangan.
 *  2. src/lib/db.ts harus memakai klasifikator itu (retry + recycle) dan
 *     CONNECTION_DESTROYED harus ada dalam daftar kode koneksi.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const root = process.cwd();
let failed = 0;
const pass = (message) => console.log("PASS", message);
const fail = (message) => {
  failed += 1;
  console.error("FAIL", message);
};

const stripComments = (source) => source.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");

// --- 1. Uji fungsional klasifikasi ------------------------------------------
const errorsSource = readFileSync(join(root, "src/lib/db-errors.ts"), "utf8");
const errorsJs = ts.transpileModule(errorsSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = await import(`data:text/javascript;base64,${Buffer.from(errorsJs).toString("base64")}`);
const { CONNECT_ERROR_CODES, shouldRetryQuery, isReadOnlyQuery, isGuardTimeout } = mod;

const destroyed = Object.assign(new Error("write CONNECTION_DESTROYED aws-0-ap-southeast-1.pooler.supabase.com:6543"), {
  code: "CONNECTION_DESTROYED",
});
const closedRead = Object.assign(new Error("read ECONNRESET host:5432"), { code: "ECONNRESET" });
const guardTimeout = Object.assign(new Error("Query timed out after 20000ms; pool recycled."), {
  code: "CONNECT_TIMEOUT",
});
const serverError = Object.assign(new Error("no rows in result set"), { code: "NOT_A_CONNECTION" });

const cases = [
  ["SELECT + CONNECTION_DESTROYED → retry", shouldRetryQuery(destroyed, "SELECT 1"), true],
  ["INSERT + CONNECTION_DESTROYED → TIDAK retry", shouldRetryQuery(destroyed, "INSERT INTO v9.ledger (name) VALUES ('x')"), false],
  ["UPDATE + ECONNRESET → TIDAK retry", shouldRetryQuery(closedRead, "UPDATE v9.sessions SET revoked_at = now()"), false],
  ["SELECT + ECONNRESET → retry", shouldRetryQuery(closedRead, "\n  SELECT count(*) FROM v9.field_tasks\n"), true],
  ["WITH (CTE tulis) + error soket → TIDAK retry", shouldRetryQuery(destroyed, "WITH gone AS (DELETE FROM v9.sessions RETURNING id) SELECT * FROM gone"), false],
  ["WITH (CTE baca, grafik) + error soket → retry", shouldRetryQuery(destroyed, "WITH days AS (SELECT generate_series((now()::date - 29)::timestamp, now()::date::timestamp, interval '1 day')::date AS day) SELECT to_char(days.day, 'YYYY-MM-DD') FROM days"), true],
  ["SELECT + timeout guard → retry (baca idempoten)", shouldRetryQuery(guardTimeout, "SELECT 1"), true],
  ["INSERT + timeout guard → TIDAK retry", shouldRetryQuery(guardTimeout, "INSERT INTO v9.finance_journals (organization_id) VALUES ('x')"), false],
  ["SELECT + error non-koneksi → TIDAK retry", shouldRetryQuery(serverError, "SELECT 1"), false],
  ["CONNECTION_DESTROYED terdaftar", CONNECT_ERROR_CODES.has("CONNECTION_DESTROYED"), true],
  ["CONNECTION_CLOSED terdaftar", CONNECT_ERROR_CODES.has("CONNECTION_CLOSED"), true],
  ["isReadOnlyQuery SELECT", isReadOnlyQuery("select 1"), true],
  ["isReadOnlyQuery INSERT", isReadOnlyQuery("INSERT INTO t VALUES (1)"), false],
  ["isReadOnlyQuery SELECT FOR UPDATE dianggap tulis", isReadOnlyQuery("SELECT * FROM t FOR UPDATE"), false],
  ["isGuardTimeout", isGuardTimeout(guardTimeout), true],
];
for (const [label, actual, expected] of cases) {
  if (actual === expected) pass(label);
  else fail(`${label} — dapat ${actual}, mengharapkan ${expected}`);
}

// --- 2. db.ts memakai klasifikator + retry + recycle -------------------------
const dbSource = stripComments(readFileSync(join(root, "src/lib/db.ts"), "utf8"));
if (dbSource.includes("shouldRetryQuery")) {
  pass("db.ts memakai klasifikator db-errors");
} else {
  fail("db.ts harus memakai shouldRetryQuery dari src/lib/db-errors.ts");
}
if (dbSource.includes("recycle()")) {
  pass("db.ts membuang soket mati (recycle) pada timeout guard");
} else {
  fail("db.ts harus memanggil recycle() pada timeout guard");
}
if (!/["']use server["']/.test(dbSource) && dbSource.includes('import "server-only"')) {
  pass("db.ts tetap server-only");
} else {
  fail("db.ts harus server-only, bukan use-server");
}
if (/RETRY_DELAYS_MS/.test(dbSource) && /continue;/.test(dbSource)) {
  pass("runner memiliki loop retry");
} else {
  fail("runner db.ts harus memiliki loop retry");
}

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (String(pkg.scripts?.["test:core-shell-contract"] ?? "").includes("verify-db-retry-contract.mjs")) {
  pass("verify-db-retry-contract.mjs terhubung ke test:core-shell-contract");
} else {
  fail("verify-db-retry-contract.mjs belum terhubung ke test:core-shell-contract");
}

if (dbSource.includes("queueTail") && dbSource.includes("QUERY_BUDGET_MS")) {
  pass("runner memakai antrean serial + anggaran total per panggilan kueri");
} else {
  fail("runner harus mengantre kueri secara serial dengan anggaran total (anti badai guard-retry)");
}

if (dbSource.includes("isGuardTimeout(error)")) {
  pass("withConnectRetry tidak mengulang timeout stall (guard/anggaran sudah dihitung)");
} else {
  fail("withConnectRetry harus melewati timeout stall agar waktu tunggu tidak terlipat ganda");
}

const masukLoadingPath = join(root, "src/app/masuk/loading.tsx");
if (!existsSync(masukLoadingPath)) {
  fail("src/app/masuk/loading.tsx wajib ada (fallback streaming, bukan layar putih)");
} else {
  const masukLoading = readFileSync(masukLoadingPath, "utf8");
  if (masukLoading.includes("bg-[#0b2417]") || masukLoading.includes("bg-[var(--sb-primary-950)]")) {
    pass("loading halaman masuk gelap bermerek (bukan halaman putih kosong)");
  } else {
    fail("loading halaman masuk harus memakai latar gelap bermerek");
  }
}

if (failed > 0) {
  console.error(`\nDB retry contract verification failed (${failed} failing checks)`);
  process.exit(1);
}
console.log("\nDB retry contract verification passed");
