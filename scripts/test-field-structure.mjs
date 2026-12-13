/**
 * test-field-structure.mjs — editor struktur & masa jabatan bidang.
 *
 * Membuktikan: (1) placeholder statis "Belum tercatat" hilang dari
 * src/config/fields.ts dan diganti data organisasi; (2) migrasi 0087
 * menambahkan kolom struktur yang sah; (3) server actions NYATA
 * saveFieldStructure bekerja di PostgreSQL (PGlite) — simpan, audit,
 * penolakan versi basi, validasi isian, gerbang peran, CHECK masa jabatan,
 * dan pengosongan kembali menjadi "belum dicatat".
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64');
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "\"");

/* ── 1. Konfigurasi statis bebas placeholder (asesi penerimaan) ───────── */
const fieldsTs = read('../src/config/fields.ts');
assert.ok(!fieldsTs.includes('Belum tercatat'), 'fields.ts tidak lagi memuat placeholder "Belum tercatat"');
assert.ok(!/decision:|coordinatorNote|period: \{|coordinator:/.test(fieldsTs), 'properti decision/period/coordinator dihapus dari FieldDef');

/* ── 2. Migrasi 0087 sah ─────────────────────────────────────────────── */
const migrasi = read('../db/migrations/0087_field_structure_terms.sql');
for (const kolom of ['decision_number', 'decision_date', 'decision_note', 'coordinator_name', 'coordinator_note', 'period_start', 'period_end']) {
  assert.ok(migrasi.includes(kolom), `kolom ${kolom} wajib ada pada 0087`);
}
assert.match(migrasi, /ADD CONSTRAINT field_applications_period_order_check/, 'urutan masa jabatan dijaga CHECK');
assert.match(migrasi, /GRANT SELECT, UPDATE ON v9\.field_applications TO v9_app/, 'GRANT v9_app wajib');
assert.match(migrasi, /v9\.schema_migrations/, 'ledger migrasi wajib');

/* ── 3. Aksi & antarmuka terhubung ───────────────────────────────────── */
const settings = read('../src/app/actions/field-settings.ts');
assert.match(settings, /export async function saveFieldStructure/, 'aksi saveFieldStructure wajib ada');
assert.match(settings, /'field\.structure\.updated'/, 'audit field.structure.updated wajib');
assert.ok(settings.includes('"super_admin", "organization_admin", "chair"'), 'gerbang Ketua/Admin organisasi');
const section = read('../src/components/field-section.tsx');
assert.match(section, /FieldStructureForm/, 'formulir struktur terpasang pada seksi bidang');
assert.match(section, /Editor struktur & masa jabatan/, 'judul editor tampil');
assert.match(section, /Struktur & masa jabatan/, 'kartu data struktur tampil di Profil & Mandat');
const dashboard = read('../src/components/field-dashboard.tsx');
assert.match(dashboard, /decision_number/, 'dasbor membaca keputusan dari data organisasi');
assert.match(dashboard, /Belum tercatat/, 'nilai yang belum dicatat tetap tampil apa adanya');
assert.ok(!/field\.decision|field\.coordinator/.test(dashboard), 'dasbor tidak lagi membaca konfigurasi statis');

/* ── 4. Rantai modul untuk server actions nyata ──────────────────────── */
const db = new PGlite();
const scope = { db, identity: null };
globalThis.__fieldStructureFixture = scope;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__fieldStructureFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const identityUrl = moduleUrl(read('../src/lib/identity.ts'));
const sessionUrl = moduleUrl(`export { can } from ${JSON.stringify(identityUrl)};export async function requireIdentity(){return globalThis.__fieldStructureFixture.identity;}`);
const fieldsUrl = moduleUrl(read('../src/config/fields.ts'));
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const actionsUrl = moduleUrl(read('../src/app/actions/field-settings.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/config/fields'), JSON.stringify(fieldsUrl)));
const { saveFieldStructure, saveFieldSettings } = await import(actionsUrl);

/* ── 5. Skema nyata (subset minimal) ─────────────────────────────────── */
await db.exec('CREATE ROLE v9_app');
for (const name of ['0001_v9_identity_and_membership.sql', '0087_field_structure_terms.sql']) {
  await db.exec(read('../db/migrations/' + name));
}

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const petugas = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('ketua-struktur@example.test','x','active') RETURNING id")).rows[0].id;

