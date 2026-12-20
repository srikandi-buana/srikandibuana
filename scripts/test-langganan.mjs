/**
 * test-langganan.mjs — Model langganan Dasar/Pro/Lembaga + paywall modul (langkah 52).
 * 5 bagian: (1) skema 0120; (2) konfigurasi rencana; (3) loader + gerbang modul;
 * (4) aksi setLanggananOrganisasi (guard super admin, audit); (5) kawat sumber.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema 0120 ── */
console.log("=== 1. Skema 0120 (PGlite) ===");
const db = new PGlite();
globalThis.__tutDb = db;
globalThis.__tutStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tutDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__tutStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0120_organization_subscriptions.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const org1 = (await db.query("SELECT id::text AS id FROM v9.organizations WHERE slug = 'srikandi-buana'")).rows[0].id;
const person = (await db.query("INSERT INTO v9.people(full_name) VALUES('Super Admin Uji') RETURNING id")).rows[0].id;
const userA = (await db.query("INSERT INTO v9.user_accounts(person_id,email,password_hash) VALUES($1,'admin@uji.test','x') RETURNING id", [person])).rows[0].id;

{
  const seed = (await db.query("SELECT tier, status, valid_until::text AS valid_until, grant_reason FROM v9.organization_subscriptions WHERE organization_id = $1", [org1])).rows;
  assert.equal(seed.length, 1, "organisasi pendiri beroleh catatan langganan");
  assert.equal(seed[0].tier, "lembaga");
  assert.equal(seed[0].status, "aktif");
  assert.equal(seed[0].valid_until, null, "pendiri tanpa batas waktu");
  assert.match(seed[0].grant_reason, /pendiri/);
}
await assert.rejects(
  () => db.query("INSERT INTO v9.organization_subscriptions(organization_id,tier,grant_reason) VALUES($1,'gold','uji')", [org1]),
  /check/i, "tier di luar daftar ditolak CHECK",
);
await assert.rejects(
  () => db.query("INSERT INTO v9.organization_subscriptions(organization_id,tier,status,grant_reason) VALUES($1,'dasar','kedaluwarsa','uji coba')", [org1]),
  /check/i, "status di luar daftar ditolak CHECK",
);
await assert.rejects(
  () => db.query("INSERT INTO v9.organization_subscriptions(organization_id,tier,valid_from,valid_until,grant_reason) VALUES($1,'dasar','2026-05-01','2026-04-01','uji coba')", [org1]),
  /check/i, "valid_until sebelum valid_from ditolak CHECK",
);
await assert.rejects(
  () => db.query("INSERT INTO v9.organization_subscriptions(organization_id,tier,grant_reason) VALUES($1,'dasar','x')", [org1]),
  /check/i, "alasan 3–500 wajib",
);
{
  const ledger = (await db.query("SELECT checksum FROM v9.schema_migrations WHERE name = '0120_organization_subscriptions.sql'")).rows[0];
  assert.equal(ledger?.checksum, "sha256:organization-subscriptions-20261130", "checksum ledger 0120");
}
const org2 = (await db.query("INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('kwt-mitra','KWT Mitra Sejahtera','Mitra') RETURNING id::text AS id")).rows[0].id;
console.log("PASS 1 — skema 0120 (seed pendiri, CHECK, ledger)");

/* ── 2. Konfigurasi rencana ── */
console.log("=== 2. Konfigurasi rencana (murni) ===");
const plansUrl = moduleUrl(read("../src/config/subscription-plans.ts"));
const plans = await import(plansUrl);
assert.deepEqual([...plans.TIER_URUT], ["dasar", "pro", "lembaga"]);
assert.deepEqual([...plans.modulesFor("dasar")], [], "dasar tanpa modul premium");
assert.deepEqual([...plans.modulesFor("pro")], ["ai", "bank"]);
assert.deepEqual([...plans.modulesFor("lembaga")], ["ai", "bank", "mobile"]);
for (const mod of plans.modulesFor("pro")) {
  assert.ok(plans.modulTermasuk("lembaga", mod), `lembaga mencakup modul pro: ${mod}`);
}
assert.equal(plans.modulTermasuk("dasar", "ai"), false);
assert.equal(plans.isTierKey("gold"), false);
assert.equal(plans.isPremiumModuleKey("ai"), true);
assert.equal(Object.keys(plans.PREMIUM_MODULES).length, 3, "tiga modul premium: ai, bank, mobile");
console.log("PASS 2 — konfigurasi rencana (progresif dasar ⊂ pro ⊂ lembaga)");

/* ── 3. Loader + gerbang modul ── */
console.log("=== 3. Loader + gerbang (runtime) ===");
const subsUrl = moduleUrl(read("../src/lib/subscription.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/config/subscription-plans"), JSON.stringify(plansUrl)));
const subs = await import(subsUrl);

