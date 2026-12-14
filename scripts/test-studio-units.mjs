/**
 * test-studio-units.mjs — Editor tata kelola: struktur unit organisasi.
 *
 * Menjalankan server action NYATA (changeStudioUnit) terhadap PostgreSQL
 * (PGlite) dengan migrasi nyata 0001, membuktikan: unit dapat ditambah,
 * diubah, dan dinonaktifkan (bukan dihapus) dengan alasan + audit, kunci unit
 * tetap dan unik, induk tidak boleh diri sendiri, isolasi organisasi, dan
 * kewenangan admin/super user.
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
globalThis.__studioUnitFixture = scope;

/* ── rantai pengganti modul untuk aksi nyata ────────────────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__studioUnitFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__studioUnitFixture.identity;}`);
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const controlsUrl = moduleUrl(read('../src/lib/studio-controls.ts'));
const actionsUrl = moduleUrl(read('../src/app/actions/studio-units.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/lib/studio-controls'), JSON.stringify(controlsUrl)));
const { changeStudioUnit } = await import(actionsUrl);

/* ── skema nyata ────────────────────────────────────────────────────── */
await db.exec('CREATE ROLE v9_app');
await db.exec(read('../db/migrations/0001_v9_identity_and_membership.sql'));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orgDua = (await db.query("INSERT INTO v9.organizations(slug, legal_name, short_name) VALUES('mitra-lain','Koperasi Lain','Koperasi Lain') RETURNING id")).rows[0].id;
const admin = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('admin-organisasi@example.test','x','active') RETURNING id")).rows[0].id;

const tautForm = (obj) => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) if (v !== null && v !== undefined) f.set(k, v); return f; };
const ubah = (identity, data) => {
  scope.identity = identity;
  return changeStudioUnit({ ok: false, message: '' }, tautForm(data));
};
const IDENTITAS_ADMIN = { organizationId: org, userId: admin, name: 'Rina Admin', roleKey: 'organization_admin', permissions: ['organization:read'] };
const ALASAN = 'Penyesuaian susunan unit sesuai keputusan rapat pengurus';

/* ── 1. kewenangan: member biasa ditolak ───────────────────────────── */
let hasil = await ubah({ organizationId: org, userId: admin, name: 'Rina Anggota', roleKey: 'member', permissions: ['portal:read'] },
  { mode: 'create', unit_key: 'sekretariat-umum', name: 'Sekretariat Umum', unit_type: 'secretariat', sort_order: '1', reason: ALASAN });
assert.equal(hasil.ok, false, 'member biasa ditolak');
assert.ok(hasil.message.includes('administrator'), 'pesan kewenangan jelas');
console.log('ok · tanpa kewenangan ditolak');

/* ── 2. tambah unit + audit created ────────────────────────────────── */
hasil = await ubah(IDENTITAS_ADMIN, { mode: 'create', unit_key: 'sekretariat-umum', name: 'Sekretariat Umum', unit_type: 'secretariat', mandate: 'Menangani administrasi umum', sort_order: '1', reason: ALASAN });
assert.equal(hasil.ok, true, 'unit dibuat: ' + hasil.message);
const unit = (await db.query("SELECT id::text, name, unit_type, is_active, mandate FROM v9.organization_units WHERE organization_id=$1 AND unit_key='sekretariat-umum'", [org])).rows[0];
assert.equal(unit.name, 'Sekretariat Umum', 'nama tersimpan');
assert.equal(unit.unit_type, 'secretariat', 'jenis tersimpan');
assert.equal(unit.is_active, true, 'unit baru aktif');
const audit = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='studio.unit.created' AND organization_id=$1", [org])).rows[0];
assert.equal(audit.total, 1, 'audit studio.unit.created tercatat');
console.log('ok · tambah unit + audit');

/* ── 3. kunci ganda + validasi bentuk ditolak ──────────────────────── */
hasil = await ubah(IDENTITAS_ADMIN, { mode: 'create', unit_key: 'sekretariat-umum', name: 'Kembar', unit_type: 'secretariat', sort_order: '2', reason: ALASAN });
assert.equal(hasil.ok, false, 'kunci unit ganda ditolak');
for (const [ket, data] of [
  ['kunci kapital', { mode: 'create', unit_key: 'Unit Baru', name: 'Unit Baru', unit_type: 'support', sort_order: '3', reason: ALASAN }],
  ['jenis tak dikenal', { mode: 'create', unit_key: 'unit-asing', name: 'Unit Asing', unit_type: 'asing', sort_order: '3', reason: ALASAN }],
  ['alasan pendek', { mode: 'create', unit_key: 'unit-ringkas', name: 'Unit Ringkas', unit_type: 'support', sort_order: '3', reason: 'pendek' }],
]) {
  hasil = await ubah(IDENTITAS_ADMIN, data);
  assert.equal(hasil.ok, false, ket + ' harus ditolak');
}
console.log('ok · kunci ganda + validasi bentuk');