const baris = async () => (await db.query(
  "SELECT updated_at::text AS version, decision_number, decision_date::text AS decision_date, coordinator_name, period_start::text AS period_start, period_end::text AS period_end FROM v9.field_applications WHERE field_key='usaha' AND organization_id=$1",
  [org],
)).rows[0];
const form = (data) => {
  const fd = new FormData();
  fd.set('field_key', 'usaha');
  for (const [k, v] of Object.entries(data)) fd.set(k, v);
  return fd;
};

/* ── 6. Gerbang peran ───────────────────────────────────────────────── */
scope.identity = { organizationId: org, userId: petugas, roleKey: 'member' };
let hasil = await saveFieldStructure({ message: '' }, form({ version: (await baris()).version }));
assert.match(hasil.message, /Hanya pengurus/, 'non-pengurus ditolak');

/* ── 7. Simpan nyata + audit ────────────────────────────────────────── */
scope.identity = { organizationId: org, userId: petugas, roleKey: 'chair' };
const versi1 = (await baris()).version;
hasil = await saveFieldStructure({ message: '' }, form({
  version: versi1,
  decision_number: '001/SK/KSB/XII/2026', decision_date: '2026-12-01', decision_note: 'Ditetapkan dalam rapat pengurus.',
  coordinator_name: 'Siti Aminah', coordinator_note: 'Masa bakti 2026-2029.',
  period_start: '2026-12-01', period_end: '2029-11-30',
}));
assert.match(hasil.message, /tersimpan/, 'penyimpanan struktur berhasil');
let tersimpan = await baris();
assert.equal(tersimpan.decision_number, '001/SK/KSB/XII/2026', 'nomor keputusan terbaca kembali');
assert.equal(tersimpan.coordinator_name, 'Siti Aminah', 'koordinator terbaca kembali');
assert.equal(tersimpan.period_start, '2026-12-01', 'masa jabatan mulai terbaca kembali');
assert.equal(tersimpan.period_end, '2029-11-30', 'masa jabatan berakhir terbaca kembali');
const audit = (await db.query("SELECT after_state FROM v9.audit_events WHERE action='field.structure.updated'")).rows;
assert.equal(audit.length, 1, 'audit struktur tercatat');
assert.equal(audit[0].after_state.coordinator_name, 'Siti Aminah', 'audit memuat nilai sesudah');

/* ── 8. Versi basi & validasi isian ─────────────────────────────────── */
hasil = await saveFieldStructure({ message: '' }, form({ version: versi1, coordinator_name: 'Budi' }));
assert.match(hasil.message, /Data berubah/, 'versi basi ditolak (anti penimpaan)');
const versi2 = (await baris()).version;
hasil = await saveFieldStructure({ message: '' }, form({ version: versi2, decision_date: '31-12-2026' }));
assert.match(hasil.message, /tidak valid/, 'tanggal tidak sah ditolak');
hasil = await saveFieldStructure({ message: '' }, form({ version: versi2, period_start: '2029-01-01', period_end: '2026-01-01' }));
assert.match(hasil.message, /Masa jabatan tidak valid/, 'urutan masa jabatan dijaga di aksi');

/* ── 9. CHECK basis data ────────────────────────────────────────────── */
await assert.rejects(
  db.query("UPDATE v9.field_applications SET period_start='2029-01-01', period_end='2026-01-01' WHERE field_key='usaha'"),
  /field_applications_period_order_check/,
  'CHECK masa jabatan berlaku di basis data',
);

/* ── 10. Pengosongan kembali menjadi belum dicatat ──────────────────── */
hasil = await saveFieldStructure({ message: '' }, form({
  version: versi2, decision_number: '', decision_date: '', decision_note: '',
  coordinator_name: '', coordinator_note: '', period_start: '', period_end: '',
}));
assert.match(hasil.message, /tersimpan/, 'pengosongan isian diizinkan');
tersimpan = await baris();
assert.equal(tersimpan.decision_number, null, 'nomor kembali belum dicatat');
assert.equal(tersimpan.coordinator_name, null, 'koordinator kembali belum dicatat');
assert.equal(tersimpan.period_start, null, 'masa jabatan kembali belum dicatat');

/* ── 11. Regresi aksi pengaturan tetap utuh ──────────────────────────── */
assert.equal(typeof saveFieldSettings, 'function', 'saveFieldSettings tetap tersedia');

console.log('test-field-structure: OK — struktur & masa jabatan tercatat nyata, placeholder konfigurasi berakhir');
