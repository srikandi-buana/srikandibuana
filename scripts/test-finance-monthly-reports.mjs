/**
 * test-finance-monthly-reports.mjs — Laporan Bulanan otomatis (langkah 29):
 * perhitungan Laba Rugi, Neraca, dan Arus Kas dari jurnal posted
 * (src/lib/finance-monthly-reports.ts) diuji terhadap skema NYATA PGlite
 * (rantai 0001+0005+0006+0008+0017+0018+0019+0043) dengan fixture jurnal
 * lintas bulan + jurnal draf yang wajib diabaikan.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");

/* ── 1. Skema nyata + lib perhitungan ── */
const db = new PGlite();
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
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const lib = await import(moduleUrl(read("../src/lib/finance-monthly-reports.ts")));
const { loadMonthlyReports, monthlyReportRange } = lib;

const executor = async (strings, ...params) => {
  const text = strings.reduce((acc, part, i) => acc + (i ? `$${i}` : "") + part, "");
  return { rows: (await db.query(text, params)).rows };
};

assert.deepEqual(monthlyReportRange("2026-02"), { dateStart: "2026-02-01", dateEnd: "2026-02-28" });
assert.deepEqual(monthlyReportRange("2024-02"), { dateStart: "2024-02-01", dateEnd: "2024-02-29" });
assert.equal(monthlyReportRange("2026-13"), null);
assert.equal(monthlyReportRange("bukan-bulan"), null);
console.log("PASS 1/4 rentang bulan (kabisat, validasi) + lib termuat");

/* ── 2. Fixture: akun, register kas, jurnal lintas bulan ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Laporan') RETURNING id")).rows[0].id;
const akunBuat = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-laporan@contoh.test','x') RETURNING id", [orang])).rows[0].id;
const orangDua = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Pengawas Laporan') RETURNING id")).rows[0].id;
const akunSah = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'pengawas-laporan@contoh.test','x') RETURNING id", [orangDua])).rows[0].id;

const buatAkun = (code, name, type, normal, group) =>
  db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
    VALUES ($1,$2,$3,$4,$5,$6,'active',$7) RETURNING id`, [org, code, name, type, normal, group, akunBuat]).then((r) => r.rows[0].id);

const kas = await buatAkun("1-1000", "Kas Tunai", "aset", "debit", "Kas & Setara Kas");
const bank = await buatAkun("1-1100", "Bank BRI", "aset", "debit", "Bank");
const piutang = await buatAkun("1-1200", "Piutang Usaha", "aset", "debit", "Piutang");
const utang = await buatAkun("2-1000", "Utang Usaha", "kewajiban", "credit", "Utang Jangka Pendek");
const modal = await buatAkun("3-1000", "Modal Organisasi", "ekuitas", "credit", "Ekuitas");
const pendapatan = await buatAkun("4-1000", "Pendapatan Usaha", "pendapatan", "credit", "Pendapatan Usaha");
const beban = await buatAkun("5-1000", "Beban Operasional", "beban", "debit", "Beban Operasional");

// Register kas (0019) untuk akun bank — jalur identifikasi kedua selain grup
// "Kas & Setara Kas". Guard 0019 mensyaratkan baris baru berstatus draft.
await db.query(`INSERT INTO v9.finance_cash_accounts(organization_id, ledger_account_id, account_kind, display_name, status, created_by)
  VALUES ($1,$2,'bank','Bank BRI — Operasional','draft',$3)`, [org, bank, akunBuat]);
await db.query(`UPDATE v9.finance_cash_accounts SET status='active', updated_by=$2 WHERE ledger_account_id=$1`, [bank, akunBuat]);

let jurnalUrut = 0;
const buatJurnal = async (tanggal, jumlah, akunDebet, akunKredit, status = "posted") => {
  jurnalUrut += 1;
  const id = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type)
    VALUES ($1,$2,'Jurnal laporan bulanan',$3,'draft',$4,'manual') RETURNING id`, [org, tanggal, `kunci-laporan-${String(jurnalUrut).padStart(4, "0")}`, akunBuat])).rows[0].id;
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'a',$4,0)`, [org, id, akunDebet, jumlah]);
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'b',0,$4)`, [org, id, akunKredit, jumlah]);
  await db.query(`UPDATE v9.finance_journals SET total_debit=$2, total_credit=$2 WHERE id=$1`, [id, jumlah]);
  if (status === "posted") {
    for (const [langkah, kolom] of [["submitted", "submitted_by"], ["approved", "approved_by"], ["posted", "posted_by"]]) {
      await db.query(`UPDATE v9.finance_journals SET status='${langkah}', ${kolom}=$2, ${langkah}_at=now() WHERE id=$1`, [id, langkah === "approved" ? akunSah : akunBuat]);
    }
  }
  return id;
};

await buatJurnal("2026-05-20", 1000000, kas, modal);                       // saldo awal kas Juni
await buatJurnal("2026-06-05", 500000, bank, pendapatan);                  // pemasukan bank
await buatJurnal("2026-06-10", 200000, beban, kas);                        // pengeluaran kas
await buatJurnal("2026-06-15", 300000, piutang, pendapatan);               // pendapatan non-kas
await buatJurnal("2026-06-25", 150000, kas, utang);                        // pemasukan kas (utang)
await buatJurnal("2026-07-03", 90000, kas, pendapatan);                    // bulan berikutnya — di luar Juni
await buatJurnal("2026-06-28", 999999, kas, pendapatan, "draft");          // draf — wajib diabaikan
console.log("PASS 2/4 fixture: 7 jurnal (5 posted lintas Mei–Juli, 1 draf, register kas bank)");

/* ── 3. Laporan Juni 2026 ── */
const juni = await loadMonthlyReports(executor, org, "2026-06");
assert.equal(juni.postedJournalCount, 4, "hanya jurnal posted Juni yang dihitung");
assert.equal(juni.labaRugi.revenueTotal, 800000);
assert.equal(juni.labaRugi.expenseTotal, 200000);
assert.equal(juni.labaRugi.surplus, 600000);
assert.equal(juni.labaRugi.revenueRows.length, 1);
assert.equal(juni.labaRugi.expenseRows.length, 1);

