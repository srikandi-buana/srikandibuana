/**
 * test-onboarding-organisasi.mjs — Onboarding mandiri organisasi baru (langkah 53).
 * 5 bagian: (1) skema 0121 (pengajuan + kunci multi-tenant bidang); (2) lib murni;
 * (3) aksi ajukan (publik, honeypot, hash, audit); (4) keputusan super admin
 * (provision lengkap + langganan Dasar + audit berantai; tolak beralasan);
 * (5) kawat sumber (halaman publik, konsol Studio, nav, tautan).
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema 0121 (PGlite) ── */
console.log("=== 1. Skema 0121 (PGlite) ===");
const db = new PGlite();
globalThis.__tutDb = db;
globalThis.__tutStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tutDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__tutStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const passUrl = moduleUrl(`export async function hashPassword(p){return 'hash-scrypt:'+p;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0120_organization_subscriptions.sql", "0121_organization_applications.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}

{
  const kolom = (await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name='organization_applications'`)).rows.map((r) => r.column_name);
  for (const wajib of ["reference_no", "legal_name", "requested_slug", "admin_email", "admin_password_hash", "status", "reviewed_by", "review_note", "organization_id", "admin_account_id"]) {
    assert.ok(kolom.includes(wajib), `kolom ${wajib} ada`);
  }
  const ledger = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0121_organization_applications.sql'`)).rows[0];
  assert.equal(ledger?.checksum, "sha256:organization-applications-20261130", "checksum ledger 0121");
}
// CHECK konsistensi.
await assert.rejects(
  () => db.query(`INSERT INTO v9.organization_applications(legal_name,short_name,requested_slug,admin_full_name,admin_email,admin_password_hash,consent_version,consented_at) VALUES('Org Uji','Uji','ORG UJI SALAH','Admin Uji','a@u.test','h','cv',now())`),
  /check/i, "slug tidak valid ditolak CHECK",
);
await assert.rejects(
  () => db.query(`INSERT INTO v9.organization_applications(legal_name,short_name,requested_slug,admin_full_name,admin_email,admin_password_hash,consent_version,consented_at,status) VALUES('Org Uji','Uji','org-uji','Admin Uji','a@u.test','h','cv',now(),'diproses')`),
  /check/i, "status di luar daftar ditolak CHECK",
);
await assert.rejects(
  () => db.query(`INSERT INTO v9.organization_applications(legal_name,short_name,requested_slug,admin_full_name,admin_email,admin_password_hash,consent_version,consented_at) VALUES('Org Uji','Uji','org-uji','Admin Uji','a@u.test',NULL,'cv',now())`),
  /check/i, "menunggu tanpa hash kata sandi ditolak CHECK",
);
// Unik parsial: email/slug pending tidak boleh ganda; bebas lagi setelah diputuskan.
const org1 = (await db.query(`SELECT id::text AS id FROM v9.organizations WHERE slug='srikandi-buana'`)).rows[0].id;
await db.query(`INSERT INTO v9.organization_applications(legal_name,short_name,requested_slug,admin_full_name,admin_email,admin_password_hash,consent_version,consented_at) VALUES('Org Uji','Uji','org-uji','Admin Uji','uji@u.test','h','cv',now())`);
await assert.rejects(
  () => db.query(`INSERT INTO v9.organization_applications(legal_name,short_name,requested_slug,admin_full_name,admin_email,admin_password_hash,consent_version,consented_at) VALUES('Org Uji 2','Uji2','org-uji-lain','Admin Uji','uji@u.test','h','cv',now())`),
  /duplicate|unique/i, "email pending ganda ditolak",
);
await assert.rejects(
  () => db.query(`INSERT INTO v9.organization_applications(legal_name,short_name,requested_slug,admin_full_name,admin_email,admin_password_hash,consent_version,consented_at) VALUES('Org Uji 3','Uji3','org-uji','Admin Lain','lain@u.test','h','cv',now())`),
  /duplicate|unique/i, "slug pending ganda ditolak",
);
// Multi-tenant bidang: organisasi kedua boleh memakai field_key & route yang sama.
{
  const org2 = (await db.query(`INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('org-kedua','Organisasi Kedua','Kedua') RETURNING id::text AS id`)).rows[0].id;
  const unit2 = (await db.query(`INSERT INTO v9.organization_units(organization_id,unit_key,name,unit_type) VALUES($1,'usaha','Bidang Usaha','field') RETURNING id::text AS id`, [org2])).rows[0].id;
  await db.query(`INSERT INTO v9.field_applications(field_key,organization_id,unit_id,name,short_name,route,mandate,display_order) VALUES('usaha',$1,$2,'Bidang Usaha','Usaha','/app/bidang/usaha','Mandat.',10)`, [org2, unit2]);
  const n = (await db.query(`SELECT count(*)::int AS n FROM v9.field_applications WHERE field_key='usaha'`)).rows[0].n;
  assert.equal(n, 2, "pendiri + organisasi kedua masing-masing punya 'usaha' — unik per organisasi, bukan global");
  // Duplikat dalam organisasi yang sama tetap ditolak.
  await assert.rejects(
    () => db.query(`INSERT INTO v9.field_applications(field_key,organization_id,unit_id,name,short_name,route,mandate,display_order) VALUES('usaha',$1,$2,'Duplikat','Dup','/app/bidang/usaha-lain','Mandat.',20)`, [org2, unit2]),
    /duplicate|unique/i, "field_key ganda dalam satu organisasi ditolak",
  );
}
console.log("PASS 1 — skema 0121 (CHECK, unik parsial, kunci bidang multi-tenant, ledger)");

