/**
 * test-portal-grants.mjs — Portal Eksternal: registry grant dataset + bukti
 * batas akses penerima.
 *
 * Menjalankan server actions NYATA (buat/cabut grant) dan pemuat dataset
 * terhadap PostgreSQL (PGlite) dengan migrasi nyata 0001+0009+0015+0089,
 * lalu membuktikan batas akses: penerima hanya melihat dataset yang di-grant
 * untuk khalayaknya, masih berlaku, dan milik organisasinya; statistik tidak
 * pernah membawa data pribadi; katalog hanya produk terpublikasi.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64');
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "\"");

const db = new PGlite();
const scope = { db, identity: null };
globalThis.__portalGrantFixture = scope;

/* ── rantai pengganti modul untuk aksi + pemuat dataset nyata ────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__portalGrantFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__portalGrantFixture.identity;}`);
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const navUrl = moduleUrl(`export function redirect(path){const e=new Error("NEXT_REDIRECT");e.digest="NEXT_REDIRECT:"+path;throw e;}`);
const formatUrl = moduleUrl('export function formatIDR(n){return "Rp " + Number(n).toLocaleString("id-ID");}');
const actionsUrl = moduleUrl(read('../src/app/actions/portal-grants.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('next/navigation'), JSON.stringify(navUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl)));
const datasetsUrl = moduleUrl(read('../src/lib/portal-datasets.ts')
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/format'), JSON.stringify(formatUrl)));
const { buatGrantPortal, cabutGrantPortal } = await import(actionsUrl);
const { daftarGrantPortal, daftarGrantAktifPortal, muatDatasetPortal, aktivitasBerbagiPortalUntukPenerima } = await import(datasetsUrl);

/* ── skema nyata ────────────────────────────────────────────────────── */
await db.exec('CREATE ROLE v9_app');
for (const name of [
  '0001_v9_identity_and_membership.sql',
  '0009_field_applications_operational_core.sql',
  '0015_business_catalog_inventory.sql',
  '0089_portal_dataset_grants.sql',
]) {
  await db.exec(read('../db/migrations/' + name));
}

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orgDua = (await db.query("INSERT INTO v9.organizations(slug, legal_name, short_name) VALUES('mitra-lain','Koperasi Lain','Koperasi Lain') RETURNING id")).rows[0].id;
const pengelola = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('admin-organisasi@example.test','x','active') RETURNING id")).rows[0].id;

/* fikstur PII anggota + program + kegiatan + produk (termasuk yang privat) */
const orang = (await db.query("INSERT INTO v9.people(full_name, email, phone) VALUES('Siti Aminah','siti.pribadi@example.test','081200000001') RETURNING id")).rows[0].id;
const orangKedua = (await db.query("INSERT INTO v9.people(full_name, email, phone) VALUES('Budi Santoso','budi.pribadi@example.test','081200000002') RETURNING id")).rows[0].id;
await db.query("INSERT INTO v9.memberships(organization_id, person_id, member_number, status) VALUES($1,$2,'AGT-001','active')", [org, orang]);
await db.query("INSERT INTO v9.memberships(organization_id, person_id, member_number, status) VALUES($1,$2,'AGT-002','pending')", [org, orangKedua]);
const program = (await db.query("INSERT INTO v9.field_programs(organization_id, field_key, title, objective, period_start, period_end, status, budget_request, created_by) VALUES($1,'usaha','Penguatan koperasi anggota','Koperasi sehat','2026-01-01','2026-12-31','active',0,$2) RETURNING id", [org, pengelola])).rows[0].id;
await db.query("INSERT INTO v9.field_activities(organization_id, field_key, program_id, title, activity_date, status, completed_at) VALUES($1,'usaha',$2,'Panen raya anggota','2026-06-01','completed', now())", [org, program]);
await db.query("INSERT INTO v9.field_activities(organization_id, field_key, program_id, title, activity_date, status) VALUES($1,'usaha',$2,'Rapat anggota','2026-07-01','scheduled')", [org, program]);
await db.query("INSERT INTO v9.business_products(organization_id, sku, slug, product_name, unit_label, selling_price, status, publication_status, published_by, published_at) VALUES($1,'SKU-1','madu-hutan','Madu Hutan','botol',45000,'active','published',$2, now())", [org, pengelola]);
await db.query("INSERT INTO v9.business_products(organization_id, sku, slug, product_name, unit_label, selling_price, status, publication_status) VALUES($1,'SKU-2','biji-kopi','Biji Kopi Rahasia','kg',99000,'active','private')", [org]);

