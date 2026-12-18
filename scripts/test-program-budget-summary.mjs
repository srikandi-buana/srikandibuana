/**
 * test-program-budget-summary.mjs — Ringkasan anggaran vs realisasi per
 * program (langkah 32). Menguji src/lib/finance-budget-summary.ts terhadap
 * skema NYATA PGlite: plafon hanya budget disahkan/ditutup, realisasi = jurnal
 * posted terhubung baris anggaran, komitmen terbuka mengurangi sisa, baris
 * "tanpa program" ikut dirangkum, filter tahun buku bekerja, budget draf tidak
 * bocor. Plus asersi kawat halaman ringkasan.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");

/* ── 1. Skema nyata + pemuat ── */
const db = new PGlite();
await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0005_secretariat_letters.sql",
  "0006_secretariat_meetings_minutes_attendance.sql",
  "0008_secretariat_document_register_and_files.sql",
  "0009_field_applications_operational_core.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0025_finance_budget_planning_and_journal_link.sql",
  "0026_finance_budget_pending_journal_close_guard.sql",
  "0043_shared_cloudinary_file_service.sql",
  "0086_field_budget_links.sql",
  "0101_finance_budget_commitments_dimensions.sql",
  "0102_finance_evidence_and_report_ratification.sql",
  "0103_grant_v9_app_missing_tables.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const { loadProgramBudgetSummary } = await import(moduleUrl(read("../src/lib/finance-budget-summary.ts")));
const executor = async (strings, ...params) => {
  const text = strings.reduce((acc, part, i) => acc + (i ? `$${i}` : "") + part, "");
  return { rows: (await db.query(text, params)).rows };
};
console.log("PASS 1/4 skema nyata (0009+0025+0086+0101) termuat");

