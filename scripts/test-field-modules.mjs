/**
 * test-field-modules.mjs — Pengatur Fitur Bidang: sakelar submodul per bidang.
 *
 * Menjalankan server action NYATA (changeStudioModuleToggle) terhadap
 * PostgreSQL (PGlite) dengan migrasi nyata 0001+0009+0090, membuktikan:
 * perubahan tersimpan (bukan tampilan semu), diaudit, kunci modul divalidasi,
 * perubahan yang sama tidak menggandakan audit, isolasi organisasi, dan
 * pembacaan daftar modul nonaktif akurat.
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
globalThis.__fieldModuleFixture = scope;

/* ── rantai pengganti modul untuk aksi + pembaca toggle nyata ───────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__fieldModuleFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__fieldModuleFixture.identity;}`);
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const controlsUrl = moduleUrl(read('../src/lib/studio-controls.ts'));
const fieldsUrl = moduleUrl(read('../src/config/fields.ts'));
const navUrl = moduleUrl(read('../src/config/field-nav.ts'));
const actionsUrl = moduleUrl(read('../src/app/actions/studio-modules.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/lib/studio-controls'), JSON.stringify(controlsUrl))
  .replace(quote('@/config/fields'), JSON.stringify(fieldsUrl))
  .replace(quote('@/config/field-nav'), JSON.stringify(navUrl)));
const libUrl = moduleUrl(read('../src/lib/field-modules.ts')
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl)));
const { changeStudioModuleToggle } = await import(actionsUrl);
const { disabledSectionsSet, isSectionDisabled, daftarToggleModul } = await import(libUrl);

/* ── skema nyata ────────────────────────────────────────────────────── */
await db.exec('CREATE ROLE v9_app');
for (const name of [
  '0001_v9_identity_and_membership.sql',
  '0009_field_applications_operational_core.sql',
  '0090_field_module_toggles.sql',
]) {
  await db.exec(read('../db/migrations/' + name));
}

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orgDua = (await db.query("INSERT INTO v9.organizations(slug, legal_name, short_name) VALUES('mitra-lain','Koperasi Lain','Koperasi Lain') RETURNING id")).rows[0].id;
const admin = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('admin-platform@example.test','x','active') RETURNING id")).rows[0].id;

const tautForm = (obj) => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };
const ubah = (identity, data) => {
  scope.identity = identity;
  return changeStudioModuleToggle({ ok: false, message: '' }, tautForm(data));
};
const IDENTITAS_PLATFORM = { organizationId: org, userId: admin, name: 'Admin Platform', roleKey: 'platform_admin', permissions: ['cms:publish'] };
const ALASAN = 'Penyesuaian modul untuk periode pelaporan 2027';

/* ── 1. kewenangan: member biasa ditolak ───────────────────────────── */
let hasil = await ubah({ organizationId: org, userId: admin, name: 'Rina Anggota', roleKey: 'member', permissions: ['portal:read'] },
  { field_key: 'usaha', section_key: 'dokumen', state: 'disabled', reason: ALASAN });
assert.equal(hasil.ok, false, 'member biasa ditolak');
assert.ok(hasil.message.includes('administrator'), 'pesan kewenangan jelas');
console.log('ok · tanpa kewenangan ditolak');

/* ── 2. platform_admin menonaktifkan submodul + audit ──────────────── */
hasil = await ubah(IDENTITAS_PLATFORM, { field_key: 'usaha', section_key: 'dokumen', state: 'disabled', reason: ALASAN });
assert.equal(hasil.ok, true, 'toggle nonaktif tersimpan: ' + hasil.message);
let rows = (await db.query("SELECT section_key, enabled FROM v9.field_module_toggles WHERE organization_id=$1 AND field_key='usaha'", [org])).rows;
assert.equal(rows.length, 1, 'satu baris toggle tersimpan');
assert.equal(rows[0].enabled, false, 'status nonaktif tersimpan');
const audit = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='studio.module_toggle.changed' AND organization_id=$1", [org])).rows[0];
assert.equal(audit.total, 1, 'audit studio.module_toggle.changed tercatat');
console.log('ok · nonaktif tersimpan + audit');

