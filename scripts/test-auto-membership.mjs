/**
 * test-auto-membership.mjs — keanggotaan otomatis dengan No ID (KWT-YYYY-NNNN)
 * saat verifikasi email (keputusan pengguna 2026-11-30), plus backfill migrasi
 * 0071 dan penyimpanan CV terstruktur.
 *
 * Modul aksi ASLI dijalankan terhadap PostgreSQL (PGlite) dengan pola mock yang
 * sama dengan test-journey-member.mjs.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { startLocalDatabase } from './lib/local-app-db.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64');
const stripServerOnly = (src) => src.replace(/import ['"]server-only['"];/g, '');
const quote = (spec) => new RegExp("['\"]" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "['\"]");

const { db } = await startLocalDatabase();
const scope = { db, identity: null, permissions: [] };
globalThis.__autoMemberFixture = scope;

const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__autoMemberFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export async function requireIdentity(permission){const s=globalThis.__autoMemberFixture;s.permissions.push(permission);return s.identity;}`);

const autoUrl = moduleUrl(stripServerOnly(read('src/lib/auto-membership.ts'))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl)));
const cvUrl = moduleUrl(stripServerOnly(read('src/app/actions/profile-cv.ts'))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/lib/cloudinary-files'), JSON.stringify(moduleUrl('export const MAX_FILE_BYTES=3*1024*1024;export function isAllowedFile(){return true;}export async function verifyFileSignature(f){return Buffer.from(await f.arrayBuffer());}export function sha256Hex(){return "x";}export async function uploadCloudinaryAsset(){return {asset_id:"a",public_id:"p",resource_type:"image",version:1,format:"png"};}export async function storeFileBlob(){}'))));

const { issueAutoMembership, issueAutoMembershipByEmail } = await import(autoUrl);
const { saveProfileCv } = await import(cvUrl);

const query = (text, params = []) => db.query(text, params);
const year = new Date().getFullYear();

/* ── Fixtures: organisasi ter-seed + orang + akun + pencatatan komunitas terverifikasi ── */
const orgId = (await db.query(`SELECT id FROM v9.organizations WHERE slug='srikandi-buana'`)).rows[0].id;

async function makeRegistrant(email, name) {
  await query(`INSERT INTO v9.people (id, full_name, email) VALUES (gen_random_uuid(), $1, $2)`, [name, email]);
  await query(`INSERT INTO v9.community_interests (organization_id, full_name, email, participation_area, consent_version, consented_at, email_verified_at) VALUES ($1,$2,$3,'komunitas','v1',now(),now())`, [orgId, name, email]);
}

let passed = 0;
const ok = (label) => { passed++; console.log('✓', label); };

/* 1. Pendaftar terverifikasi → keanggotaan aktif + No ID KWT-YYYY-NNNN. */
await makeRegistrant('ani@example.test', 'Ani Wijaya');
const first = await issueAutoMembershipByEmail({ organizationId: orgId, email: 'ani@example.test' });
assert.equal(first.created, true, 'keanggotaan baru dibuat');
assert.match(first.memberNumber ?? '', new RegExp(`^KWT-${year}-\\d{4}$`), 'format No ID KWT-YYYY-NNNN');
ok(`No ID otomatis terbit: ${first.memberNumber}`);
const row = (await query(`SELECT status, valid_from FROM v9.memberships WHERE member_number=$1`, [first.memberNumber])).rows[0];
assert.equal(row.status, 'active', 'status keanggotaan aktif');
assert.ok(row.valid_from, 'valid_from terisi');
ok('Keanggotaan aktif dengan tanggal bergabung');

/* 2. Idempoten — pemanggilan ulang tidak membuat nomor/baris ganda. */
const again = await issueAutoMembershipByEmail({ organizationId: orgId, email: 'ani@example.test' });
assert.equal(again.memberNumber, first.memberNumber, 'nomor tetap sama');
assert.equal(again.created, false, 'tidak membuat baris kedua');
const count = (await query(`SELECT count(*)::int AS n FROM v9.memberships WHERE organization_id=$1 AND person_id=(SELECT id FROM v9.people WHERE email='ani@example.test')`, [orgId])).rows[0].n;
assert.equal(count, 1, 'tetap satu baris keanggotaan untuk orang yang sama');
ok('Idempoten — nomor tidak ganda');

/* 3. Deret nomor berurutan untuk pendaftar berikutnya. */
await makeRegistrant('budi@example.test', 'Budi Santoso');
const second = await issueAutoMembershipByEmail({ organizationId: orgId, email: 'budi@example.test' });
assert.notEqual(second.memberNumber, first.memberNumber, 'nomor berbeda antar anggota');
assert.ok(Number(second.memberNumber.slice(-4)) > Number(first.memberNumber.slice(-4)), 'deret naik');
ok(`Deret nomor berurutan: ${first.memberNumber} → ${second.memberNumber}`);