/* ── 2. Lib murni ── */
console.log("=== 2. Lib murni ===");
const lib = await import(moduleUrl(read("../src/lib/onboarding-organisasi.ts")));
assert.equal(lib.slugifyOrganisasi("KWT Maju Bersama!"), "kwt-maju-bersama");
const isiLolos = {
  legalName: "KWT Maju Bersama", shortName: "Maju Bersama", slug: "kwt-maju-bersama", address: "Jl. Melati 1",
  adminNama: "Siti Aminah", adminEmail: "siti@maju.test", adminTelepon: "081234567890",
  kataSandi: "kata-sandi-panjang-1", kataSandiUlang: "kata-sandi-panjang-1", setuju: true,
};
assert.deepEqual(lib.validasiPengajuanOrganisasi(isiLolos), [], "isian sah lolos");
assert.ok(lib.validasiPengajuanOrganisasi({ ...isiLolos, slug: "Salah Slug" }).length > 0, "slug tidak sah ditolak");
assert.ok(lib.validasiPengajuanOrganisasi({ ...isiLolos, kataSandi: "pendek" }).length > 0, "kata sandi pendek ditolak");
assert.ok(lib.validasiPengajuanOrganisasi({ ...isiLolos, kataSandiUlang: "beda" }).length > 0, "ulangan tidak cocok ditolak");
assert.ok(lib.validasiPengajuanOrganisasi({ ...isiLolos, setuju: false }).length > 0, "tanpa persetujuan ditolak");
assert.equal(lib.UNIT_DASAR_ORGANISASI.length, 7, "7 unit bawaan (3 inti + 4 bidang)");
assert.equal(lib.BIDANG_DASAR_ORGANISASI.length, 4, "4 registri bidang bawaan");
for (const b of lib.BIDANG_DASAR_ORGANISASI) {
  assert.ok(b.route.startsWith("/app/bidang/"), `route ${b.fieldKey}`);
  assert.ok(b.mandat.length > 10, `mandat ${b.fieldKey} terisi`);
}
console.log("PASS 2 — lib murni (slug, validasi, rencana unit/bidang)");

/* ── 3. Aksi ajukan (publik) ── */
console.log("=== 3. Aksi ajukan ===");
const actionUrl = moduleUrl(read("../src/app/actions/onboarding-organisasi.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/password"), JSON.stringify(passUrl))
  .replace(quote("@/lib/onboarding-organisasi"), JSON.stringify(moduleUrl(read("../src/lib/onboarding-organisasi.ts")))));
const aksi = await import(actionUrl);

const buatForm = (isi) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(isi)) fd.set(k, String(v));
  return fd;
};

