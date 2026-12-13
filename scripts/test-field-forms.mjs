/**
 * test-field-forms.mjs — Pembuat Formulir generik + versi skema (seksi
 * "Formulir & Pendataan").
 *
 * Menjalankan server actions NYATA (buat formulir, simpan skema ber-Versi,
 * terbitkan versi, ubah status, kirim jawaban) terhadap PostgreSQL (PGlite)
 * dengan migrasi nyata 0001 + 0009 + 0088, membuktikan: versi terbit terkunci
 * (penjaga pemicu), perubahan skema = versi baru, validasi jawaban di sisi
 * server, dan setiap jawaban dilabeli versi skema saat submit.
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
globalThis.__fieldFormsFixture = scope;

/* ── rantai pengganti modul untuk server actions nyata ───────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__fieldFormsFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const identityUrl = moduleUrl(read('../src/lib/identity.ts'));
const sessionUrl = moduleUrl(`export { can } from ${JSON.stringify(identityUrl)};export async function requireIdentity(){return globalThis.__fieldFormsFixture.identity;}`);
const fieldsUrl = moduleUrl(read('../src/config/fields.ts'));
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const navUrl = moduleUrl(`export function redirect(path){const e=new Error("NEXT_REDIRECT");e.digest="NEXT_REDIRECT:"+path;throw e;}`);
const actionsUrl = moduleUrl(read('../src/app/actions/field-forms.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('next/navigation'), JSON.stringify(navUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/config/fields'), JSON.stringify(fieldsUrl)));
const { buatFormulirBidang, simpanSkemaFormulir, terbitkanVersiFormulir, ubahStatusFormulir, kirimJawabanFormulir } = await import(actionsUrl);

/* ── skema nyata (0001 identitas + 0009 inti aplikasi bidang + 0088) ── */
await db.exec('CREATE ROLE v9_app');
for (const name of [
  '0001_v9_identity_and_membership.sql',
  '0009_field_applications_operational_core.sql',
  '0088_field_form_builder.sql',
]) {
  await db.exec(read('../db/migrations/' + name));
}

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const pembuat = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('koordinator-formulir@example.test','x','active') RETURNING id")).rows[0].id;

const aplikasi = (await db.query("SELECT field_key FROM v9.field_applications WHERE field_key='usaha' AND organization_id=$1", [org])).rows[0];
assert.equal(aplikasi.field_key, 'usaha', 'aplikasi bidang usaha tersedia dari data awal');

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

const skemaTiga = JSON.stringify([
  { key: 'nama_lengkap', label: 'Nama lengkap', type: 'text', required: true, options: [] },
  { key: 'jumlah_anggota', label: 'Jumlah anggota', type: 'number', required: false, options: [] },
  { key: 'status_keaktifan', label: 'Status keaktifan', type: 'pilihan', required: true, options: ['Aktif', 'Cuti', 'Pasif'] },
]);

/* ── 1. izin: tanpa field:<key>:forms:write → forbidden ──────────────── */
scope.identity = { organizationId: org, userId: pembuat, name: 'Rina Koordinator', roleKey: 'member', permissions: ['field:usaha:read'] };
let path = await redirectPath(() => buatFormulirBidang(tautForm({ field_key: 'usaha', title: 'Pendataan anggota aktif', description: '' })));
assert.ok(path.endsWith('?result=forbidden'), 'tanpa izin menulis harus forbidden: ' + path);
console.log('ok · izin tanpa forms:write → forbidden');

/* ── 2. buat formulir (wildcard field:usaha:* = koordinator bidang) ──── */
scope.identity = { organizationId: org, userId: pembuat, name: 'Rina Koordinator', roleKey: 'field_coordinator', permissions: ['field:usaha:*'] };
path = await redirectPath(() => buatFormulirBidang(tautForm({ field_key: 'usaha', title: 'Pendataan anggota aktif', description: 'Data keanggotaan lapangan' })));
assert.ok(path.endsWith('?result=created'), 'formulir dibuat: ' + path);
let form = (await db.query("SELECT id::text, status FROM v9.field_forms WHERE organization_id=$1 AND field_key='usaha' AND title='Pendataan anggota aktif'", [org])).rows[0];
assert.equal(form.status, 'draft', 'formulir baru berstatus draf');
let versi = (await db.query("SELECT id::text, version_no, status, schema_fields FROM v9.field_form_versions WHERE form_id=$1 ORDER BY version_no", [form.id])).rows;
assert.equal(versi.length, 1, 'formulir punya versi skema pertama');
assert.equal(versi[0].version_no, 1, 'versi pertama bernomor 1');
assert.equal(versi[0].status, 'draft', 'versi pertama masih draf');
assert.deepEqual(versi[0].schema_fields, [], 'skema awal kosong');
const audit = (await db.query("SELECT action FROM v9.audit_events WHERE action='field_form.created' AND organization_id=$1", [org])).rows;
assert.equal(audit.length, 1, 'audit field_form.created tercatat');
console.log('ok · buat formulir + versi 1 draf + audit');