const tautForm = (obj) => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };
async function redirectPath(fn) {
  try {
    await fn();
  } catch (e) {
    assert.ok(String(e?.digest).startsWith('NEXT_REDIRECT:'), 'harus redirect, dapat: ' + String(e));
    return e.digest.slice('NEXT_REDIRECT:'.length);
  }
  assert.fail('harus redirect tetapi tidak');
}

/* ── 1. kewenangan: member biasa ditolak ───────────────────────────── */
scope.identity = { organizationId: org, userId: pengelola, name: 'Rina Anggota', roleKey: 'member', permissions: ['portal:read'] };
let path = await redirectPath(() => buatGrantPortal(tautForm({ dataset: 'program', audience: 'ngo_viewer', purpose: 'Pemantauan program', valid_from: '2026-12-13' })));
assert.ok(path.endsWith('?result=forbidden'), 'member biasa harus forbidden: ' + path);
console.log('ok · tanpa kewenangan → forbidden');

/* ── 2. Administrator Organisasi memberi grant + audit ─────────────── */
scope.identity = { organizationId: org, userId: pengelola, name: 'Rina Admin', roleKey: 'organization_admin', permissions: ['organization:read'] };
path = await redirectPath(() => buatGrantPortal(tautForm({ dataset: 'program', audience: 'ngo_viewer', purpose: 'Pemantauan capaian program pendampingan', valid_from: '2026-12-01', valid_until: '2027-12-31' })));
assert.ok(path.endsWith('?result=created'), 'grant tercatat: ' + path);
const audit = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='portal_grant.created' AND organization_id=$1", [org])).rows[0];
assert.equal(audit.total, 1, 'audit portal_grant.created tercatat');
console.log('ok · buat grant + audit');

/* ── 3. batas khalayak: hanya penerima yang cocok melihat grant ────── */
const untukNgo = await daftarGrantAktifPortal(org, 'ngo_viewer');
assert.equal(untukNgo.length, 1, 'NGO viewer melihat grant-nya');
assert.equal(untukNgo[0].purpose, 'Pemantauan capaian program pendampingan');
const untukPemerintah = await daftarGrantAktifPortal(org, 'government_viewer');
assert.equal(untukPemerintah.length, 0, 'government_viewer TIDAK melihat grant NGO');
const aktivitasNgoAwal = await aktivitasBerbagiPortalUntukPenerima(org, 'ngo_viewer');
assert.equal(aktivitasNgoAwal.length, 1, 'penerima NGO melihat kejadian grant-nya');
assert.equal(aktivitasNgoAwal[0].audience, 'ngo_viewer');
assert.ok(!('purpose' in aktivitasNgoAwal[0]), 'aktivitas tidak membuka purpose/internal metadata');
assert.equal((await aktivitasBerbagiPortalUntukPenerima(org, 'government_viewer')).length, 0, 'penerima lain tidak melihat kejadian NGO');
assert.equal((await aktivitasBerbagiPortalUntukPenerima(org, 'audience-tidak-dikenal')).length, 0, 'audience tak dikenal ditolak dengan aman');
console.log('ok · batas khalayak penerima + aktivitas terisolasi per audiens');

/* ── 4. batas masa berlaku: kedaluwarsa & belum mulai tidak disajikan */
path = await redirectPath(() => buatGrantPortal(tautForm({ dataset: 'statistik', audience: 'government_viewer', purpose: 'Rekap kelembagaan tahunan', valid_from: '2026-01-01', valid_until: '2026-06-30' })));
assert.ok(path.endsWith('?result=created'), 'grant kedaluwarsa dibuat: ' + path);
path = await redirectPath(() => buatGrantPortal(tautForm({ dataset: 'katalog', audience: 'partner_viewer', purpose: 'Penawaran kemitraan', valid_from: '2027-01-01' })));
assert.ok(path.endsWith('?result=created'), 'grant mendatang dibuat: ' + path);
assert.equal((await daftarGrantAktifPortal(org, 'government_viewer')).length, 0, 'grant kedaluwarsa tidak disajikan');
assert.equal((await daftarGrantAktifPortal(org, 'partner_viewer')).length, 0, 'grant yang belum mulai tidak disajikan');
assert.equal((await daftarGrantPortal(org)).length, 3, 'registry tetap mencatat ketiga grant');
console.log('ok · batas masa berlaku');