/* ── 4. ubah unit: nama, urutan, induk + audit updated ─────────────── */
const induk = (await db.query("INSERT INTO v9.organization_units(organization_id, unit_key, name, unit_type) VALUES($1,'bph','Badan Pengurus Harian','executive') RETURNING id::text", [org])).rows[0].id;
hasil = await ubah(IDENTITAS_ADMIN, {
  mode: 'update', unit_id: unit.id, name: 'Sekretariat Umum & Humas', unit_type: 'secretariat',
  mandate: 'Administrasi umum dan hubungan masyarakat', parent_id: induk, sort_order: '5', state: 'active', reason: ALASAN,
});
assert.equal(hasil.ok, true, 'unit diperbarui: ' + hasil.message);
const unitBaru = (await db.query("SELECT name, parent_id::text, sort_order, mandate FROM v9.organization_units WHERE id=$1", [unit.id])).rows[0];
assert.equal(unitBaru.name, 'Sekretariat Umum & Humas', 'nama berubah');
assert.equal(unitBaru.parent_id, induk, 'induk tersimpan');
assert.equal(unitBaru.sort_order, 5, 'urutan berubah');
const auditUpdate = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='studio.unit.updated' AND organization_id=$1", [org])).rows[0];
assert.equal(auditUpdate.total, 1, 'audit studio.unit.updated tercatat');
console.log('ok · ubah unit + audit');

/* ── 5. nonaktifkan unit + audit status_changed ────────────────────── */
hasil = await ubah(IDENTITAS_ADMIN, {
  mode: 'update', unit_id: unit.id, name: 'Sekretariat Umum & Humas', unit_type: 'secretariat',
  mandate: 'Administrasi umum dan hubungan masyarakat', parent_id: induk, sort_order: '5', state: 'inactive', reason: ALASAN,
});
assert.equal(hasil.ok, true, 'unit dinonaktifkan: ' + hasil.message);
assert.equal((await db.query("SELECT is_active FROM v9.organization_units WHERE id=$1", [unit.id])).rows[0].is_active, false, 'status nonaktif tersimpan');
const auditStatus = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='studio.unit.status_changed' AND organization_id=$1", [org])).rows[0];
assert.equal(auditStatus.total, 1, 'audit studio.unit.status_changed tercatat');
console.log('ok · nonaktifkan unit + audit status');

/* ── 6. induk diri sendiri + perubahan nihil ditolak ───────────────── */
hasil = await ubah(IDENTITAS_ADMIN, {
  mode: 'update', unit_id: unit.id, name: 'Sekretariat Umum & Humas', unit_type: 'secretariat',
  mandate: 'Administrasi umum dan hubungan masyarakat', parent_id: unit.id, sort_order: '5', state: 'inactive', reason: ALASAN,
});
assert.equal(hasil.ok, false, 'induk diri sendiri ditolak');
hasil = await ubah(IDENTITAS_ADMIN, {
  mode: 'update', unit_id: unit.id, name: 'Sekretariat Umum & Humas', unit_type: 'secretariat',
  mandate: 'Administrasi umum dan hubungan masyarakat', parent_id: induk, sort_order: '5', state: 'inactive', reason: ALASAN,
});
assert.equal(hasil.ok, false, 'perubahan nihil ditolak');
console.log('ok · induk diri sendiri + perubahan nihil');

/* ── 7. isolasi organisasi: unit organisasi lain tak tersentuh ─────── */
const unitOrgDua = (await db.query("INSERT INTO v9.organization_units(organization_id, unit_key, name, unit_type) VALUES($1,'pengurus-lain','Pengurus Lain','executive') RETURNING id::text", [orgDua])).rows[0].id;
hasil = await ubah(IDENTITAS_ADMIN, {
  mode: 'update', unit_id: unitOrgDua, name: 'Disusupi', unit_type: 'support',
  sort_order: '9', state: 'inactive', reason: ALASAN,
});
assert.equal(hasil.ok, false, 'unit organisasi lain tidak tersentuh');
assert.equal((await db.query("SELECT name FROM v9.organization_units WHERE id=$1", [unitOrgDua])).rows[0].name, 'Pengurus Lain', 'nama unit lain utuh');
console.log('ok · isolasi organisasi');

/* ── 8. super user (hak *) dapat menambah unit ─────────────────────── */
hasil = await ubah({ organizationId: org, userId: admin, name: 'Pendiri', roleKey: 'super_admin', permissions: ['*'] },
  { mode: 'create', unit_key: 'dewan-pertimbangan', name: 'Dewan Pertimbangan', unit_type: 'support', sort_order: '10', reason: ALASAN });
assert.equal(hasil.ok, true, 'super user dapat menambah unit');
console.log('ok · super user');

console.log('test-studio-units: PASS (8 blok)');