/* ── 3. simpan skema (draf diperbarui di tempat) ─────────────────────── */
path = await redirectPath(() => simpanSkemaFormulir(tautForm({ field_key: 'usaha', form_id: form.id, skema: skemaTiga })));
assert.ok(path.endsWith('?result=schema-saved'), 'skema tersimpan: ' + path);
versi = (await db.query("SELECT id::text, version_no, status, schema_fields FROM v9.field_form_versions WHERE form_id=$1 ORDER BY version_no", [form.id])).rows;
assert.equal(versi.length, 1, 'draf yang ada diperbarui, bukan versi baru');
assert.equal(versi[0].schema_fields.length, 3, 'tiga isian tersimpan');
assert.equal(versi[0].schema_fields[2].type, 'pilihan', 'isian pilihan terbawa');
assert.equal(versi[0].schema_fields[2].options.length, 3, 'daftar pilihan tersimpan');
console.log('ok · simpan skema memperbarui draf di tempat');

/* ── 4. skema tidak sah ditolak (kunci ganda) ────────────────────────── */
path = await redirectPath(() => simpanSkemaFormulir(tautForm({
  field_key: 'usaha', form_id: form.id,
  skema: JSON.stringify([
    { key: 'sama', label: 'Satu', type: 'text', required: false, options: [] },
    { key: 'sama', label: 'Dua', type: 'text', required: false, options: [] },
  ]),
})));
assert.ok(path.endsWith('?result=invalid'), 'kunci kolom ganda ditolak: ' + path);
console.log('ok · skema kunci ganda ditolak');

/* ── 5. terbitkan versi 1 ───────────────────────────────────────────── */
path = await redirectPath(() => terbitkanVersiFormulir(tautForm({ field_key: 'usaha', form_id: form.id })));
assert.ok(path.endsWith('?result=published'), 'versi diterbitkan: ' + path);
versi = (await db.query("SELECT id::text, version_no, status, published_at FROM v9.field_form_versions WHERE form_id=$1 ORDER BY version_no", [form.id])).rows;
assert.equal(versi[0].status, 'published', 'versi 1 terbit');
assert.ok(versi[0].published_at, 'waktu terbit tercatat');
console.log('ok · terbitkan versi 1');

/* ── 6. penjaga pemicu: versi terbit TIDAK dapat diubah ─────────────── */
await assert.rejects(
  () => db.query("UPDATE v9.field_form_versions SET schema_fields='[]'::jsonb WHERE form_id=$1 AND version_no=1", [form.id]),
  /tidak dapat diubah/,
  'skema versi terbit harus terkunci',
);
await assert.rejects(
  () => db.query("UPDATE v9.field_form_versions SET status='draft' WHERE form_id=$1 AND version_no=1", [form.id]),
  /tidak dapat diubah/,
  'status versi terbit harus terkunci',
);
console.log('ok · versi terbit immutable (trigger 0088)');

/* ── 7. edit skema lagi → spawn versi 2 draf ────────────────────────── */
const skemaDua = JSON.stringify([
  { key: 'nama_lengkap', label: 'Nama lengkap', type: 'text', required: true, options: [] },
  { key: 'catatan', label: 'Catatan', type: 'textarea', required: false, options: [] },
  { key: 'jumlah_anggota', label: 'Jumlah anggota', type: 'number', required: false, options: [] },
  { key: 'status_keaktifan', label: 'Status keaktifan', type: 'pilihan', required: false, options: ['Aktif', 'Cuti', 'Pasif'] },
]);
path = await redirectPath(() => simpanSkemaFormulir(tautForm({ field_key: 'usaha', form_id: form.id, skema: skemaDua })));
assert.ok(path.endsWith('?result=schema-saved'), 'skema baru tersimpan: ' + path);
versi = (await db.query("SELECT id::text, version_no, status, schema_fields FROM v9.field_form_versions WHERE form_id=$1 ORDER BY version_no", [form.id])).rows;
assert.equal(versi.length, 2, 'perubahan skema menciptakan versi baru');
assert.equal(versi[1].version_no, 2, 'versi 2 bernomor 2');
assert.equal(versi[1].status, 'draft', 'versi 2 masih draf');
assert.equal(versi[0].schema_fields.length, 3, 'skema versi terbit tetap utuh');
console.log('ok · edit skema → versi 2 draf (versi 1 utuh)');

path = await redirectPath(() => terbitkanVersiFormulir(tautForm({ field_key: 'usaha', form_id: form.id })));
assert.ok(path.endsWith('?result=published'), 'versi 2 diterbitkan: ' + path);
const versiDua = (await db.query("SELECT id::text FROM v9.field_form_versions WHERE form_id=$1 AND version_no=2", [form.id])).rows[0];
console.log('ok · terbitkan versi 2');

/* ── 8. status formulir: aktifkan (butuh versi terbit) ──────────────── */
path = await redirectPath(() => ubahStatusFormulir(tautForm({ field_key: 'usaha', form_id: form.id, status: 'active' })));
assert.ok(path.endsWith('?result=status-changed'), 'status berubah: ' + path);
form = (await db.query("SELECT id::text, status FROM v9.field_forms WHERE id=$1", [form.id])).rows[0];
assert.equal(form.status, 'active', 'formulir aktif');
console.log('ok · aktifkan formulir');

