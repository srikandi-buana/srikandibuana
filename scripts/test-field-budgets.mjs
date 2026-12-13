/**
 * test-field-budgets.mjs — anggaran formal & realisasi bidang (seksi
 * "Anggaran & Realisasi").
 *
 * Menjalankan server actions NYATA (tautkan/lepas tautan anggaran, simpan
 * pemetaan baris ke program) terhadap PostgreSQL (PGlite), lalu menjalankan
 * blok SQL nyata seksi anggaran untuk membuktikan rencana, realisasi (jurnal
 * posted), dan pemetaan program terbaca benar.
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
globalThis.__fieldBudgetFixture = scope;

/* ── rantai pengganti modul untuk server actions nyata ───────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__fieldBudgetFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const identityUrl = moduleUrl(read('../src/lib/identity.ts'));
const sessionUrl = moduleUrl(`export { can } from ${JSON.stringify(identityUrl)};export async function requireIdentity(){return globalThis.__fieldBudgetFixture.identity;}`);
const fieldsUrl = moduleUrl(read('../src/config/fields.ts'));
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const navUrl = moduleUrl(`export function redirect(path){const e=new Error("NEXT_REDIRECT");e.digest="NEXT_REDIRECT:"+path;throw e;}`);
const actionsUrl = moduleUrl(read('../src/app/actions/field-budgets.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('next/navigation'), JSON.stringify(navUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/config/fields'), JSON.stringify(fieldsUrl)));
const { tautkanAnggaranBidang, lepasTautanAnggaranBidang, simpanPetaanBarisProgram } = await import(actionsUrl);

/* ── skema nyata ─────────────────────────────────────────────────────── */
await db.exec('CREATE ROLE v9_app');
for (const name of [
  '0001_v9_identity_and_membership.sql',
  '0009_field_applications_operational_core.sql',
  '0017_native_finance_journal_core.sql',
  '0018_native_finance_integrity_hardening.sql',
  '0019_finance_cash_bank_register.sql',
  '0025_finance_budget_planning_and_journal_link.sql',
  '0026_finance_budget_pending_journal_close_guard.sql',
  '0086_field_budget_links.sql',
]) await db.exec(read('../db/migrations/' + name));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const pembuat = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('bendahara-bidang@example.test','x','active') RETURNING id")).rows[0].id;
const penyetuju = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('ketua-pengesah@example.test','x','active') RETURNING id")).rows[0].id;

/* ── fikstur bidang, program, akun, anggaran, jurnal posted ──────────── */
const aplikasi = (await db.query("SELECT field_key FROM v9.field_applications WHERE field_key='usaha' AND organization_id=$1", [org])).rows[0];
assert.equal(aplikasi.field_key, 'usaha', 'aplikasi bidang usaha tersedia dari data awal');
const program = (await db.query("INSERT INTO v9.field_programs(organization_id,field_key,title,objective,period_start,period_end,status,budget_request,created_by) VALUES($1,'usaha','Penguatan koperasi anggota','Koperasi sehat','2026-01-01','2026-12-31','active',7500000,$2) RETURNING id::text", [org, pembuat])).rows[0].id;

await db.query("INSERT INTO v9.finance_accounts(organization_id,account_code,account_name,account_type,normal_balance,group_label,is_postable,status,created_by) VALUES($1,'6-1001','Bibit dan pupuk','beban','debit','Beban operasional',true,'active',$2)", [org, pembuat]);
await db.query("INSERT INTO v9.finance_accounts(organization_id,account_code,account_name,account_type,normal_balance,group_label,is_postable,status,created_by) VALUES($1,'1-1001','Kas','aset','debit','Aset lancar',true,'active',$2)", [org, pembuat]);
const akunBeban = (await db.query("SELECT id FROM v9.finance_accounts WHERE account_code='6-1001'")).rows[0].id;
const akunKas = (await db.query("SELECT id FROM v9.finance_accounts WHERE account_code='1-1001'")).rows[0].id;