/* ── 2. Fikstur: program, anggaran (disahkan/draf/2027), jurnal, komitmen ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const pembuat = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('bendahara-program@example.test','x','active') RETURNING id")).rows[0].id;
const penyetuju = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('ketua-program@example.test','x','active') RETURNING id")).rows[0].id;

const programA = (await db.query("INSERT INTO v9.field_programs(organization_id,field_key,title,objective,period_start,period_end,status,created_by) VALUES($1,'usaha','Program Koperasi Sehat','Koperasi sehat','2026-01-01','2026-12-31','active',$2) RETURNING id", [org, pembuat])).rows[0].id;
const programB = (await db.query("INSERT INTO v9.field_programs(organization_id,field_key,title,objective,period_start,period_end,status,created_by) VALUES($1,'usaha','Program Pemasaran Digital','Pasar luas','2026-01-01','2026-12-31','planned',$2) RETURNING id", [org, pembuat])).rows[0].id;

const akun = async (code, name) =>
  (await db.query("INSERT INTO v9.finance_accounts(organization_id,account_code,account_name,account_type,normal_balance,group_label,is_postable,status,created_by) VALUES($1,$2,$3,'beban','debit','Beban operasional',true,'active',$4) RETURNING id", [org, code, name, pembuat])).rows[0].id;
const akun1 = await akun("6-1001", "Bibit dan pupuk");
const akun2 = await akun("6-1002", "Operasional digital");
const akun3 = await akun("6-1003", "Perjalanan dinas");
const akunKas = (await db.query("INSERT INTO v9.finance_accounts(organization_id,account_code,account_name,account_type,normal_balance,group_label,is_postable,status,created_by) VALUES($1,'1-1001','Kas','aset','debit','Aset lancar',true,'active',$2) RETURNING id", [org, pembuat])).rows[0].id;

const buatBudget = async (code, title, tahun) =>
  (await db.query("INSERT INTO v9.finance_budgets(organization_id,budget_code,title,fiscal_year,period_start,period_end,funding_source,created_by) VALUES($1,$2,$3,$4,$5,$6,'Kas organisasi',$7) RETURNING id", [org, code, title, tahun, `${tahun}-01-01`, `${tahun}-12-31`, pembuat])).rows[0].id;
const setujuiBudget = async (id) => {
  await db.query("UPDATE v9.finance_budgets SET status='submitted',submitted_by=$2,submitted_at=now() WHERE id=$1", [id, pembuat]);
  await db.query("UPDATE v9.finance_budgets SET status='approved',approved_by=$2,approved_at=now() WHERE id=$1", [id, penyetuju]);
};
const buatBaris = async (budgetId, no, akunId, jumlah) =>
  (await db.query("INSERT INTO v9.finance_budget_lines(organization_id,budget_id,line_number,account_id,description,planned_amount) VALUES($1,$2,$3,$4,'Plafon',$5) RETURNING id", [org, budgetId, no, akunId, jumlah])).rows[0].id;
const petaProgram = (barisId, programId) =>
  db.query("INSERT INTO v9.field_budget_line_programs(organization_id,budget_line_id,field_program_id,created_by) VALUES($1,$2,$3,$4)", [org, barisId, programId, pembuat]);

const anggaran2026 = await buatBudget("ANG-2026", "Anggaran 2026", 2026);
const barisA = await buatBaris(anggaran2026, 1, akun1, 10000000);
const barisB = await buatBaris(anggaran2026, 2, akun2, 5000000);
const barisTanpa = await buatBaris(anggaran2026, 3, akun3, 2000000);
await petaProgram(barisA, programA);
await petaProgram(barisB, programB);
await setujuiBudget(anggaran2026);

const anggaranDraf = await buatBudget("ANG-2026-DRAF", "Anggaran draf 2026", 2026);
const barisDraf = await buatBaris(anggaranDraf, 1, akun1, 999999);
await petaProgram(barisDraf, programA);

const anggaran2027 = await buatBudget("ANG-2027", "Anggaran 2027", 2027);
const baris2027 = await buatBaris(anggaran2027, 1, akun1, 7000000);
await petaProgram(baris2027, programA);
await setujuiBudget(anggaran2027);

let urut = 0;
const buatJurnal = async (tanggal, budgetId, programId, akunId, jumlah) => {
  urut += 1;
  const id = (await db.query("INSERT INTO v9.finance_journals(organization_id,journal_date,description,source_type,idempotency_key,budget_id,program_id,total_debit,total_credit,created_by) VALUES($1,$2,'Realisasi program','manual',$3,$4,$5,0,0,$6) RETURNING id", [org, tanggal, `kunci-program-${String(urut).padStart(4, "0")}`, budgetId, programId, pembuat])).rows[0].id;
  await db.query("INSERT INTO v9.finance_journal_lines(organization_id,journal_id,account_id,line_number,memo,debit,credit) VALUES($1,$2,$3,1,'Beban',$4,0)", [org, id, akunId, jumlah]);
  await db.query("INSERT INTO v9.finance_journal_lines(organization_id,journal_id,account_id,line_number,memo,debit,credit) VALUES($1,$2,$3,2,'Kas',0,$4)", [org, id, akunKas, jumlah]);
  await db.query("UPDATE v9.finance_journals SET total_debit=$2, total_credit=$2 WHERE id=$1", [id, jumlah]);
  for (const [langkah, kolom] of [["submitted", "submitted_by"], ["approved", "approved_by"], ["posted", "posted_by"]]) {
    await db.query(`UPDATE v9.finance_journals SET status='${langkah}', ${kolom}=$2, ${langkah}_at=now() WHERE id=$1`, [id, langkah === "submitted" ? pembuat : penyetuju]);
  }
  return id;
};

const jurnalA1 = await buatJurnal("2026-06-01", anggaran2026, null, akun1, 3000000); // realisasi A
await buatJurnal("2026-06-02", anggaran2026, null, akun2, 1000000); // realisasi B
await buatJurnal("2026-06-03", anggaran2026, null, akun3, 500000); // realisasi tanpa program
await buatJurnal("2026-07-01", null, programA, akun1, 400000); // realisasi non-anggaran A
await buatJurnal("2027-01-15", anggaran2027, null, akun1, 2000000); // realisasi A tahun 2027

await db.query("INSERT INTO v9.finance_budget_commitments(organization_id,budget_id,budget_line_id,account_id,description,amount,status,created_by) VALUES($1,$2,$3,$4,'SPK pengadaan',2500000,'open',$5)", [org, anggaran2026, barisA, akun1, pembuat]);
await db.query("INSERT INTO v9.finance_budget_commitments(organization_id,budget_id,budget_line_id,account_id,description,amount,status,settled_journal_id,settled_by,settled_at,created_by) VALUES($1,$2,$3,$4,'Komitmen lunas',900000,'settled',$5,$6,now(),$6)", [org, anggaran2026, barisA, akun1, jurnalA1, penyetuju]);
await db.query("INSERT INTO v9.finance_budget_commitments(organization_id,budget_id,budget_line_id,account_id,description,amount,status,created_by) VALUES($1,$2,$3,$4,'Komitmen tanpa program',100000,'open',$5)", [org, anggaran2026, barisTanpa, akun3, pembuat]);
console.log("PASS 2/4 fikstur: 2 program + baris tanpa program + budget 2026 disahkan, draf, 2027 + jurnal posted + komitmen");

/* ── 3. Ringkasan seluruh tahun + filter tahun buku ── */
const semua = await loadProgramBudgetSummary(executor, org, null);
assert.deepEqual(semua.fiscalYears, [2027, 2026], "daftar tahun buku terurut");
assert.equal(semua.rows.length, 3, "dua program + satu baris tanpa program");

