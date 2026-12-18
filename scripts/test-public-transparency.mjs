/**
 * test-public-transparency.mjs — Laporan Transparansi Publik / Government
 * Viewer yang aman (langkah 31). Menguji src/lib/public-transparency.ts
 * terhadap skema NYATA PGlite: HANYA laporan berstatus sah yang tampil,
 * angka berasal snapshot beku, tanda tangan = label kursi tanpa nama
 * pribadi, info tutup buku ikut tampil. Plus asersi kawat halaman & fitur.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata + pemuat ── */
const db = new PGlite();
globalThis.__transparencyDb = db;
globalThis.__transparencyStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__transparencyDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(a, b){const permission = b === undefined ? a : b;const f=globalThis.__transparencyStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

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

const lib = await import(moduleUrl(read("../src/lib/public-transparency.ts")));
const { loadPublicTransparency, PUBLIC_TRANSPARENCY_MAX_REPORTS } = lib;
assert.equal(PUBLIC_TRANSPARENCY_MAX_REPORTS, 24);

const executor = async (strings, ...params) => {
  const text = strings.reduce((acc, part, i) => acc + (i ? `$${i}` : "") + part, "");
  return { rows: (await db.query(text, params)).rows };
};
console.log("PASS 1/4 skema nyata termuat + batas publikasi 24 laporan");

/* ── 2. Fixture: jurnal posted + tiga LPJ (sah, menunggu, batal) ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const makeUser = async (name, email) => {
  const person = (await db.query("INSERT INTO v9.people(full_name) VALUES ($1) RETURNING id", [name])).rows[0].id;
  return (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,$2,'x') RETURNING id", [person, email])).rows[0].id;
};
const bendahara = await makeUser("RAHASIA-NAME-BENDAHARA", "rahasia-bendahara@contoh.test");
const ketua = await makeUser("RAHASIA-NAME-KETUA", "rahasia-ketua@contoh.test");
const sekretaris = await makeUser("RAHASIA-NAME-SEKRETARIS", "rahasia-sekretaris@contoh.test");

const buatAkun = (code, name, type, normal, group) =>
  db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
    VALUES ($1,$2,$3,$4,$5,$6,'active',$7) RETURNING id`, [org, code, name, type, normal, group, bendahara]).then((r) => r.rows[0].id);
const kas = await buatAkun("1-1000", "Kas Tunai", "aset", "debit", "Kas & Setara Kas");
const pendapatan = await buatAkun("4-1000", "Pendapatan Iuran", "pendapatan", "credit", "Pendapatan Usaha");
const beban = await buatAkun("5-1000", "Beban Operasional", "beban", "debit", "Beban Operasional");

let jurnalUrut = 0;
const buatJurnal = async (tanggal, jumlah, akunDebet, akunKredit) => {
  jurnalUrut += 1;
  const id = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type)
    VALUES ($1,$2,'Jurnal transparansi',$3,'draft',$4,'manual') RETURNING id`, [org, tanggal, `kunci-transpar-${String(jurnalUrut).padStart(4, "0")}`, bendahara])).rows[0].id;
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'a',$4,0)`, [org, id, akunDebet, jumlah]);
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'b',0,$4)`, [org, id, akunKredit, jumlah]);
  await db.query(`UPDATE v9.finance_journals SET total_debit=$2, total_credit=$2 WHERE id=$1`, [id, jumlah]);
  for (const [langkah, kolom] of [["submitted", "submitted_by"], ["approved", "approved_by"], ["posted", "posted_by"]]) {
    await db.query(`UPDATE v9.finance_journals SET status='${langkah}', ${kolom}=$2, ${langkah}_at=now() WHERE id=$1`, [id, langkah === "approved" ? ketua : bendahara]);
  }
  return id;
};

await buatJurnal("2026-06-05", 500000, kas, pendapatan);
await buatJurnal("2026-06-15", 300000, kas, pendapatan);
await buatJurnal("2026-06-20", 200000, beban, kas);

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

const identity = { userId: bendahara, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:journal:write", "finance:journal:approve", "finance:period:close"] };
globalThis.__transparencyStub.identity = identity;

await db.query(`INSERT INTO v9.finance_report_signers(organization_id, position, role_label, signer_user_id, set_by) VALUES ($1,1,'Ketua',$2,$2)`, [org, ketua]);
await db.query(`INSERT INTO v9.finance_report_signers(organization_id, position, role_label, signer_user_id, set_by) VALUES ($1,2,'Bendahara Umum',$2,$2)`, [org, bendahara]);

// LPJ-A Juni: diajukan → sah → buku ditutup.
assert.match(await tujuan(ratif.createFinanceReportRatification(form([
  ["title", "Laporan Keuangan Juni 2026"], ["date_start", "2026-06-01"], ["date_end", "2026-06-30"],
]))), /report-submitted/);
const lpjA = (await db.query(`SELECT id::text AS id, reference_no FROM v9.finance_report_ratifications WHERE title='Laporan Keuangan Juni 2026'`)).rows[0];
globalThis.__transparencyStub.identity = { userId: ketua, organizationId: org, roleKey: "chair", permissions: ["finance:read"] };
assert.match(await tujuan(ratif.signFinanceReportRatification(form([["ratification_id", lpjA.id], ["position", "1"]]))), /report-signed/);
globalThis.__transparencyStub.identity = identity;
assert.match(await tujuan(ratif.signFinanceReportRatification(form([["ratification_id", lpjA.id], ["position", "2"]]))), /report-ratified/);
assert.match(await tujuan(books.closeFinanceBooks(form([["ratification_id", lpjA.id], ["close_note", "Laporan Juni disahkan lengkap"]]))), /closing-created/);

// LPJ-B Juli: hanya diajukan (menunggu) — TIDAK boleh tampil.
assert.match(await tujuan(ratif.createFinanceReportRatification(form([
  ["title", "RAHASIA-DRAFT Juli"], ["date_start", "2026-07-01"], ["date_end", "2026-07-31"],
]))), /report-submitted/);

// LPJ-C Mei: diajukan lalu dibatalkan — TIDAK boleh tampil.
assert.match(await tujuan(ratif.createFinanceReportRatification(form([
  ["title", "RAHASIA-BATAL Mei"], ["date_start", "2026-05-01"], ["date_end", "2026-05-31"],
]))), /report-submitted/);
const lpjC = (await db.query(`SELECT id::text AS id FROM v9.finance_report_ratifications WHERE title='RAHASIA-BATAL Mei'`)).rows[0];
assert.match(await tujuan(ratif.cancelFinanceReportRatification(form([["ratification_id", lpjC.id], ["cancel_note", "Perlu koreksi data"]]))), /report-cancelled/);
console.log("PASS 2/4 fixture: LPJ sah ( Juni + tutup buku), LPJ menunggu, LPJ dibatalkan");

/* ── 3. Publikasi: hanya yang sah + tanpa data pribadi ── */
const reports = await loadPublicTransparency(executor);
assert.equal(reports.length, 1, "hanya LPJ sah yang dipublikasikan");
const laporan = reports[0];
assert.equal(laporan.reference_no, lpjA.reference_no);
assert.equal(laporan.title, "Laporan Keuangan Juni 2026");
assert.equal(laporan.date_start, "2026-06-01");
assert.equal(laporan.date_end, "2026-06-30");
assert.equal(laporan.summary.revenue_total, "800000.00");
assert.equal(laporan.summary.expense_total, "200000.00");
assert.equal(laporan.summary.surplus, "600000.00");
assert.equal(laporan.summary.posted_journal_count, 3);
assert.equal(laporan.revenues.length, 1);
assert.equal(laporan.expenses.length, 1);
assert.equal(laporan.revenues[0].account_code, "4-1000");

assert.equal(laporan.signatures.length, 2);
for (const signature of laporan.signatures) {
  assert.deepEqual(Object.keys(signature).sort(), ["position", "role_label", "signed_at"], "tanda tangan hanya label kursi + tanggal");
}
assert.equal(laporan.signatures[0].role_label, "Ketua");
assert.equal(laporan.signatures[1].role_label, "Bendahara Umum");

assert.ok(laporan.closing, "info tutup buku ikut tampil");
assert.match(laporan.closing.reference_no, /^TB-\d{4}-\d{6}$/);
assert.equal(laporan.closing.status, "closed");

const terpublikasi = JSON.stringify(reports);
for (const rahasia of ["RAHASIA-NAME", "RAHASIA-DRAFT", "RAHASIA-BATAL", "@contoh.test", "signer_user_id"]) {
  assert.ok(!terpublikasi.includes(rahasia), `tidak boleh bocor: ${rahasia}`);
}
console.log("PASS 3/4 publikasi aman: hanya LPJ sah, snapshot beku, label kursi tanpa nama");

/* ── 4. Asersi kawat halaman & fitur ── */
const schema = read("../src/lib/site-settings-schema.ts");
assert.match(schema, /"transparencyReport"/, "kunci fitur terdaftar");
assert.match(schema, /transparencyReport: \{ label: "Laporan keuangan publik"/, "label fitur terdaftar");
assert.match(schema, /\["\/transparansi", "transparencyReport"\]/, "rute dipetakan ke fitur");
assert.match(schema, /footer-transparency/, "tautan footer tersedia");

const page = read("../src/app/(public)/transparansi/page.tsx");
assert.match(page, /features\.transparencyReport/, "halaman dijaga fitur");
assert.match(page, /loadPublicTransparency/, "halaman memakai pemuat publik");
assert.ok(!page.includes("user_accounts"), "halaman tidak menyentuh identitas akun");

assert.match(read("../src/app/sitemap.ts"), /"\/transparansi"/, "sitemap memuat rute");
assert.match(read("../src/app/(public)/page.tsx"), /href="\/transparansi"/, "beranda menautkan laporan keuangan");
console.log("PASS 4/4 kawat: fitur, rute, footer, sitemap, beranda terhubung");