/* 4. Keanggotaan pending (jalur lama) diaktifkan + diberi nomor. */
await query(`INSERT INTO v9.people (id, full_name, email) VALUES (gen_random_uuid(), 'Citra Dewi', 'citra@example.test')`);
await query(`INSERT INTO v9.memberships (organization_id, person_id, status) SELECT $1, id, 'pending' FROM v9.people WHERE email='citra@example.test'`, [orgId]);
const promoted = await issueAutoMembershipByEmail({ organizationId: orgId, email: 'citra@example.test' });
assert.equal(promoted.created, false, 'bukan baris baru');
assert.match(promoted.memberNumber ?? '', new RegExp(`^KWT-${year}-\\d{4}$`), 'nomor terbit saat promosi');
const promotedRow = (await query(`SELECT status FROM v9.memberships WHERE member_number=$1`, [promoted.memberNumber])).rows[0];
assert.equal(promotedRow.status, 'active', 'pending → aktif');
ok(`Keanggotaan pending diaktifkan: ${promoted.memberNumber}`);

/* 5. Backfill 0071: pendaftar terverifikasi lama tanpa keanggotaan diberi No ID. */
await query(`INSERT INTO v9.people (id, full_name, email) VALUES (gen_random_uuid(), 'Dewi Laras', 'dewi-lama@example.test')`);
await query(`INSERT INTO v9.community_interests (organization_id, full_name, email, participation_area, consent_version, consented_at, email_verified_at) VALUES ($1,'Dewi Laras','dewi-lama@example.test','komunitas','v1',now(),now())`, [orgId]);
const migrationSql = read('db/migrations/0071_member_profile_and_auto_membership.sql');
const backfill = migrationSql.match(/DO \$backfill\$[\s\S]*?\$backfill\$;/)?.[0];
assert.ok(backfill, 'blok backfill ditemukan di migrasi 0071');
await db.exec(backfill);
const backfilled = (await query(`SELECT member_number FROM v9.memberships m JOIN v9.people p ON p.id=m.person_id WHERE p.email='dewi-lama@example.test'`)).rows[0];
assert.match(backfilled?.member_number ?? '', new RegExp(`^KWT-${year}-\\d{4}$`), 'backfill menerbitkan No ID');
ok(`Backfill 0071 menerbitkan No ID: ${backfilled.member_number}`);

/* 6. Simpan CV terstruktur (ringkasan, pendidikan, pengalaman, keterampilan). */
const personId = (await query(`SELECT person_id FROM v9.user_accounts LIMIT 1`)).rows[0]?.person_id;
await query(`INSERT INTO v9.people (id, full_name, email) VALUES (gen_random_uuid(), 'Eka Putri', 'eka@example.test')`);
const ekaPerson = (await query(`SELECT id FROM v9.people WHERE email='eka@example.test'`)).rows[0].id;
const ekaAccount = (await query(`INSERT INTO v9.user_accounts (person_id, email, password_hash, status, email_verified_at, must_change_password) VALUES ($1,'eka@example.test','x','active',now(),false) RETURNING id`, [ekaPerson])).rows[0].id;
await query(`INSERT INTO v9.role_assignments (organization_id, user_id, role_key, scope_kind) VALUES ($1,$2,'member','self')`, [orgId, ekaAccount]);
scope.identity = { userId: ekaAccount, organizationId: orgId };
const saved = await saveProfileCv({
  summary: 'Petani muda penggemar data.',
  educations: [{ institution: 'SMAN 1 Temanggung', level: 'SMA', fieldOfStudy: 'IPS', startYear: 2014, endYear: 2017, notes: '' }],
  experiences: [{ organizationName: 'KWT Srikandi Buana', roleTitle: 'Anggota', kind: 'organisasi', description: 'Kegiatan kelompok.', startYear: 2020, endYear: null }],
  skills: ['Pengolahan data', 'Budidaya sayur'],
});
assert.equal(saved.ok, true, 'CV tersimpan');
const cvRows = (await query(`SELECT
  (SELECT count(*)::int FROM v9.person_educations WHERE person_id=$1) AS edu,
  (SELECT count(*)::int FROM v9.person_experiences WHERE person_id=$1) AS exp,
  (SELECT count(*)::int FROM v9.person_skills WHERE person_id=$1) AS skill,
  (SELECT summary FROM v9.person_profiles WHERE person_id=$1) AS summary`, [ekaPerson])).rows[0];
assert.equal(cvRows.edu, 1, 'pendidikan tersimpan');
assert.equal(cvRows.exp, 1, 'pengalaman tersimpan');
assert.equal(cvRows.skill, 2, 'keterampilan tersimpan');
assert.match(cvRows.summary, /Petani muda/, 'ringkasan tersimpan');
ok('CV terstruktur tersimpan (pendidikan/pengalaman/keterampilan/ringkasan)');

/* 7. Validasi tahun menolak nilai liar. */
const rejected = await saveProfileCv({
  summary: '',
  educations: [{ institution: 'X', level: '', fieldOfStudy: '', startYear: NaN, endYear: null, notes: '' }],
  experiences: [],
  skills: [],
});
assert.equal(rejected.ok, false, 'tahun tidak valid ditolak');
ok('Validasi CV menolak tahun tidak valid');

console.log(`\n${passed} pemeriksaan lulus — keanggotaan otomatis + No ID + CV terstruktur.`);
process.exit(0);