{
  const l = await subs.muatLangganan(org1);
  assert.equal(l.tier, "lembaga", "pendiri = lembaga");
  const mobile = await subs.cekModulLangganan(org1, "mobile");
  assert.equal(mobile.ok, true, "modul mobile terbuka untuk lembaga");
}
{
  const l2 = await subs.muatLangganan(org2);
  assert.equal(l2.tier, "dasar", "tanpa baris = dasar (default jujur)");
  for (const [mod, kata] of [["ai", "Pro"], ["bank", "Pro"], ["mobile", "Lembaga"]]) {
    const hasil = await subs.cekModulLangganan(org2, mod);
    assert.equal(hasil.ok, false, `dasar: modul ${mod} terkunci`);
    assert.match(hasil.alasan, new RegExp(kata), `alasan menyebut paket ${kata}`);
  }
  assert.equal(subs.sistemLanggananTidakAktif(new Error('relation "v9.organization_subscriptions" does not exist')), true, "sentinel tabel hilang terdeteksi");
  assert.equal(subs.sistemLanggananTidakAktif(new Error("timeout")), false);
}
await db.query(
  "INSERT INTO v9.organization_subscriptions(organization_id,tier,status,grant_reason) VALUES($1,'pro','aktif','Uji paket Pro')",
  [org2],
);
{
  assert.equal((await subs.cekModulLangganan(org2, "ai")).ok, true, "pro membuka modul ai");
  assert.equal((await subs.cekModulLangganan(org2, "bank")).ok, true, "pro membuka modul bank");
  assert.equal((await subs.cekModulLangganan(org2, "mobile")).ok, false, "pro TIDAK membuka mobile");
  await db.query("UPDATE v9.organization_subscriptions SET status = 'masa_tenggang' WHERE organization_id = $1", [org2]);
  const tenggang = await subs.cekModulLangganan(org2, "ai");
  assert.equal(tenggang.ok, true, "masa tenggang: premium tetap jalan");
  assert.match(tenggang.peringatan ?? "", /masa tenggang/, "dengan peringatan terbuka");
  await db.query("UPDATE v9.organization_subscriptions SET status = 'berakhir' WHERE organization_id = $1", [org2]);
  const berakhir = await subs.cekModulLangganan(org2, "ai");
  assert.equal(berakhir.ok, false, "berakhir: premium terkunci");
  assert.match(berakhir.alasan, /berakhir/);
  await db.query(
    "UPDATE v9.organization_subscriptions SET status = 'aktif', valid_from = '2026-01-01', valid_until = '2026-02-01' WHERE organization_id = $1",
    [org2],
  );
  const lewat = await subs.cekModulLangganan(org2, "bank");
  assert.equal(lewat.ok, false, "lewat tanggal berlaku: premium terkunci");
  assert.match(lewat.alasan, /2026-02-01/);
}
console.log("PASS 3 — loader + gerbang (default dasar, tenggang, berakhir, lewat tanggal)");

/* ── 4. Aksi setLanggananOrganisasi ── */
console.log("=== 4. Aksi setLanggananOrganisasi ===");
const aksi = await import(moduleUrl(read("../src/app/actions/langganan.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/config/subscription-plans"), JSON.stringify(plansUrl))));