/* ── 9. kirim jawaban sah → tercatat + label versi terbit terbaru ───── */
scope.identity = { organizationId: org, userId: pembuat, name: 'Siti Responden', roleKey: 'member', permissions: ['field:usaha:read'] };
path = await redirectPath(() => kirimJawabanFormulir(tautForm({
  field_key: 'usaha', form_id: form.id, jawaban_nama_lengkap: 'Siti Aminah', jawaban_catatan: 'Hadir penuh',
})));
assert.ok(path.endsWith('?result=submitted'), 'jawaban terkirim: ' + path);
let jawab = (await db.query("SELECT id::text, version_id::text, answers, respondent_name FROM v9.field_form_submissions WHERE form_id=$1", [form.id])).rows;
assert.equal(jawab.length, 1, 'satu jawaban tercatat');
assert.equal(jawab[0].version_id, versiDua.id, 'jawaban dilabeli versi terbit terbaru (versi 2)');
assert.deepEqual(jawab[0].answers, { nama_lengkap: 'Siti Aminah', catatan: 'Hadir penuh' }, 'jawaban terbaca utuh');
assert.equal(jawab[0].respondent_name, 'Siti Responden', 'label responden tersnapshot');
const auditSubmit = (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action='field_form.submitted' AND organization_id=$1", [org])).rows[0];
assert.equal(auditSubmit.total, 1, 'audit field_form.submitted tercatat');
console.log('ok · jawaban tercatat dengan label versi 2 + responden');

/* ── 10. validasi server: required, kunci asing, tipe, daftar pilihan ─ */
const sblm = (await db.query("SELECT count(*)::int AS total FROM v9.field_form_submissions WHERE form_id=$1", [form.id])).rows[0].total;
for (const [ket, data] of [
  ['wajib kosong', { jawaban_catatan: 'tanpa nama' }],
  ['kunci asing', { jawaban_nama_lengkap: 'Budi', jawaban_tidak_dikenal: 'x' }],
  ['tipe salah', { jawaban_nama_lengkap: 'Budi', jawaban_jumlah_anggota: 'bukan angka' }],
  ['pilihan di luar daftar', { jawaban_nama_lengkap: 'Budi', jawaban_status_keaktifan: 'Hilang' }],
]) {
  path = await redirectPath(() => kirimJawabanFormulir(tautForm({ field_key: 'usaha', form_id: form.id, ...data })));
  assert.ok(path.endsWith('?result=invalid'), ket + ' harus invalid: ' + path);
}
const sesudah = (await db.query("SELECT count(*)::int AS total FROM v9.field_form_submissions WHERE form_id=$1", [form.id])).rows[0].total;
assert.equal(sesudah, sblm, 'jawaban tidak sah tidak tersimpan');
console.log('ok · validasi jawaban server-side (required/asing/tipe/pilihan)');

/* ── 11. formulir ditutup → pengiriman ditolak ─────────────────────── */
scope.identity = { organizationId: org, userId: pembuat, name: 'Rina Koordinator', roleKey: 'field_coordinator', permissions: ['field:usaha:*'] };
path = await redirectPath(() => ubahStatusFormulir(tautForm({ field_key: 'usaha', form_id: form.id, status: 'closed' })));
assert.ok(path.endsWith('?result=status-changed'), 'formulir ditutup: ' + path);
scope.identity = { organizationId: org, userId: pembuat, name: 'Siti Responden', roleKey: 'member', permissions: ['field:usaha:read'] };
path = await redirectPath(() => kirimJawabanFormulir(tautForm({ field_key: 'usaha', form_id: form.id, jawaban_nama_lengkap: 'Terlambat' })));
assert.ok(path.endsWith('?result=not-found'), 'formulir ditutup menolak jawaban: ' + path);
console.log('ok · formulir ditutup menolak pengiriman');

/* ── 12. status aktif tanpa versi terbit → stale ───────────────────── */
scope.identity = { organizationId: org, userId: pembuat, name: 'Rina Koordinator', roleKey: 'field_coordinator', permissions: ['field:usaha:*'] };
path = await redirectPath(() => buatFormulirBidang(tautForm({ field_key: 'usaha', title: 'Formulir kedua', description: '' })));
assert.ok(path.endsWith('?result=created'), 'formulir kedua dibuat: ' + path);
const formDua = (await db.query("SELECT id::text FROM v9.field_forms WHERE title='Formulir kedua' AND organization_id=$1", [org])).rows[0];
path = await redirectPath(() => ubahStatusFormulir(tautForm({ field_key: 'usaha', form_id: formDua.id, status: 'active' })));
assert.ok(path.endsWith('?result=stale'), 'tanpa versi terbit tidak bisa aktif: ' + path);
console.log('ok · formulir tanpa versi terbit tidak dapat diaktifkan');

console.log('test-field-forms: PASS (12 blok)');