{
  const res = await aksi.ajukanOrganisasiBaru({}, buatForm({ website: "https://spam.test", legal_name: "X", short_name: "Y", slug: "x", admin_nama: "Z", admin_email: "z@z.test", kata_sandi: "kata-sandi-panjang-1", kata_sandi_ulang: "kata-sandi-panjang-1", setuju: "on" }));
  assert.equal(res.ok, false);
  assert.match(res.message, /Formulir tidak dapat diproses/, "honeypot menolak");
}
{
  const res = await aksi.ajukanOrganisasiBaru({}, buatForm({ legal_name: "KWT Sejahtera", short_name: "Sejahtera", slug: "kwt sejahtera SALAH", admin_nama: "Rina", admin_email: "bukan-email", kata_sandi: "pendek", kata_sandi_ulang: "beda", setuju: "" }));
  assert.equal(res.ok, false);
  assert.ok((res.errors ?? []).length >= 3, "validasi mengembalikan daftar kesalahan");
}
let appId;
{
  const res = await aksi.ajukanOrganisasiBaru({}, buatForm({
    legal_name: "KWT Sejahtera", short_name: "Sejahtera", slug: "kwt-sejahtera", address: "Jl. Mawar 2",
    admin_nama: "Rina Wulandari", admin_email: "rina@sejahtera.test", admin_telepon: "08123456789",
    kata_sandi: "kata-sandi-panjang-1", kata_sandi_ulang: "kata-sandi-panjang-1", setuju: "on",
  }));
  assert.equal(res.ok, true, `ajukan sukses: ${res.message}`);
  assert.match(res.referenceNo ?? "", /^ORG-\d{4}-\d{6}$/, "nomor referensi ORG-TAHUN-NOMOR");
  const baris = (await db.query(`SELECT id::text AS id, status, admin_password_hash, consent_version FROM v9.organization_applications WHERE admin_email='rina@sejahtera.test'`)).rows[0];
  appId = baris.id;
  assert.equal(baris.status, "menunggu");
  assert.equal(baris.admin_password_hash, "hash-scrypt:kata-sandi-panjang-1", "hash tersimpan, bukan plaintext");
  assert.ok(baris.consent_version.length > 0);
  const audit = (await db.query(`SELECT count(*)::int AS n FROM v9.audit_events WHERE action='organization_application.submitted' AND actor_user_id IS NULL AND organization_id IS NULL`)).rows[0].n;
  assert.equal(audit, 1, "audit submitted tercatat (pelaku NULL — aksi publik)");
}
{
  const res = await aksi.ajukanOrganisasiBaru({}, buatForm({
    legal_name: "KWT Lain", short_name: "Lain", slug: "kwt-lain", admin_nama: "Rina Wulandari",
    admin_email: "rina@sejahtera.test", kata_sandi: "kata-sandi-panjang-1", kata_sandi_ulang: "kata-sandi-panjang-1", setuju: "on",
  }));
  assert.equal(res.ok, false);
  assert.match(res.message, /sudah dipakai pengajuan lain|sudah terdaftar/, "email pending ganda ditolak");
}
console.log("PASS 3 — aksi ajukan (honeypot, validasi, hash, audit publik, anti-ganda)");

/* ── 4. Keputusan super admin ── */
console.log("=== 4. Keputusan super admin ===");
const personAdmin = (await db.query(`INSERT INTO v9.people(full_name) VALUES('Super Admin Platform') RETURNING id`)).rows[0].id;
const userAdmin = (await db.query(`INSERT INTO v9.user_accounts(person_id,email,password_hash) VALUES($1,'admin@platform.test','x') RETURNING id`, [personAdmin])).rows[0].id;