const neraca = juni.neraca;
assert.equal(neraca.assetTotal, 1750000, "kas 950rb + bank 500rb + piutang 300rb");
assert.equal(neraca.liabilityTotal, 150000);
assert.equal(neraca.equityTotal, 1000000);
assert.equal(neraca.retainedEarnings, 600000, "saldo laba kumulatif belum ditutup");
assert.equal(neraca.balanced, true, "aset = kewajiban + ekuitas + saldo laba");

const kasRow = juni.arusKas.rows.find((row) => row.account_code === "1-1000");
const bankRow = juni.arusKas.rows.find((row) => row.account_code === "1-1100");
assert.equal(kasRow.opening_balance, 1000000);
assert.equal(kasRow.period_debit, 150000);
assert.equal(kasRow.period_credit, 200000);
assert.equal(kasRow.closing_balance, 950000);
assert.equal(bankRow.opening_balance, 0);
assert.equal(bankRow.period_debit, 500000);
assert.equal(bankRow.closing_balance, 500000);
assert.equal(juni.arusKas.openingTotal, 1000000);
assert.equal(juni.arusKas.inflowTotal, 650000);
assert.equal(juni.arusKas.outflowTotal, 200000);
assert.equal(juni.arusKas.closingTotal, 1450000);
console.log("PASS 3/4 laporan Juni: Laba Rugi 800rb−200rb, Neraca seimbang, Arus Kas langsung");

/* ── 4. Bulan lain + isolasi periode ── */
const mei = await loadMonthlyReports(executor, org, "2026-05");
assert.equal(mei.labaRugi.revenueTotal, 0, "Mei tanpa pendapatan");
assert.equal(mei.labaRugi.surplus, 0);
assert.equal(mei.neraca.assetTotal, 1000000);
assert.equal(mei.neraca.retainedEarnings, 0);
assert.equal(mei.neraca.balanced, true);
const kasMei = mei.arusKas.rows.find((row) => row.account_code === "1-1000");
assert.equal(kasMei.opening_balance, 0);
assert.equal(kasMei.closing_balance, 1000000);

const juli = await loadMonthlyReports(executor, org, "2026-07");
assert.equal(juli.labaRugi.revenueTotal, 90000, "Juli hanya memuat jurnal Juli");
assert.equal(juli.neraca.retainedEarnings, 690000, "saldo laba kumulatif s.d. akhir Juli");
assert.equal(juli.neraca.balanced, true);
assert.equal(juli.arusKas.inflowTotal, 90000);
console.log("PASS 4/4 isolasi bulan: Mei/Juli terpisah benar, draf & bulan lain tidak bocor");