globalThis.__tutStub.identity = { userId: userA, organizationId: org1, roleKey: "organization_admin" };
{
  const hasil = await aksi.setLanggananOrganisasi({ organizationId: org2, tier: "pro", status: "aktif", alasan: "Uji kewenangan" });
  assert.equal(hasil.ok, false, "bukan super admin ditolak");
  assert.match(hasil.message, /super admin/);
}
globalThis.__tutStub.identity = { userId: userA, organizationId: org1, roleKey: "super_admin" };
assert.equal((await aksi.setLanggananOrganisasi({ organizationId: "bukan-uuid", tier: "pro", status: "aktif", alasan: "Uji validasi" })).ok, false, "organisasi valid");
assert.equal((await aksi.setLanggananOrganisasi({ organizationId: org2, tier: "gold", status: "aktif", alasan: "Uji validasi" })).ok, false, "tier valid");
assert.equal((await aksi.setLanggananOrganisasi({ organizationId: org2, tier: "pro", status: "aktif", alasan: "x" })).ok, false, "alasan 3–500 wajib");
assert.equal((await aksi.setLanggananOrganisasi({ organizationId: org2, tier: "pro", status: "aktif", validUntil: "31-12-2027", alasan: "Uji tanggal" })).ok, false, "format tanggal YYYY-MM-DD");
{
  const hasil = await aksi.setLanggananOrganisasi({
    organizationId: org2, tier: "dasar", status: "aktif", validUntil: "", alasan: "Penyesuaian paket setelah evaluasi tahunan.",
  });
  assert.equal(hasil.ok, true, hasil.message);
  assert.match(hasil.message, /dasar/);
  const row = (await db.query("SELECT tier, status, valid_until::text AS valid_until, granted_by::text AS granted_by FROM v9.organization_subscriptions WHERE organization_id = $1", [org2])).rows[0];
  assert.equal(row.tier, "dasar", "baris diperbarui (upsert)");
  assert.equal(row.valid_until, null, "kosong = tanpa batas");
  assert.equal(row.granted_by, userA, "pemberi tercatat");
  const audit = (await db.query("SELECT before_state->>'tier' AS before_tier, after_state->>'tier' AS after_tier FROM v9.audit_events WHERE action = 'subscription.changed' ORDER BY occurred_at DESC LIMIT 1")).rows[0];
  assert.ok(audit, "audit subscription.changed tercatat");
  assert.equal(audit.before_tier, "pro", "audit memuat sebelum");
  assert.equal(audit.after_tier, "dasar", "audit memuat sesudah");
}
{
  const org3 = (await db.query("INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('kwt-baru','KWT Baru Bersama','Baru') RETURNING id::text AS id")).rows[0].id;
  const hasil = await aksi.setLanggananOrganisasi({
    organizationId: org3, tier: "pro", status: "masa_tenggang", validUntil: "2027-12-31", alasan: "Uji coba Pro 14 hari untuk KWT Baru Bersama.",
  });
  assert.equal(hasil.ok, true, hasil.message);
  const row = (await db.query("SELECT tier, status, valid_until::text AS valid_until FROM v9.organization_subscriptions WHERE organization_id = $1", [org3])).rows[0];
  assert.equal(row.tier, "pro", "baris baru tercipta (upsert insert)");
  assert.equal(row.status, "masa_tenggang");
  assert.equal(row.valid_until, "2027-12-31");
}
console.log("PASS 4 — aksi (guard super admin, validasi, upsert + audit sebelum-sesudah)");

/* ── 5. Kawat sumber ── */
console.log("=== 5. Kawat sumber ===");
for (const file of ["tanya-srikandi.ts", "laporan-ai.ts", "analitik.ts"]) {
  const src = read(`../src/app/actions/${file}`);
  assert.match(src, /cekModulLangganan\(identity\.organizationId, "ai"\)/, `${file} bergerbang modul ai`);
}
const bankSrc = read("../src/app/actions/bank-reconciliation.ts");
assert.equal((bankSrc.match(/cekModulLangganan\(identity\.organizationId, "bank"\)/g) ?? []).length, 5, "5 aksi bank bergerbang modul bank");
const homeSrc = read("../src/app/api/mobile/home/route.ts");
assert.match(homeSrc, /cekModulLangganan\(identity\.organizationId, "mobile"\)/);
assert.match(homeSrc, /paywall: true/, "paywall mobile dilaporkan terbuka (bukan disembunyikan)");

const migrasi = read("../db/migrations/0120_organization_subscriptions.sql");
assert.match(migrasi, /GRANT SELECT, INSERT, UPDATE ON v9\.organization_subscriptions TO v9_app/);
assert.ok(!/DELETE/.test(migrasi.replace(/ON DELETE RESTRICT|ON DELETE SET NULL/g, "")), "tanpa hak DELETE (riwayat jujur)");
assert.match(migrasi, /'lembaga'/, "seed pendiri = lembaga");

const navSrc = read("../src/app/studio/layout.tsx");
assert.match(navSrc, /Langganan & Paket/);
const pageSrc = read("../src/app/studio/langganan/page.tsx");
assert.match(pageSrc, /super_admin/);
const consoleSrc = read("../src/components/studio/langganan-console.tsx");
assert.match(consoleSrc, /KEPUTUSAN langganan, bukan pembayaran/, "label jujur: keputusan ≠ pembayaran");
assert.match(consoleSrc, /subscription\.changed/);
const pengaturanSrc = read("../src/app/app/(area)/pengurus/pengaturan/page.tsx");
assert.match(pengaturanSrc, /Langganan platform/);
assert.match(pengaturanSrc, /tidak pernah dikunci/, "janji jujur: operasi inti tidak dikunci");
const plansSrc = read("../src/config/subscription-plans.ts");
assert.match(plansSrc, /BATAS KOMERSIAL/);
assert.match(plansSrc, /BATAS KEAMANAN/);
console.log("PASS 5 — kawat sumber (gerbang ai/bank/mobile, studio, pengaturan, label jujur)");

console.log("ALL 5 PARTS PASS");