globalThis.__tutStub.identity = { userId: userAdmin, organizationId: org1, roleKey: "platform_admin", permissions: ["*"] };
{
  const res = await aksi.setujuiPengajuanOrganisasi({ applicationId: appId, catatan: "" });
  assert.equal(res.ok, false);
  assert.match(res.message, /Hanya Super User/, "platform_admin ditolak");
}
globalThis.__tutStub.identity = { userId: userAdmin, organizationId: org1, roleKey: "super_admin", permissions: ["*"] };
{
  const res = await aksi.setujuiPengajuanOrganisasi({ applicationId: appId, catatan: "Data lengkap." });
  assert.equal(res.ok, true, `setujui sukses: ${res.message}`);

  const orgBaru = (await db.query(`SELECT id::text AS id FROM v9.organizations WHERE slug='kwt-sejahtera'`)).rows[0].id;
  const akun = (await db.query(`SELECT status, email_verified_at, password_hash, must_change_password FROM v9.user_accounts WHERE email='rina@sejahtera.test'`)).rows[0];
  assert.equal(akun.status, "active");
  assert.ok(akun.email_verified_at, "email_verified_at terisi (ikuti pola pendaftaran publik)");
  assert.equal(akun.password_hash, "hash-scrypt:kata-sandi-panjang-1", "hash pendaftar dipindah ke akun");
  assert.equal(akun.must_change_password, false);
  const peran = (await db.query(`SELECT role_key, scope_kind, is_active FROM v9.role_assignments WHERE organization_id=$1 AND user_id=(SELECT id FROM v9.user_accounts WHERE email='rina@sejahtera.test')`, [orgBaru])).rows[0];
  assert.equal(peran.role_key, "organization_admin");
  assert.equal(peran.scope_kind, "organization");
  assert.equal(peran.is_active, true);
  const nUnit = (await db.query(`SELECT count(*)::int AS n FROM v9.organization_units WHERE organization_id=$1`, [orgBaru])).rows[0].n;
  assert.equal(nUnit, 7, "7 unit bawaan terprovision");
  const nBidang = (await db.query(`SELECT count(*)::int AS n FROM v9.field_applications WHERE organization_id=$1`, [orgBaru])).rows[0].n;
  assert.equal(nBidang, 4, "4 registri bidang terprovision");
  const nTotalBidang = (await db.query(`SELECT count(*)::int AS n FROM v9.field_applications`)).rows[0].n;
  assert.equal(nTotalBidang, 9, "pendiri 4 + org-kedua 1 + kwt-sejahtera 4 = 9 baris dengan field_key unik per organisasi");
  const langganan = (await db.query(`SELECT tier, status, granted_by::text AS granted_by, grant_reason FROM v9.organization_subscriptions WHERE organization_id=$1`, [orgBaru])).rows[0];
  assert.equal(langganan.tier, "dasar");
  assert.equal(langganan.status, "aktif");
  assert.equal(langganan.granted_by, userAdmin, "langganan Dasar diberikan atas nama penyetuju");
  assert.match(langganan.grant_reason, /Onboarding mandiri/);
  const appRow = (await db.query(`SELECT status, admin_password_hash, organization_id::text AS organization_id, admin_account_id::text AS admin_account_id, reviewed_by::text AS reviewed_by FROM v9.organization_applications WHERE id=$1`, [appId])).rows[0];
  assert.equal(appRow.status, "disetujui");
  assert.equal(appRow.admin_password_hash, null, "hash dihapus setelah dipindah");
  assert.equal(appRow.organization_id, orgBaru);
  assert.equal(appRow.reviewed_by, userAdmin);
  const audit = (await db.query(`SELECT action, count(*)::int AS n FROM v9.audit_events WHERE action IN ('organization.provisioned','organization_application.approved') GROUP BY action`)).rows;
  assert.equal(audit.find((r) => r.action === "organization.provisioned")?.n, 1);
  assert.equal(audit.find((r) => r.action === "organization_application.approved")?.n, 1);
}
{
  const res = await aksi.setujuiPengajuanOrganisasi({ applicationId: appId, catatan: "" });
  assert.equal(res.ok, false);
  assert.match(res.message, /tidak ditemukan atau sudah diputuskan/, "setujui dua kali ditolak");
}
// Penolakan: alasan wajib; hash terhapus; slug/email bebas lagi untuk pengajuan ulang.
let appId2;
{
  const res = await aksi.ajukanOrganisasiBaru({}, buatForm({
    legal_name: "KWT Harapan", short_name: "Harapan", slug: "kwt-harapan", admin_nama: "Dewi Lestari",
    admin_email: "dewi@harapan.test", kata_sandi: "kata-sandi-panjang-2", kata_sandi_ulang: "kata-sandi-panjang-2", setuju: "on",
  }));
  assert.equal(res.ok, true);
  appId2 = (await db.query(`SELECT id::text AS id FROM v9.organization_applications WHERE admin_email='dewi@harapan.test'`)).rows[0].id;
  const tanpaAlasan = await aksi.tolakPengajuanOrganisasi({ applicationId: appId2, alasan: "x" });
  assert.equal(tanpaAlasan.ok, false);
  assert.match(tanpaAlasan.message, /wajib 3–500/, "alasan penolakan wajib 3–500");
  const res2 = await aksi.tolakPengajuanOrganisasi({ applicationId: appId2, alasan: "Data legal tidak lengkap dan tidak dapat diverifikasi." });
  assert.equal(res2.ok, true, `tolak sukses: ${res2.message}`);
  const baris = (await db.query(`SELECT status, admin_password_hash FROM v9.organization_applications WHERE id=$1`, [appId2])).rows[0];
  assert.equal(baris.status, "ditolak");
  assert.equal(baris.admin_password_hash, null, "hash ikut terhapus saat ditolak");
  const audit = (await db.query(`SELECT count(*)::int AS n FROM v9.audit_events WHERE action='organization_application.rejected'`)).rows[0].n;
  assert.equal(audit, 1);
  // Pengajuan ulang dengan email+slug yang sama kini diterima lagi.
  const ulang = await aksi.ajukanOrganisasiBaru({}, buatForm({
    legal_name: "KWT Harapan", short_name: "Harapan", slug: "kwt-harapan", admin_nama: "Dewi Lestari",
    admin_email: "dewi@harapan.test", kata_sandi: "kata-sandi-panjang-2", kata_sandi_ulang: "kata-sandi-panjang-2", setuju: "on",
  }));
  assert.equal(ulang.ok, true, "setelah ditolak, email+slug boleh diajukan ulang");
}
console.log("PASS 4 — keputusan (guard super admin, provision lengkap + langganan Dasar, tolak beralasan)");

