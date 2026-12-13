/**
 * test-field-documents.mjs — relasi dokumen bidang (seksi "Dokumen & Bukti").
 *
 * Menjalankan server actions NYATA (tautkan/lepas tautan dokumen) terhadap
 * PostgreSQL (PGlite) lewat rantai pengganti modul yang sama dengan test-journey-member,
 * lalu menjalankan blok SQL nyata halaman cetak (penjaga akses relasi izin)
 * dan seksi dokumen (daftar bersumber + daftar tautan) langsung ke basis data.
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
globalThis.__fieldDocFixture = scope;

/* ── rantai pengganti modul untuk server actions nyata ──────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__fieldDocFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const identityUrl = moduleUrl(read('../src/lib/identity.ts'));
const sessionUrl = moduleUrl(`export { can } from ${JSON.stringify(identityUrl)};export async function requireIdentity(){return globalThis.__fieldDocFixture.identity;}`);
const fieldsUrl = moduleUrl(read('../src/config/fields.ts'));
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const navUrl = moduleUrl(`export function redirect(path){const e=new Error("NEXT_REDIRECT");e.digest="NEXT_REDIRECT:"+path;throw e;}`);
const actionsUrl = moduleUrl(read('../src/app/actions/field-documents.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('next/navigation'), JSON.stringify(navUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/config/fields'), JSON.stringify(fieldsUrl)));
const { tautkanDokumenBidang, lepasTautanDokumenBidang } = await import(actionsUrl);

/* ── skema nyata (subset migrasi yang saling bergantung) ─────────────── */
await db.exec('CREATE ROLE v9_app');
for (const name of [
  '0001_v9_identity_and_membership.sql',
  '0005_secretariat_letters.sql',
  '0006_secretariat_meetings_minutes_attendance.sql',
  '0007_secretariat_attendance_upsert_key.sql',
  '0008_secretariat_document_register_and_files.sql',
  '0009_field_applications_operational_core.sql',
  '0040_secretariat_document_generator.sql',
  '0041_secretariat_document_source_links.sql',
  '0042_secretariat_field_report_sources.sql',
  '0085_field_document_links.sql',
]) await db.exec(read('../db/migrations/' + name));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const user = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('koordinator-usaha@example.test','x','active') RETURNING id")).rows[0].id;
scope.identity = { organizationId: org, userId: user, roleKey: 'field_coordinator', permissions: ['field:usaha:*'] };

let nomor = 0;
const buatDokumen = async (title, extra = {}) => {
  const arsip = extra.status === 'arsip';
  const kolom = arsip
    ? 'organization_id,number,title,category,document_date,owner_label,visibility,status,archived_by,archived_at'
    : 'organization_id,number,title,category,document_date,owner_label,visibility,status';
  const nilai = arsip
    ? "VALUES($1,$2,$3,$6,'2026-11-30','Sekretariat',$4,$5,$7,now())"
    : "VALUES($1,$2,$3,$6,'2026-11-30','Sekretariat',$4,$5)";
  const params = [org, 'SK-UJI-' + String(++nomor).padStart(3, '0'), title, extra.visibility ?? 'internal', extra.status ?? 'draft', extra.category ?? 'Surat'];
  if (arsip) params.push(user);
  return (await db.query(`INSERT INTO v9.secretariat_documents(${kolom}) ${nilai} RETURNING id::text`, params)).rows[0].id;
};

const tautForm = (obj) => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.set(k, v); return f; };
async function arah(fn, needle, ketat = false) {
  try { await fn(); } catch (e) {
    assert.ok(String(e?.digest).startsWith('NEXT_REDIRECT:'), 'harus redirect, dapat: ' + String(e));
    if (ketat) assert.equal(e.digest, 'NEXT_REDIRECT:' + needle, 'redirect tepat ' + needle);
    else assert.ok(e.digest.includes(needle), `redirect ${e.digest} mengandung ${needle}`);
    return e.digest;
  }
  assert.fail('harus redirect ke ' + needle);
}