const anggaran = (await db.query(
  "INSERT INTO v9.finance_budgets(organization_id,budget_code,title,fiscal_year,period_start,period_end,funding_source,responsible_label,created_by) VALUES($1,'ANG-2026-USAHA','Anggaran usaha 2026',2026,'2026-01-01','2026-12-31','Kas organisasi','Bidang Usaha',$2) RETURNING id::text",
  [org, pembuat],
)).rows[0].id;
await db.query("INSERT INTO v9.finance_budget_lines(organization_id,budget_id,line_number,account_id,description,planned_amount,created_at) VALUES($1,$2,1,$3,'Pengadaan bibit dan pupuk',5000000,now())", [org, anggaran, akunBeban]);
await db.query("UPDATE v9.finance_budgets SET status='submitted',submitted_by=$2,submitted_at=now() WHERE id=$1", [anggaran, pembuat]);
await db.query("UPDATE v9.finance_budgets SET status='approved',approved_by=$2,approved_at=now() WHERE id=$1", [anggaran, penyetuju]);

const jurnal = (await db.query(
  "INSERT INTO v9.finance_journals(organization_id,journal_date,description,source_type,idempotency_key,budget_id,total_debit,total_credit,created_by) VALUES($1,'2026-06-01','Belanja bibit gelombang satu','manual','uji-anggaran-1',$2,0,0,$3) RETURNING id::text",
  [org, anggaran, pembuat],
)).rows[0].id;
await db.query("INSERT INTO v9.finance_journal_lines(organization_id,journal_id,account_id,line_number,memo,debit,credit) VALUES($1,$2,$3,1,'Belanja bibit',1250000,0)", [org, jurnal, akunBeban]);
await db.query("INSERT INTO v9.finance_journal_lines(organization_id,journal_id,account_id,line_number,memo,debit,credit) VALUES($1,$2,$3,2,'Pembayaran kas',0,1250000)", [org, jurnal, akunKas]);
await db.query("UPDATE v9.finance_journals SET total_debit=1250000,total_credit=1250000 WHERE id=$1", [jurnal]);
await db.query("UPDATE v9.finance_journals SET status='submitted',submitted_by=$2,submitted_at=now() WHERE id=$1", [jurnal, pembuat]);
await db.query("UPDATE v9.finance_journals SET status='approved',approved_by=$2,approved_at=now() WHERE id=$1", [jurnal, penyetuju]);
await db.query("UPDATE v9.finance_journals SET status='posted',posted_by=$2,posted_at=now() WHERE id=$1", [jurnal, pembuat]);

scope.identity = { organizationId: org, userId: pembuat, roleKey: 'treasurer', permissions: ['finance:budget:write'] };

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

/* ── 1 · penjaga kewenangan + validasi ───────────────────────────────── */
scope.identity.permissions = ['finance:read'];
await arah(() => tautkanAnggaranBidang(tautForm({ field_slug: 'usaha', budget_id: anggaran, note: '' })), '/app', true);
scope.identity.permissions = ['field:usaha:read'];
await arah(() => tautkanAnggaranBidang(tautForm({ field_slug: 'usaha', budget_id: anggaran, note: '' })), '/app', true);
scope.identity.permissions = ['field:usaha:*'];
await arah(() => tautkanAnggaranBidang(tautForm({ field_slug: 'tidak-ada', budget_id: anggaran, note: '' })), '/app', true);
await arah(() => tautkanAnggaranBidang(tautForm({ field_slug: 'usaha', budget_id: 'bukan-uuid', note: '' })), 'result=invalid');
await arah(() => tautkanAnggaranBidang(tautForm({ field_slug: 'usaha', budget_id: '10000000-0000-4000-8000-000000000099', note: '' })), 'result=budget-not-found');

/* ── 2 · tautkan anggaran + audit + duplikat ─────────────────────────── */
await arah(() => tautkanAnggaranBidang(tautForm({ field_slug: 'usaha', budget_id: anggaran, note: 'Alokasi kegiatan usaha 2026' })), 'result=linked');
const tautan = (await db.query('SELECT * FROM v9.field_budget_links WHERE budget_id=$1', [anggaran])).rows;
assert.equal(tautan.length, 1, 'tautan anggaran tersimpan');
assert.equal(tautan[0].field_key, 'usaha');
const auditTaut = (await db.query("SELECT * FROM v9.audit_events WHERE action='field_budget_link.created'")).rows;
assert.equal(auditTaut.length, 1, 'audit tautan anggaran tercatat');
assert.equal(auditTaut[0].after_state.budget_id, anggaran);
await arah(() => tautkanAnggaranBidang(tautForm({ field_slug: 'usaha', budget_id: anggaran, note: '' })), 'result=duplicate');
assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.field_budget_links')).rows[0].n, 1, 'duplikat tidak menambah baris');