const barisProgramA = semua.rows.find((r) => r.kind === "program" && r.referenceNo && r.title === "Program Koperasi Sehat");
const barisProgramB = semua.rows.find((r) => r.kind === "program" && r.title === "Program Pemasaran Digital");
const barisMentah = semua.rows.find((r) => r.kind === "unmapped");

assert.equal(barisProgramA.plannedTotal, 17000000, "plafon A = 10jt 2026 + 7jt 2027 (draf 999.999 tidak dihitung)");
assert.equal(barisProgramA.actualTotal, 5000000, "realisasi A = 3jt + 2jt");
assert.equal(barisProgramA.openCommitmentTotal, 2500000, "komitmen terbuka A (yang lunas tidak dihitung)");
assert.equal(barisProgramA.availableTotal, 9500000);
assert.equal(barisProgramA.realizationPercent, 29.4);
assert.equal(barisProgramA.unbudgetedActualTotal, 400000, "realisasi non-anggaran A");

assert.equal(barisProgramB.plannedTotal, 5000000);
assert.equal(barisProgramB.actualTotal, 1000000);
assert.equal(barisProgramB.realizationPercent, 20);

assert.equal(barisMentah.plannedTotal, 2000000);
assert.equal(barisMentah.actualTotal, 500000);
assert.equal(barisMentah.openCommitmentTotal, 100000);
assert.equal(barisMentah.availableTotal, 1400000);

assert.equal(semua.totals.plannedTotal, 24000000);
assert.equal(semua.totals.actualTotal, 6500000);
assert.equal(semua.totals.openCommitmentTotal, 2600000);
assert.equal(semua.totals.availableTotal, 14900000);
assert.equal(semua.totals.realizationPercent, 27.1);
assert.equal(semua.totals.unbudgetedActualTotal, 400000);
console.log("PASS 3/4 ringkasan semua tahun: plafon/realisasi/komitmen/sisa benar, draf & lunas tidak bocor");

const tahun2026 = await loadProgramBudgetSummary(executor, org, 2026);
const a2026 = tahun2026.rows.find((r) => r.kind === "program" && r.title === "Program Koperasi Sehat");
assert.equal(a2026.plannedTotal, 10000000, "filter 2026: plafon 2027 ikut tersaring");
assert.equal(a2026.actualTotal, 3000000, "filter 2026: realisasi 2027 ikut tersaring");
assert.equal(a2026.realizationPercent, 30);
assert.equal(a2026.unbudgetedActualTotal, 400000, "realisasi non-anggaran 2026 tetap dihitung");
const tahun2027 = await loadProgramBudgetSummary(executor, org, 2027);
const a2027 = tahun2027.rows.find((r) => r.kind === "program" && r.title === "Program Koperasi Sehat");
assert.equal(a2027.plannedTotal, 7000000);
assert.equal(a2027.actualTotal, 2000000);
assert.equal(a2027.unbudgetedActualTotal, 0, "non-anggaran 2026 tidak ikut ke tahun 2027");
console.log("PASS 3b/4 filter tahun buku memisahkan 2026/2027 dengan benar");

/* ── 4. Asersi kawat halaman ── */
const page = read("../src/app/app/(area)/keuangan/anggaran/ringkasan/page.tsx");
assert.match(page, /loadProgramBudgetSummary/, "halaman memakai pemuat ringkasan");
assert.match(page, /requireIdentity\("finance:read"\)/, "halaman dijaga izin finance:read");
assert.match(read("../src/app/app/(area)/keuangan/anggaran/page.tsx"), /href="\/app\/keuangan\/anggaran\/ringkasan"/, "halaman anggaran menautkan ringkasan");
console.log("PASS 4/4 kawat: halaman ringkasan terhubung dari halaman anggaran");
