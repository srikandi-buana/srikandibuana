/**
 * verify-tenant-isolation.mjs — D2 Organisasi & Struktur: isolasi lintas organisasi.
 * Kontrak sumber (tanpa dependensi) sesuai kewajiban V10_DOMAIN_ORGANISASI_STRUKTUR.md
 * ("wajib tambah uji isolasi lintas organisasi"): setiap akses data multi-tenant
 * disaring per organisasi — termasuk kuasa terdelegasi yang sebelumnya bocor
 * lintas organisasi (query konsumsi delegasi di session.ts kini memfilter
 * organization_id delegasi = organisasi sesi).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(resolve(root, p), "utf8");

const session = read("src/lib/session.ts");
const delegasi = read("src/app/actions/approval-delegations.ts");
const agriculture = read("src/app/actions/agriculture.ts");
const orders = read("src/app/actions/business-orders.ts");

/* 1. Kuasa terdelegasi TIDAK boleh bocor lintas organisasi (temuan & perbaikan Fase 4). */
assert.match(
  session,
  /delegation\.organization_id = assignment\.organization_id/,
  "query konsumsi delegasi wajib memfilter organization_id = organisasi sesi",
);

/* 2. Delegasi: tulis & cabut terikat organisasi identitas. */
assert.match(delegasi, /SELECT \$\{identity\.organizationId\}, delegator\.id, delegate\.id/, "insert delegasi terikat organisasi identitas");
assert.match(delegasi, /delegation\.organization_id = \$\{identity\.organizationId\}/, "revoke delegasi terikat organisasi identitas");
assert.match(delegasi, /revoked_at IS NULL/, "revoke hanya menyentuh delegasi aktif");

/* 3. Aplikasi lahan (field_applications): query mutasi menyaring organisasi + field_key. */
assert.match(agriculture, /WHERE application\.organization_id = \$\{identity\.organizationId\}/, "mutasi field_applications menyaring organisasi identitas");
assert.match(agriculture, /application\.field_key = 'pertanian'/, "aplikasi lahan dikunci per field_key");

/* 4. Sampel multi-tenant lain (unit usaha): pesanan/pembayaran menyaring organisasi. */
assert.match(orders, /order_row\.organization_id = \$\{identity\.organizationId\}/, "query pesanan menyaring organisasi identitas");
assert.match(orders, /product\.organization_id = \$\{identity\.organizationId\}/, "katalog produk menyaring organisasi identitas");

/* 5. Kunci komposit multi-tenant (ADR: field_applications PK (organization_id, field_key)). */
const migration = read("db/migrations/0121_organization_applications.sql");
assert.match(migration, /ADD PRIMARY KEY \(organization_id, field_key\)/, "PK komposit (organization_id, field_key) dipertahankan sejak 0121");

console.log("Isolasi lintas organisasi (termasuk kuasa terdelegasi): PASS");