/* ── 3 · blok SQL seksi: rencana + realisasi (jurnal posted) ─────────── */
function blokSql(path) {
  return [...read(path).matchAll(/sql`([\s\S]*?)`/g)].map((m) => m[1]);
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
const blok = blokSql('../src/components/field-budget-section.tsx');
assert.equal(blok.length, 5, 'seksi anggaran memuat 5 blok sql');
const ctx = { 'identity.organizationId': org, 'field.slug': 'usaha' };
const usulan = await jalankanBlok(blok[0], ctx);
assert.equal(usulan.length, 1, 'usulan program tampil');
assert.equal(Number(usulan[0].budget_request), 7500000);
const daftar = await jalankanBlok(blok[1], ctx);
assert.equal(daftar.length, 1, 'anggaran ditautkan tampil');
assert.equal(Number(daftar[0].planned_total), 5000000, 'rencana = total baris anggaran');
assert.equal(Number(daftar[0].actual_total), 1250000, 'realisasi = jurnal posted terkait');
assert.equal(daftar[0].status, 'approved');
const baris = await jalankanBlok(blok[2], ctx);
assert.equal(baris.length, 1, 'baris anggaran tampil');
assert.equal(Number(baris[0].actual_total), 1250000, 'realisasi per baris dari jurnal posted');
assert.equal(baris[0].program_id, null, 'awalnya tanpa pemetaan program');

/* ── 4 · pemetaan baris → program + audit + lepas ────────────────────── */
const barisId = baris[0].id;
await arah(() => simpanPetaanBarisProgram(tautForm({ field_slug: 'usaha', budget_line_id: barisId, program_id: '10000000-0000-4000-8000-000000000097' })), 'result=invalid');
await arah(() => simpanPetaanBarisProgram(tautForm({ field_slug: 'usaha', budget_line_id: barisId, program_id: program })), 'result=mapped');
const peta = (await db.query('SELECT * FROM v9.field_budget_line_programs WHERE budget_line_id=$1', [barisId])).rows;
assert.equal(peta.length, 1, 'pemetaan program tersimpan');
assert.equal(peta[0].field_program_id, program);
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='field_budget_line_program.mapped'")).rows[0].n, 1, 'audit pemetaan tercatat');
assert.equal((await jalankanBlok(blok[2], ctx))[0].program_id, program, 'blok baris menampilkan pemetaan');
assert.equal((await jalankanBlok(blok[3], ctx)).length, 1, 'daftar program bidang tersedia');
await arah(() => simpanPetaanBarisProgram(tautForm({ field_slug: 'usaha', budget_line_id: barisId, program_id: '' })), 'result=unmapped');
assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.field_budget_line_programs')).rows[0].n, 0, 'pemetaan terhapus');
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='field_budget_line_program.unmapped'")).rows[0].n, 1, 'audit pelepasan tercatat');

/* ── 5 · kandidat tautan + hapus tautan + basi ───────────────────────── */
const kandidat = await jalankanBlok(blok[4], ctx);
assert.equal(kandidat.length, 0, 'tidak ada kandidat lain setelah semua ditautkan');
const linkId = tautan[0].id;
await arah(() => lepasTautanAnggaranBidang(tautForm({ field_slug: 'usaha', link_id: '10000000-0000-4000-8000-000000000096' })), 'result=stale');
await arah(() => lepasTautanAnggaranBidang(tautForm({ field_slug: 'usaha', link_id: linkId })), 'result=unlinked');
assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.field_budget_links')).rows[0].n, 0, 'tautan anggaran terhapus');
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='field_budget_link.removed'")).rows[0].n, 1, 'audit hapus tautan tercatat');
assert.equal((await jalankanBlok(blok[1], ctx)).length, 0, 'setelah dilepas, anggaran tidak tampil lagi');

console.log('test-field-budgets: OK — tautan, pemetaan program, rencana, dan realisasi berfungsi');
