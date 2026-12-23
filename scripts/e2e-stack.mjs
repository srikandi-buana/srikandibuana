#!/usr/bin/env node
/**
 * e2e-stack — lingkungan e2e lokal (V10 §6.4-1): PostgreSQL asli (binari
 * embedded-postgres) + instalasi segar rantai migrasi penuh (freshInstallSchema yang
 * sama dengan alur produksi) + server Next.js asli pada 0.0.0.0:3100.
 *
 * Bukan mock: seluruh tumpukan nyata — hanya berjalan di lingkungan uji lokal.
 * Jalankan: node scripts/e2e-stack.mjs  (biarkan berjalan; hentikan dengan Ctrl-C
 * atau stop_process). Butuh `npm run build` (dibangun otomatis bila .next absen).
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import EmbeddedPostgres from "embedded-postgres";
import { freshInstallSql } from "./fresh-install-schema.mjs";

const PG_PORT = 5433;
const APP_PORT = 3100;
const PG_DIR = new URL("../.cache/e2e-pg/", import.meta.url).pathname;
const DB_NAME = "srikandi_e2e";
const runtimePassword = randomBytes(32).toString("hex"); // 64-hex, sekali pakai

function log(msg) {
  console.log(`[e2e-stack] ${msg}`);
}

// 1. PostgreSQL asli
rmSync(PG_DIR, { recursive: true, force: true });
const pg = new EmbeddedPostgres({
  databaseDir: PG_DIR,
  user: "postgres",
  password: "postgres",
  port: PG_PORT,
  persistent: true,
});
await pg.initialise();
await pg.start();
log(`PostgreSQL berjalan di :${PG_PORT}`);

// 2. Instalasi segar — satu pernyataan yang sama dengan alur produksi
const superuser = postgres({ host: "127.0.0.1", port: PG_PORT, user: "postgres", password: "postgres", database: "postgres", max: 1 });
await superuser.unsafe(`CREATE DATABASE ${DB_NAME}`);
await superuser.end();
const install = postgres({ host: "127.0.0.1", port: PG_PORT, user: "postgres", password: "postgres", database: DB_NAME, max: 1 });
await install.unsafe(freshInstallSql(runtimePassword));
await install.end();
const runtimeUrl = `postgres://v9_app:${runtimePassword}@127.0.0.1:${PG_PORT}/${DB_NAME}?sslmode=disable`;
const verify = postgres(runtimeUrl, { max: 1 });
// Catatan: v9_app sengaja TIDAK berhak baca v9.schema_migrations (REVOKE oleh
// desain instalasi) — verifikasi memakai tabel yang sah dibaca runtime.
const hasil = await verify.unsafe("SELECT count(*)::int AS n FROM v9.organizations");
await verify.end();
log(`Instalasi segar selesai — ${hasil[0]?.n ?? 0} organisasi awal; ledger runtime-role terpasang`);

// 3. Server Next.js asli
const appEnv = {
  ...process.env,
  V9_DATABASE_URL: runtimeUrl,
  V9_DATABASE_SSL: "disable",
  V9_HASH_PEPPER: randomBytes(32).toString("hex"),
  APP_URL: `http://localhost:${APP_PORT}`,
  MEMBER_ACTIVATION_ORIGIN: `http://localhost:${APP_PORT}`,
  DOCUMENT_VERIFICATION_ORIGIN: `http://localhost:${APP_PORT}`,
  CRON_SECRET: randomBytes(16).toString("hex"),
  NODE_ENV: "production",
  PORT: String(APP_PORT),
  HOSTNAME: "0.0.0.0",
};
if (!existsSync(new URL("../.next/BUILD_ID", import.meta.url))) {
  log("build Next.js tidak ada — membangun (sekali)…");
  execFileSync("npx", ["next", "build"], { cwd: new URL("..", import.meta.url).pathname, env: appEnv, stdio: "inherit" });
}
log(`menjalankan next start di 0.0.0.0:${APP_PORT}…`);
const app = spawn("npx", ["next", "start", "-H", "0.0.0.0", "-p", String(APP_PORT)], {
  cwd: new URL("..", import.meta.url).pathname,
  env: appEnv,
  stdio: "inherit",
});
const tutup = async () => {
  try { app.kill("SIGTERM"); } catch {}
  try { await pg.stop(); } catch {}
  process.exit(0);
};
process.on("SIGTERM", tutup);
process.on("SIGINT", tutup);
app.on("exit", (code) => {
  log(`next start keluar (code ${code})`);
  pg.stop().finally(() => process.exit(code ?? 0));
});