/* ── fikstur dokumen ─────────────────────────────────────────────────── */
const docSK = await buatDokumen('Surat Keputusan Unit Usaha');
const docSertifikat = await buatDokumen('Sertifikat Pelatihan Kewirausahaan', { visibility: 'terbatas' });
const docArsip = await buatDokumen('Draf lama yang diarsipkan', { status: 'arsip' });
const docAsing = await buatDokumen('Surat tidak berhubungan');
const kegiatan = (await db.query("INSERT INTO v9.field_activities(organization_id,field_key,title,activity_date) VALUES($1,'usaha','Panen raya usaha bersama','2026-11-20') RETURNING id", [org])).rows[0].id;
const docSumber = await buatDokumen('Laporan kegiatan usaha bersama');
await db.query("UPDATE v9.secretariat_documents SET source_field_activity_id=$1, source_field_key='usaha' WHERE id=$2", [kegiatan, docSumber]);
await db.query(
  "INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256,created_by) VALUES($1,1,'TPL-LAP',$2::jsonb,$3,$4)",
  [docSumber, JSON.stringify({ templateCode: 'TPL-LAP', templateName: 'Laporan kegiatan', groups: [] }), 'a'.repeat(64), user],
);

/* ── 1 · penjaga kewenangan ──────────────────────────────────────────── */
scope.identity.permissions = [];
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: docSK, note: '' })), '/app', true);
scope.identity.permissions = ['field:usaha:read'];
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: docSK, note: '' })), '/app', true);
scope.identity.permissions = ['field:usaha:*'];
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'bidang-tidak-ada', document_id: docSK, note: '' })), '/app', true);

/* ── 2 · validasi formulir ───────────────────────────────────────────── */
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: 'bukan-uuid', note: '' })), 'result=invalid');
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: '10000000-0000-4000-8000-000000000099', note: '' })), 'result=doc-not-found');
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: docArsip, note: '' })), 'result=doc-not-found');

/* ── 3 · tautan berhasil + audit ─────────────────────────────────────── */
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: docSK, note: 'Dasar pelaksanaan kegiatan 2026' })), 'result=linked');
const tautan1 = (await db.query("SELECT * FROM v9.field_document_links WHERE document_id=$1", [docSK])).rows;
assert.equal(tautan1.length, 1, 'tautan tersimpan satu baris');
assert.equal(tautan1[0].field_key, 'usaha');
assert.equal(tautan1[0].note, 'Dasar pelaksanaan kegiatan 2026');
assert.equal(tautan1[0].created_by, user);
const auditBuat = (await db.query("SELECT * FROM v9.audit_events WHERE action='field_document_link.created'")).rows;
assert.equal(auditBuat.length, 1, 'audit pembuatan tautan tercatat');
assert.equal(auditBuat[0].entity_type, 'field_document_link');
assert.equal(auditBuat[0].after_state.document_id, docSK, 'audit memuat dokumen yang ditautkan');

/* ── 4 · duplikat + tautan kedua lewat kewenangan dokumen ────────────── */
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: docSK, note: 'lagi' })), 'result=duplicate');
assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.field_document_links')).rows[0].n, 1, 'duplikat tidak menambah baris');
scope.identity.permissions = ['documents:link'];
await arah(() => tautkanDokumenBidang(tautForm({ field_slug: 'usaha', document_id: docSertifikat, note: '' })), 'result=linked');
scope.identity.permissions = ['field:usaha:*'];