/* ── 5. batas dataset: katalog hanya produk terpublikasi ───────────── */
const katalog = await muatDatasetPortal('katalog', org);
assert.equal(katalog.baris.length, 1, 'hanya produk terpublikasi yang tampil');
assert.equal(katalog.baris[0][0], 'Madu Hutan');
assert.ok(!JSON.stringify(katalog).includes('Biji Kopi Rahasia'), 'produk privat tidak bocor');
console.log('ok · batas dataset katalog');

/* ── 6. batas privasi: statistik agregat tanpa PII, program tanpa data anggota */
const statistik = await muatDatasetPortal('statistik', org);
const muatanStatistik = JSON.stringify(statistik);
assert.ok(!muatanStatistik.includes('AGT-001') && !muatanStatistik.includes('Siti Aminah') && !muatanStatistik.includes('siti.pribadi'), 'statistik tanpa data pribadi');
assert.ok(muatanStatistik.includes('Anggota — Aktif') && muatanStatistik.includes('"1"'), 'rekap agregat tetap akurat');
const programPanel = await muatDatasetPortal('program', org);
assert.equal(programPanel.baris.length, 1, 'program aktif tampil');
assert.equal(programPanel.baris[0][4], '1', 'kegiatan selesai dihitung');
assert.ok(!JSON.stringify(programPanel).includes('AGT-001'), 'panel program tanpa data anggota');
console.log('ok · batas privasi (agregat saja, tanpa PII)');

/* ── 7. batas organisasi: organisasi lain tidak melihat apa pun ───── */
assert.equal((await daftarGrantAktifPortal(orgDua, 'ngo_viewer')).length, 0, 'organisasi lain tanpa grant');
const programOrgDua = await muatDatasetPortal('program', orgDua);
assert.equal(programOrgDua.baris.length, 0, 'program organisasi lain tidak tertarik');
console.log('ok · batas organisasi');

/* ── 8. pencabutan oleh Ketua: langsung hilang dari penerima ───────── */
scope.identity = { organizationId: org, userId: pengelola, name: 'Ketua', roleKey: 'chair', permissions: ['organization:read', 'organization:team:approve'] };
const grantNgo = (await daftarGrantPortal(org)).find((g) => g.audience === 'ngo_viewer');
path = await redirectPath(() => cabutGrantPortal(tautForm({ grant_id: grantNgo.id })));
assert.ok(path.endsWith('?result=revoked'), 'grant dicabut: ' + path);
assert.equal((await daftarGrantAktifPortal(org, 'ngo_viewer')).length, 0, 'penerima langsung kehilangan akses');
const auditCabut = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='portal_grant.revoked' AND organization_id=$1", [org])).rows[0];
assert.equal(auditCabut.total, 1, 'audit portal_grant.revoked tercatat');
const aktivitasNgoSetelahCabut = await aktivitasBerbagiPortalUntukPenerima(org, 'ngo_viewer');
assert.equal(aktivitasNgoSetelahCabut.length, 2, 'riwayat pemberian dan pencabutan tetap tercatat untuk audiens yang sama');
assert.deepEqual(aktivitasNgoSetelahCabut.map((item) => item.action).sort(), ['portal_grant.created', 'portal_grant.revoked']);
assert.ok(aktivitasNgoSetelahCabut.every((item) => item.audience === 'ngo_viewer'), 'tidak ada kejadian audiens lain yang bocor');
console.log('ok · pencabutan + audit + aktivitas audiens + akses hilang seketika');

/* ── 9. validasi: tujuan kosong & masa berlaku terbalik ditolak ───── */
scope.identity = { organizationId: org, userId: pengelola, name: 'Rina Admin', roleKey: 'organization_admin', permissions: ['organization:read'] };
for (const [ket, data] of [
  ['tujuan terlalu pendek', { dataset: 'program', audience: 'ngo_viewer', purpose: 'x', valid_from: '2026-12-13' }],
  ['masa berlaku terbalik', { dataset: 'program', audience: 'ngo_viewer', purpose: 'Coba kembali', valid_from: '2027-01-01', valid_until: '2026-01-01' }],
  ['dataset tidak dikenal', { dataset: 'kas', audience: 'ngo_viewer', purpose: 'Coba kembali', valid_from: '2026-12-13' }],
]) {
  path = await redirectPath(() => buatGrantPortal(tautForm(data)));
  assert.ok(path.endsWith('?result=invalid'), ket + ' harus invalid: ' + path);
}
console.log('ok · validasi grant server-side');

console.log('test-portal-grants: PASS (9 blok)');