/* ── 5. Kawat sumber ── */
console.log("=== 5. Kawat sumber ===");
const halamanPublik = read("../src/app/(public)/organisasi-baru/page.tsx");
assert.match(halamanPublik, /FormulirOnboardingOrganisasi/);
assert.match(halamanPublik, /tidak otomatis|bukan otomatis/, "janji jujur: keputusan manusia");
assert.match(halamanPublik, /paket Dasar/);
const formulir = read("../src/components/onboarding-organisasi-form.tsx");
assert.match(formulir, /name="website"/, "honeypot ada");
assert.match(formulir, /name="kata_sandi"/);
assert.match(formulir, /name="setuju"/);
assert.match(formulir, /ter-hash/, "janji jujur penyimpanan kata sandi");
const nav = read("../src/app/studio/layout.tsx");
assert.match(nav, /"Pengajuan Organisasi"/);
assert.match(nav, /\/studio\/pengajuan-organisasi/);
const halamanStudio = read("../src/app/studio/pengajuan-organisasi/page.tsx");
assert.match(halamanStudio, /super_admin/);
assert.match(halamanStudio, /platform_admin/);
assert.match(halamanStudio, /PengajuanOrganisasiConsole/);
const konsol = read("../src/components/studio/pengajuan-organisasi-console.tsx");
assert.match(konsol, /setujuiPengajuanOrganisasi/);
assert.match(konsol, /tolakPengajuanOrganisasi/);
assert.match(konsol, /organization\.provisioned/);
assert.match(read("../src/app/(public)/pendaftaran/page.tsx"), /\/organisasi-baru/);
const migrasi = read("../db/migrations/0121_organization_applications.sql");
assert.match(migrasi, /ADD PRIMARY KEY \(organization_id, field_key\)/);
assert.match(migrasi, /sha256:organization-applications-20261130/);
console.log("PASS 5 — kawat sumber (halaman publik, konsol Studio, nav, tautan, migrasi)");

console.log("ALL 5 PARTS PASS");
await db.close();