/* ── 5 · penjaga akses halaman cetak (SQL blok nyata) ────────────────── */
function blokSql(path, pola) {
  return [...read(path).matchAll(pola)].map((m) => m[1]);
}
async function jalankanBlok(text, context) {
  const params = [];
  const terganti = text.replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert.ok(Object.hasOwn(context, key), 'konteks hilang: ' + key);
    params.push(context[key]);
    return '$' + params.length;
  });
  return (await db.query(terganti, params)).rows;
}
const cetakPath = '../src/app/app/(area)/sekretariat/dokumen/[id]/cetak/page.tsx';
const blokCetak = blokSql(cetakPath, /await sql`([\s\S]*?)`/g);
assert.equal(blokCetak.length, 3, 'halaman cetak memuat 3 blok sql (ambil dokumen + penjaga relasi + bukti terima)');
const ctx = (id) => ({ id, 'identity.field': 'usaha', 'identity.organizationId': org });
assert.equal((await jalankanBlok(blokCetak[0], ctx(docSumber)))[0].title, 'Laporan kegiatan usaha bersama', 'blok ambil dokumen berjalan');
const aksesTertaut = (id) => jalankanBlok(blokCetak[1], ctx(id)).then((rows) => rows[0].ok);
assert.equal(await aksesTertaut(docSK), true, 'dokumen ditautkan → boleh dibuka anggota bidang');
assert.equal(await aksesTertaut(docSertifikat), true, 'dokumen terbatas yang ditautkan → boleh dibuka lewat relasi');
assert.equal(await aksesTertaut(docSumber), true, 'dokumen bersumber kegiatan bidang → boleh dibuka');
assert.equal(await aksesTertaut(docAsing), false, 'dokumen tanpa relasi → ditolak');

/* ── 6 · daftar seksi (SQL blok nyata) ──────────────────────────────── */
const seksiPath = '../src/components/field-documents-section.tsx';
const blokSeksi = blokSql(seksiPath, /sql`([\s\S]*?)`/g);
assert.equal(blokSeksi.length, 3, 'seksi dokumen memuat 3 blok sql');
const ctxSeksi = { 'identity.organizationId': org, 'field.slug': 'usaha' };
const daftarSumber = await jalankanBlok(blokSeksi[0], ctxSeksi);
assert.equal(daftarSumber.length, 1, 'daftar bersumber memuat dokumen kegiatan');
assert.equal(daftarSumber[0].id, docSumber);
assert.equal(daftarSumber[0].sumber, 'Panen raya usaha bersama');
assert.equal(daftarSumber[0].ada_cetak, true, 'dokumen bersumber dengan cetakan → tautan Buka tersedia');
const daftarTautan = await jalankanBlok(blokSeksi[1], ctxSeksi);
assert.equal(daftarTautan.length, 2, 'daftar tautan memuat dua dokumen');
assert.ok(daftarTautan.every((row) => row.ada_cetak !== true), 'dokumen tanpa cetakan → tanpa tautan Buka');
const daftarKandidat = await jalankanBlok(blokSeksi[2], ctxSeksi);
assert.ok(daftarKandidat.some((row) => row.id === docAsing), 'kandidat menawarkan dokumen yang belum ditautkan');
assert.ok(!daftarKandidat.some((row) => row.id === docSK), 'kandidat tidak menawarkan yang sudah ditautkan');

/* ── 7 · hapus tautan + audit + basi ─────────────────────────────────── */
const linkSK = tautan1[0].id;
await arah(() => lepasTautanDokumenBidang(tautForm({ field_slug: 'usaha', link_id: '10000000-0000-4000-8000-000000000098' })), 'result=stale');
await arah(() => lepasTautanDokumenBidang(tautForm({ field_slug: 'usaha', link_id: linkSK })), 'result=unlinked');
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.field_document_links WHERE document_id=$1", [docSK])).rows[0].n, 0, 'tautan terhapus');
const auditHapus = (await db.query("SELECT * FROM v9.audit_events WHERE action='field_document_link.removed'")).rows;
assert.equal(auditHapus.length, 1, 'audit hapus tautan tercatat');
assert.equal(auditHapus[0].after_state.document_id, docSK);
assert.equal(await aksesTertaut(docSK), false, 'setelah tautan dilepas, akses ikut hilang');

console.log('test-field-documents: OK — tautan, audit, penjaga akses, dan daftar seksi berfungsi');