/* ── 3. pembaca daftar modul nonaktif akurat ───────────────────────── */
const mati = await disabledSectionsSet(org, 'usaha');
assert.deepEqual([...mati], ['dokumen'], 'daftar modul nonaktif akurat');
assert.equal(await isSectionDisabled(org, 'usaha', 'dokumen'), true, 'dokumen terbaca nonaktif');
assert.equal(await isSectionDisabled(org, 'usaha', 'anggaran'), false, 'modul lain tetap aktif');
assert.equal((await disabledSectionsSet(orgDua, 'usaha')).size, 0, 'organisasi lain tidak terpengaruh');
console.log('ok · pembaca toggle akurat + isolasi');

/* ── 4. perubahan yang sama tidak menggandakan audit ───────────────── */
hasil = await ubah(IDENTITAS_PLATFORM, { field_key: 'usaha', section_key: 'dokumen', state: 'disabled', reason: ALASAN });
assert.equal(hasil.ok, false, 'status sama ditolak');
const audit2 = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='studio.module_toggle.changed' AND organization_id=$1", [org])).rows[0];
assert.equal(audit2.total, 1, 'audit tidak terduplikasi');
console.log('ok · toggle idempoten');

/* ── 5. aktifkan kembali + kunci dashboard '' valid ────────────────── */
hasil = await ubah(IDENTITAS_PLATFORM, { field_key: 'usaha', section_key: 'dokumen', state: 'enabled', reason: ALASAN });
assert.equal(hasil.ok, true, 'submodul diaktifkan kembali');
assert.equal(await isSectionDisabled(org, 'usaha', 'dokumen'), false, 'kembali aktif');
hasil = await ubah(IDENTITAS_PLATFORM, { field_key: 'usaha', section_key: '', state: 'disabled', reason: ALASAN });
assert.equal(hasil.ok, true, 'sakelar dashboard (kunci kosong) valid');
assert.equal(await isSectionDisabled(org, 'usaha', ''), true, 'dashboard terbaca nonaktif');
hasil = await ubah(IDENTITAS_PLATFORM, { field_key: 'usaha', section_key: '', state: 'enabled', reason: ALASAN });
assert.equal(hasil.ok, true, 'dashboard dikembalikan');
console.log('ok · aktifkan kembali + sakelar dashboard');

/* ── 6. validasi: kunci modul asing, alasan pendek, bidang tak dikenal */
for (const [ket, data] of [
  ['kunci modul asing', { field_key: 'usaha', section_key: 'tidak-ada', state: 'disabled', reason: ALASAN }],
  ['alasan terlalu pendek', { field_key: 'usaha', section_key: 'anggaran', state: 'disabled', reason: 'pendek' }],
  ['bidang tak dikenal', { field_key: 'dagang', section_key: 'anggaran', state: 'disabled', reason: ALASAN }],
  ['seksi khusus bidang lain', { field_key: 'usaha', section_key: 'pengajuan', state: 'disabled', reason: ALASAN }],
]) {
  hasil = await ubah(IDENTITAS_PLATFORM, data);
  assert.equal(hasil.ok, false, ket + ' harus ditolak');
}
console.log('ok · validasi server-side');

/* ── 7. super user (hak *) dapat + kueri baca toggle ───────────────── */
hasil = await ubah({ organizationId: org, userId: admin, name: 'Pendiri', roleKey: 'super_admin', permissions: ['*'] },
  { field_key: 'usaha', section_key: 'anggaran', state: 'disabled', reason: ALASAN });
assert.equal(hasil.ok, true, 'super user dapat mengelola toggle');
const daftar = await daftarToggleModul(org, 'usaha');
assert.equal(daftar.filter((row) => !row.enabled).length, 1, 'satu modul nonaktif terbaca');
console.log('ok · super user + daftar toggle');

console.log('test-field-modules: PASS (7 blok)');
