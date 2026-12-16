/**
 * test-finance-book-closing.mjs — Tutup buku per periode yang dilaporkan +
 * laporan dikunci (migrasi 0104). Skema NYATA (PGlite, rantai 0001+0005+0006+
 * 0008+0017+0018+0019+0043+0102+0104), aksi server NYATA
 * (closeFinanceBooks/reopenFinanceBooks + createFinanceReportRatification),
 * dan guard DB: penutupan berjangkar pada LPJ sah dengan rentang persis sama,
 * jurnal beku di rentang tertutup, laporan dikunci, pembukaan kembali
 * beralasan, konten immutable.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata 0104 ── */
const db = new PGlite();
globalThis.__closingDb = db;
globalThis.__closingStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__closingDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(a, b){const permission = b === undefined ? a : b;const f=globalThis.__closingStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0005_secretariat_letters.sql",
  "0006_secretariat_meetings_minutes_attendance.sql",
  "0008_secretariat_document_register_and_files.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0043_shared_cloudinary_file_service.sql",
  "0102_finance_evidence_and_report_ratification.sql",
  "0104_finance_report_book_closing.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

assert.ok((await db.query("SELECT to_regclass('v9.finance_book_closings') AS t")).rows[0].t, "tabel finance_book_closings wajib ada");
for (const trigger of ["finance_book_closings_guard", "finance_report_ratification_books_guard", "finance_journals_book_closing_guard"]) {
  const rows = (await db.query("SELECT tgname FROM pg_trigger WHERE tgname=$1", [trigger])).rows;
  assert.equal(rows.length, 1, `trigger ${trigger} wajib terpasang`);
}
console.log("PASS 1/5 skema 0104: finance_book_closings + tiga trigger guard");

/* ── 2. Fixture: organisasi, akun, jurnal posted, LPJ sah ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const makeUser = async (name, email) => {
  const person = (await db.query("INSERT INTO v9.people(full_name) VALUES ($1) RETURNING id", [name])).rows[0].id;
  return (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,$2,'x') RETURNING id", [person, email])).rows[0].id;
};
const bendahara = await makeUser("Bendahara Tutup Buku", "bendahara-tb@contoh.test");
const ketua = await makeUser("Ketua TTD", "ketua-tb@contoh.test");
const sekretaris = await makeUser("Sekretaris TTD", "sekretaris-tb@contoh.test");

const akunKas = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'1-1000','Kas Tunai','aset','debit','Kas & Setara Kas','active',$2) RETURNING id`, [org, bendahara])).rows[0].id;
const akunPendapatan = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'4-1000','Pendapatan Iuran','pendapatan','credit','Pendapatan Usaha','active',$2) RETURNING id`, [org, bendahara])).rows[0].id;
const akunBeban = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'5-1000','Beban Operasional','beban','debit','Beban Operasional','active',$2) RETURNING id`, [org, bendahara])).rows[0].id;

const buatJurnal = async (tanggal, kunci, jumlah, akunDebet, akunKredit) => {
  const id = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type)
    VALUES ($1,$2,'Jurnal uji',$3,'draft',$4,'manual') RETURNING id`, [org, tanggal, kunci, bendahara])).rows[0].id;
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'a',$4,0)`, [org, id, akunDebet, jumlah]);
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'b',0,$4)`, [org, id, akunKredit, jumlah]);
  await db.query(`UPDATE v9.finance_journals SET total_debit=$2, total_credit=$2 WHERE id=$1`, [id, jumlah]);
  return id;
};
const postingJurnal = async (id) => {
  for (const [status, kolom] of [["submitted", "submitted_by"], ["approved", "approved_by"], ["posted", "posted_by"]]) {
    await db.query(`UPDATE v9.finance_journals SET status='${status}', ${kolom}=$2, ${status}_at=now() WHERE id=$1`, [id, ketua]);
  }
};

const jurnalSatu = await buatJurnal("2026-06-10", "kunci-tb-0001", 500000, akunKas, akunPendapatan);
await postingJurnal(jurnalSatu);
const jurnalDua = await buatJurnal("2026-06-20", "kunci-tb-0002", 150000, akunBeban, akunKas);
await postingJurnal(jurnalDua);

const identity = { userId: bendahara, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:journal:write", "finance:journal:approve", "finance:period:close"] };
globalThis.__closingStub.identity = identity;

const ratif = await import(moduleUrl(read("../src/app/actions/finance-report-ratification.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));
const books = await import(moduleUrl(read("../src/app/actions/finance-book-closing.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));

const form = (pairs) => {
  const f = new FormData();
  for (const [k, v] of pairs) f.set(k, v);
  return f;
};
const tujuan = async (janji) => {
  try {
    await janji;
    return "<tanpa redirect>";
  } catch (error) {
    return error && error.url ? error.url : String(error && error.message);
  }
};

await db.query(`INSERT INTO v9.finance_report_signers(organization_id, position, role_label, signer_user_id, set_by) VALUES ($1,1,'Ketua',$2,$2)`, [org, ketua]);
await db.query(`INSERT INTO v9.finance_report_signers(organization_id, position, role_label, signer_user_id, set_by) VALUES ($1,2,'Sekretaris',$2,$2)`, [org, sekretaris]);

assert.match(await tujuan(ratif.createFinanceReportRatification(form([
  ["title", "Laporan Keuangan Juni 2026"], ["date_start", "2026-06-01"], ["date_end", "2026-06-30"],
]))), /report-submitted/, "LPJ Juni diajukan");
const lpjA = (await db.query(`SELECT id::text AS id, reference_no FROM v9.finance_report_ratifications WHERE title='Laporan Keuangan Juni 2026'`)).rows[0];

// LPJ cadangan dengan rentang sama, dibuat SEBELUM penutupan (untuk uji kuncian).
assert.match(await tujuan(ratif.createFinanceReportRatification(form([
  ["title", "Laporan Cadangan Juni"], ["date_start", "2026-06-01"], ["date_end", "2026-06-30"],
]))), /report-submitted/);
const lpjB = (await db.query(`SELECT id::text AS id FROM v9.finance_report_ratifications WHERE title='Laporan Cadangan Juni'`)).rows[0];

globalThis.__closingStub.identity = { userId: ketua, organizationId: org, roleKey: "chair", permissions: ["finance:read"] };
assert.match(await tujuan(ratif.signFinanceReportRatification(form([["ratification_id", lpjA.id], ["position", "1"]]))), /report-signed/);
globalThis.__closingStub.identity = { userId: sekretaris, organizationId: org, roleKey: "secretary", permissions: ["finance:read"] };
assert.match(await tujuan(ratif.signFinanceReportRatification(form([["ratification_id", lpjA.id], ["position", "2"]]))), /report-ratified/);
assert.equal((await db.query(`SELECT status FROM v9.finance_report_ratifications WHERE id=$1`, [lpjA.id])).rows[0].status, "ratified");
globalThis.__closingStub.identity = identity;
console.log("PASS 2/5 fixture: jurnal Juni posted, LPJ sah (2 kursi), LPJ cadangan collecting");

/* ── 3. Tutup buku: prasyarat + penutupan + pembekuan jurnal ── */
const jurnalTiga = await buatJurnal("2026-06-25", "kunci-tb-0003", 80000, akunKas, akunPendapatan);
assert.match(await tujuan(books.closeFinanceBooks(form([["ratification_id", lpjA.id], ["close_note", "Laporan Juni disahkan lengkap"]]))), /closing-unposted/, "jurnal belum terposting menghalangi penutupan");

await postingJurnal(jurnalTiga);
assert.match(await tujuan(books.closeFinanceBooks(form([["ratification_id", lpjA.id], ["close_note", "ab"]]))), /closing-invalid/, "alasan < 3 karakter ditolak");
assert.match(await tujuan(books.closeFinanceBooks(form([["ratification_id", lpjA.id], ["close_note", "Laporan Juni disahkan lengkap"]]))), /closing-created/, "buku periode dilaporkan berhasil ditutup");

const tutup = (await db.query(`SELECT id::text AS id, reference_no, status FROM v9.finance_book_closings WHERE ratification_id=$1`, [lpjA.id])).rows[0];
assert.match(tutup.reference_no, /^TB-\d{4}-\d{6}$/, "referensi TB-YYYY-NNNNNN");
assert.equal(tutup.status, "closed");

await assert.rejects(
  () => db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type) VALUES ($1,'2026-06-28','Terlambat','kunci-tb-0004','draft',$2,'manual')`, [org, bendahara]),
  /books are closed/i,
  "jurnal di dalam rentang tertutup dibekukan",
);
const jurnalLuar = await buatJurnal("2026-07-15", "kunci-tb-0005", 60000, akunKas, akunPendapatan);
assert.ok(jurnalLuar, "jurnal di luar rentang tertutup tetap dapat dibuat");
console.log("PASS 3/5 tutup buku: prasyarat jurnal lengkap, referensi TB-, jurnal rentang tertutup beku");

/* ── 4. Penguncian laporan ── */
assert.match(await tujuan(ratif.createFinanceReportRatification(form([
  ["title", "Laporan Tengah Tahun"], ["date_start", "2026-06-15"], ["date_end", "2026-07-15"],
]))), /report-locked/, "LPJ baru yang tumpang tindih rentang tertutup ditolak");

await assert.rejects(
  () => db.query(`UPDATE v9.finance_report_ratifications SET status='ratified', ratified_at=now() WHERE id=$1`, [lpjB.id]),
  /cannot be ratified for a period whose books/i,
  "LPJ lama tidak dapat menjadi Sah di rentang tertutup",
);
await assert.rejects(
  () => db.query(`INSERT INTO v9.finance_report_ratifications(organization_id, title, date_start, date_end, snapshot, created_by) VALUES ($1,'Laporan Ilegal','2026-06-01','2026-06-30','{}'::jsonb,$2)`, [org, bendahara]),
  /cannot be created for a period whose books/i,
  "LPJ tidak dapat dibuat untuk rentang tertutup",
);
await assert.rejects(
  () => db.query(`UPDATE v9.finance_book_closings SET close_note='ubah' WHERE id=$1`, [tutup.id]),
  /immutable/i,
  "konten penutupan immutable",
);
await assert.rejects(
  () => db.query(`DELETE FROM v9.finance_book_closings WHERE id=$1`, [tutup.id]),
  /retained for audit/i,
  "penutupan tidak dapat dihapus",
);
console.log("PASS 4/5 penguncian laporan: LPJ baru/batal-sah ditolak, konten penutupan immutable");

/* ── 5. Pembukaan kembali + penutupan ulang + jejak audit ── */
assert.match(await tujuan(books.reopenFinanceBooks(form([["closing_id", tutup.id], ["reopen_note", "ab"]]))), /closing-invalid/, "alasan pembukaan < 3 ditolak");
assert.match(await tujuan(books.reopenFinanceBooks(form([["closing_id", tutup.id], ["reopen_note", "Perlu koreksi jurnal Juni"]]))), /closing-reopened/, "buku dibuka kembali");
assert.equal((await db.query(`SELECT status FROM v9.finance_book_closings WHERE id=$1`, [tutup.id])).rows[0].status, "reopened");

const jurnalKembali = await buatJurnal("2026-06-28", "kunci-tb-0006", 70000, akunKas, akunPendapatan);
await postingJurnal(jurnalKembali);
assert.match(await tujuan(books.closeFinanceBooks(form([["ratification_id", lpjA.id], ["close_note", "Koreksi selesai, buku ditutup ulang"]]))), /closing-created/, "penutupan ulang mencatat baris baru");
const riwayat = (await db.query(`SELECT status FROM v9.finance_book_closings WHERE ratification_id=$1 ORDER BY created_at`, [lpjA.id])).rows.map((row) => row.status);
assert.deepEqual(riwayat, ["reopened", "closed"], "riwayat: baris lama reopened, baris baru closed");

const audit = (await db.query(`SELECT action FROM v9.audit_events WHERE organization_id=$1 ORDER BY occurred_at`, [org])).rows.map((row) => row.action);
for (const action of ["finance_book_closing.closed", "finance_book_closing.reopened", "finance_report_ratification.ratified"]) {
  assert.ok(audit.includes(action), `audit wajib mencatat ${action}`);
}

// Jangkar: penutupan hanya untuk LPJ sah dengan rentang persis sama.
await assert.rejects(
  () => db.query(`INSERT INTO v9.finance_book_closings(organization_id, ratification_id, date_start, date_end, close_note, closed_by) VALUES ($1,$2,'2026-06-01','2026-06-15','coba',$3)`, [org, lpjA.id, bendahara]),
  /ratified report covering exactly/i,
  "rentang tanggal wajib persis sama",
);
console.log("PASS 5/5 pembukaan kembali beralasan, penutupan ulang sebagai riwayat, jejak audit lengkap");
