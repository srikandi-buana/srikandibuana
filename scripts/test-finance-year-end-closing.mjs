/**
 * test-finance-year-end-closing.mjs — Jurnal penutup tahunan & pengesahan
 * laporan (migrasi 0100): logika murni penyusunan baris penutupan (saldo
 * pendapatan/beban → Saldo Dana Operasional 3-1100), plus server action NYATA
 * (createFinanceYearEndClosing) terhadap PostgreSQL (PGlite) dengan migrasi
 * nyata 0001+0017+0018+0019+0034+0100. Terpisah dari penguncian periode:
 * jurnal penutup dibuat setelah seluruh jurnal tahun terposting, tepat satu
 * per tahun (TUTUP-YYYY, tanggal 31 Desember), dan mengikuti alur persetujuan
 * jurnal biasa (penyetuju ≠ pembuat) — persetujuan itulah pengesahan laporan
 * tahunan.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Lib murni: baris penutupan, tahun buku, pemetaan galat ── */
const lib = await import(moduleUrl(read("../src/lib/finance-closing.ts")));
const { rincianJurnalPenutup, validasiTahunBuku, pesanGalatPenutup } = lib;

const ekuitas = { accountId: "eq-1", accountCode: "3-1100" };
const untung = rincianJurnalPenutup([
  { accountId: "p-1", accountType: "pendapatan", debit: 0, credit: 1000000 },
  { accountId: "b-1", accountType: "beban", debit: 400000, credit: 0 },
], ekuitas);
assert.equal(untung.labaRugi, 600000);
assert.equal(untung.baris.length, 3);
assert.deepEqual(untung.baris[0], { accountId: "p-1", lineNumber: 1, memo: "Penutupan saldo pendapatan", debit: 1000000, credit: 0 });
assert.deepEqual(untung.baris[1], { accountId: "b-1", lineNumber: 2, memo: "Penutupan saldo beban", debit: 0, credit: 400000 });
assert.equal(untung.baris[2].accountId, "eq-1");
assert.equal(untung.baris[2].credit, 600000, "laba masuk ekuitas sebagai kredit");

const rugi = rincianJurnalPenutup([
  { accountId: "p-1", accountType: "pendapatan", debit: 0, credit: 100 },
  { accountId: "b-1", accountType: "beban", debit: 500, credit: 0 },
], ekuitas);
assert.equal(rugi.labaRugi, -400);
assert.equal(rugi.baris[2].debit, 400, "rugi menutup ekuitas sebagai debit");

const seimbang = rincianJurnalPenutup([
  { accountId: "p-1", accountType: "pendapatan", debit: 0, credit: 500 },
  { accountId: "b-1", accountType: "beban", debit: 500, credit: 0 },
], ekuitas);
assert.equal(seimbang.baris.length, 2, "laba rugi nol tidak menambah baris ekuitas");
assert.equal(seimbang.labaRugi, 0);

const kosong = rincianJurnalPenutup([
  { accountId: "p-1", accountType: "pendapatan", debit: 0, credit: 0 },
  { accountId: "b-1", accountType: "beban", debit: 1200.5, credit: 1200.5 },
], ekuitas);
assert.equal(kosong.baris.length, 0, "saldo nol dilewati");

const ganjil = rincianJurnalPenutup([
  { accountId: "p-1", accountType: "pendapatan", debit: 250.25, credit: 100 },
], ekuitas);
assert.equal(ganjil.baris[0].credit, 150.25, "saldo pendapatan abnormal ditutup berlawanan arah");

assert.equal(validasiTahunBuku(2026), "ok");
assert.equal(validasiTahunBuku(1999), "invalid");
assert.equal(validasiTahunBuku(2026.5), "invalid");

assert.equal(pesanGalatPenutup('duplicate key value violates unique constraint "finance_journals_org_closing_ref_idx"'), "exists");
assert.equal(pesanGalatPenutup("Closing journals must use the TUTUP-YYYY source reference."), "invalid");
assert.equal(pesanGalatPenutup("A closing journal must be dated 31 December of its fiscal year."), "invalid");
assert.equal(pesanGalatPenutup("Journal lines can only change inside an open finance period."), "period-locked");
assert.equal(pesanGalatPenutup("New finance journals must begin as empty drafts."), "blocked");
console.log("PASS 1/4 lib murni: baris penutupan (untung/rugi/seimbang/kosong/abnormal), tahun buku, pemetaan galat");

/* ── 2. Skema nyata 0001+0017+0018+0019+0034+0100 ── */
const db = new PGlite();
globalThis.__closingDb = db;
globalThis.__closingStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__closingDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__closingStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const libUrl = moduleUrl(read("../src/lib/finance-closing.ts"));

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0025_finance_budget_planning_and_journal_link.sql",
  "0034_finance_period_locking.sql",
  "0100_finance_year_end_closing.sql",
  "0101_finance_budget_commitments_dimensions.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const actions = await import(moduleUrl(read("../src/app/actions/finance-closing.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/finance-closing"), JSON.stringify(libUrl))));
const { createFinanceYearEndClosing } = actions;

const constraint = (await db.query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname='finance_journals_source_type_check'`)).rows;
assert.equal(constraint.length, 1, "CHECK source_type wajib ada");
assert.ok(constraint[0].def.includes("'closing'"), "source_type 'closing' wajib diizinkan");
const indeks = (await db.query(`SELECT indexdef FROM pg_indexes WHERE indexname='finance_journals_org_closing_ref_idx'`)).rows;
assert.equal(indeks.length, 1);
assert.ok(/UNIQUE/.test(indeks[0].indexdef) && indeks[0].indexdef.includes("WHERE (source_type = 'closing'::text)"), "satu penutupan per organisasi per referensi tahun");
const guard = (await db.query(`SELECT tgname FROM pg_trigger WHERE tgname='finance_closing_journal_guard'`)).rows;
assert.equal(guard.length, 1, "guard konvensi jurnal penutup wajib terpasang");
console.log("PASS 2/4 skema 0100: source_type 'closing', indeks unik parsial per tahun, guard konvensi TUTUP-YYYY");

/* ── 3. Aksi nyata: tutup tahun, blokade, periode terkunci ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Pembuat') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-tutup@contoh.test','x') RETURNING id", [orang])).rows[0].id;
const orangDua = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Pemeriksa Laporan') RETURNING id")).rows[0].id;
const akunDua = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'pemeriksa-laporan@contoh.test','x') RETURNING id", [orangDua])).rows[0].id;

const kasId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'1-1000','Kas Tunai','aset','debit','Kas & Setara Kas','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const pendapatanId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'4-1000','Pendapatan Penjualan Produk','pendapatan','credit','Pendapatan Usaha','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const pelatihanId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'4-1100','Pendapatan Pelatihan','pendapatan','credit','Pendapatan Usaha','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const bebanId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'5-1000','Harga Pokok Penjualan','beban','debit','Beban Usaha','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const bebanDuaId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'5-1100','Beban Saprodi & Benih','beban','debit','Beban Program','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const ekuitasId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'3-1100','Saldo Dana Operasional','ekuitas','credit','Ekuitas','active',$2) RETURNING id`, [org, akun])).rows[0].id;

let kunciJurnal = 0;
const buatJurnal = async (tanggal, baris) => {
  kunciJurnal += 1;
  const jurnal = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type)
    VALUES ($1,$2::date,'Jurnal uji penutupan',$3,'draft',$4,'manual') RETURNING id`, [org, tanggal, `kunci-uji-${kunciJurnal}`, akun])).rows[0].id;
  let nomor = 0;
  for (const [akunId, debit, credit] of baris) {
    nomor += 1;
    await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,$4,'Uji',$5,$6)`, [org, jurnal, akunId, nomor, debit, credit]);
  }
  const total = baris.reduce((jumlah, [, debit]) => jumlah + debit, 0);
  await db.query(`UPDATE v9.finance_journals SET total_debit=$2, total_credit=$2 WHERE id=$1`, [jurnal, total]);
  return jurnal;
};
const postingJurnal = async (jurnal) => {
  await db.query(`UPDATE v9.finance_journals SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1`, [jurnal, akun]);
  await db.query(`UPDATE v9.finance_journals SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1`, [jurnal, akunDua]);
  await db.query(`UPDATE v9.finance_journals SET status='posted', posted_by=$2, posted_at=now() WHERE id=$1`, [jurnal, akunDua]);
};

// Saldo tahun 2022: laba 300.000. Saldo tahun 2023: laba 750.000.
const j2022a = await buatJurnal("2022-05-10", [[kasId, 500000, 0], [pendapatanId, 0, 500000]]);
const j2022b = await buatJurnal("2022-08-12", [[bebanId, 200000, 0], [kasId, 0, 200000]]);
const j2023a = await buatJurnal("2023-03-15", [[kasId, 1250000, 0], [pendapatanId, 0, 1000000], [pelatihanId, 0, 250000]]);
const j2023b = await buatJurnal("2023-09-20", [[bebanId, 400000, 0], [bebanDuaId, 100000, 0], [kasId, 0, 500000]]);
for (const jurnal of [j2022a, j2022b, j2023a, j2023b]) await postingJurnal(jurnal);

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
const pembuat = { userId: akun, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:journal:write"] };
const tanpaIzin = { userId: akunDua, organizationId: org, roleKey: "member", permissions: ["finance:read"] };

const tutup = (tahun) => createFinanceYearEndClosing(form([["fiscal_year", String(tahun)]]));

// Perbaikan rantai totals jurnal (bug pra-ada): aksi pembuatan draf jurnal
// umum NYATA harus menyimpan totals lewat trigger sinkron (0100) — dulu rantai
// CTE "insert → update totals" tidak dapat bekerja dalam satu statement.
const coaUrl = moduleUrl(`export const COA = [];`);
const finance = await import(moduleUrl(read("../src/app/actions/finance.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/data/coa"), JSON.stringify(coaUrl))));
const { createFinanceJournalDraft } = finance;
globalThis.__closingStub.identity = pembuat;
const draftTujuan = await tujuan(createFinanceJournalDraft(form([
  ["journal_date", "2019-06-30"],
  ["description", "Jurnal umum uji perbaikan totals"],
  ["source_type", "manual"],
  ["lines_json", JSON.stringify([
    { line_number: 1, account_id: kasId, debit: 5000, credit: 0, memo: "Kas" },
    { line_number: 2, account_id: pendapatanId, debit: 0, credit: 5000, memo: "Pendapatan" },
  ])],
])));
assert.ok(String(draftTujuan).includes("journal-created"), `draf jurnal umum berhasil dibuat: ${draftTujuan}`);
const draftRows = (await db.query(`SELECT id, total_debit::text, total_credit::text FROM v9.finance_journals WHERE organization_id=$1 AND description='Jurnal umum uji perbaikan totals'`, [org])).rows;
assert.equal(draftRows.length, 1);
assert.equal(draftRows[0].total_debit, "5000.00", "totals tersimpan otomatis oleh trigger sinkron");
assert.equal(draftRows[0].total_credit, "5000.00");
assert.equal((await db.query(`SELECT count(*)::int AS n FROM v9.audit_events WHERE entity_id=$1 AND action='finance_journal.draft_created'`, [draftRows[0].id])).rows[0].n, 1, "audit draft_created tercatat untuk jurnal umum");
await postingJurnal(draftRows[0].id);

// Gerbang izin.
globalThis.__closingStub.identity = tanpaIzin;
assert.equal(await tujuan(tutup(2023)), "/app", "tanpa hak tulis jurnal → /app");

globalThis.__closingStub.identity = pembuat;
assert.equal(await tujuan(tutup(1999)), "/app/keuangan/pengaturan?result=closing-invalid", "tahun tidak sah");
assert.equal(await tujuan(tutup("bukan-tahun")), "/app/keuangan/pengaturan?result=closing-invalid", "tahun non-numerik");

// Akun ekuitas hilang (dicek sebelum empty; 2021 tanpa saldo). Diurutkan sebelum
// jalur bahagia karena guard 0018 melarang mengarsipkan akun yang sudah
// direferensikan jurnal penutup.
await db.query(`UPDATE v9.finance_accounts SET status='archived' WHERE id=$1`, [ekuitasId]);
assert.equal(await tujuan(tutup(2021)), "/app/keuangan/pengaturan?result=closing-account-missing", "3-1100 wajib siap");
await db.query(`UPDATE v9.finance_accounts SET status='active' WHERE id=$1`, [ekuitasId]);

// Jalur bahagia 2023: jurnal penutup draft dengan baris lengkap.
assert.equal(await tujuan(tutup(2023)), "/app/keuangan/pengaturan?result=closing-created");
const penutup2023 = (await db.query(`SELECT id, reference_no, status, source_type, source_reference, journal_date::text AS journal_date, total_debit::text, total_credit::text
  FROM v9.finance_journals WHERE organization_id=$1 AND source_type='closing'`, [org])).rows;
assert.equal(penutup2023.length, 1);
assert.equal(penutup2023[0].source_reference, "TUTUP-2023");
assert.equal(penutup2023[0].journal_date, "2023-12-31");
assert.equal(penutup2023[0].status, "draft", "jurnal penutup lahir sebagai draf untuk alur persetujuan");
assert.equal(penutup2023[0].total_debit, "1250000.00", "seimbang: Dr pendapatan 1.250.000");
assert.equal(penutup2023[0].total_credit, "1250000.00", "seimbang: Cr beban 500.000 + Cr ekuitas 750.000");
const baris2023 = (await db.query(`SELECT account_id, debit::text, credit::text FROM v9.finance_journal_lines WHERE journal_id=$1 ORDER BY line_number`, [penutup2023[0].id])).rows;
assert.equal(baris2023.length, 5, "2 pendapatan + 2 beban + 1 ekuitas");
assert.ok(baris2023.some((row) => row.account_id === pendapatanId && row.debit === "1000000.00"));
assert.ok(baris2023.some((row) => row.account_id === pelatihanId && row.debit === "250000.00"));
assert.ok(baris2023.some((row) => row.account_id === bebanId && row.credit === "400000.00"));
assert.ok(baris2023.some((row) => row.account_id === bebanDuaId && row.credit === "100000.00"));
assert.ok(baris2023.some((row) => row.account_id === ekuitasId && row.credit === "750000.00"), "laba 750.000 ke Saldo Dana Operasional");

// Setahun sekali.
assert.equal(await tujuan(tutup(2023)), "/app/keuangan/pengaturan?result=closing-exists", "penutupan kedua ditolak");

// Tahun dengan jurnal belum terposting.
const j2024 = await buatJurnal("2024-02-02", [[kasId, 100000, 0], [pendapatanId, 0, 100000]]);
assert.equal(await tujuan(tutup(2024)), "/app/keuangan/pengaturan?result=closing-journals-pending", "jurnal draf menghalangi penutupan");
await postingJurnal(j2024);

// Tahun tanpa saldo laba-rugi.
assert.equal(await tujuan(tutup(2025)), "/app/keuangan/pengaturan?result=closing-empty", "tanpa saldo pendapatan/beban");

console.log("PASS 3/4 aksi nyata: draf penutupan lengkap, setahun sekali, jurnal-pending/kosong/ekuitas ditolak");

/* ── 4. Guard & audit: konvensi TUTUP-YYYY, unik per tahun, audit, ledger ── */
await assert.rejects(
  db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, source_type, source_reference, idempotency_key, status, created_by)
    VALUES ($1,'2023-12-31','Jurnal curang','closing','TUTUP-2023','kunci-ganda','draft',$2)`, [org, akun]),
  /duplicate key|finance_journals_org_closing_ref_idx/,
  "satu jurnal penutup per tahun dijaga indeks unik",
);
await assert.rejects(
  db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, source_type, source_reference, idempotency_key, status, created_by)
    VALUES ($1,'2030-12-31','Jurnal curang','closing','PENUTUP-2030','kunci-salah','draft',$2)`, [org, akun]),
  /TUTUP-YYYY/,
  "konvensi referensi wajib TUTUP-YYYY",
);
await assert.rejects(
  db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, source_type, source_reference, idempotency_key, status, created_by)
    VALUES ($1,'2030-12-30','Jurnal curang','closing','TUTUP-2030','kunci-tanggal','draft',$2)`, [org, akun]),
  /31 December/,
  "jurnal penutup wajib bertanggal 31 Desember",
);
await assert.rejects(
  db.query(`DELETE FROM v9.finance_journals WHERE id=$1`, [penutup2023[0].id]),
  /retained permanently/,
  "jurnal tidak dapat dihapus",
);

const audit = (await db.query(`SELECT after_state FROM v9.audit_events WHERE entity_type='finance_journal' AND entity_id=$1 AND action='finance_journal.draft_created'`, [penutup2023[0].id])).rows;
assert.equal(audit.length, 1, "audit pembuatan draf jurnal penutup");
assert.equal(audit[0].after_state.fiscal_year, 2023);
assert.equal(Number(audit[0].after_state.laba_rugi_tahun), 750000, "audit mencatat laba tahun yang ditutup");

// Posting dulu TUTUP-2023 supaya aturan "periode pertama menutupi semua jurnal
// belum terposting" (0034) tidak menghalangi pembuatan periode Des-2022.
await postingJurnal(penutup2023[0].id);
assert.equal((await db.query(`SELECT status FROM v9.finance_journals WHERE id=$1`, [penutup2023[0].id])).rows[0].status, "posted", "jurnal penutup dapat diposting lewat transisi baku");

// Periode terkunci: 31 Des 2022 di periode tertutup → jurnal ditolak guard 0034.
const periode = (await db.query(`INSERT INTO v9.finance_periods(organization_id, period_code, title, date_start, date_end, status, created_by, updated_by)
  VALUES ($1,'2022-12','Desember 2022','2022-12-01','2022-12-31','open',$2,$2) RETURNING id`, [org, akun])).rows[0].id;
await db.query(`UPDATE v9.finance_periods SET status='closed', closed_by=$2, closed_at=now(), close_note='Tutup buku Desember 2022', updated_by=$2 WHERE id=$1`, [periode, akun]);
assert.equal(await tujuan(tutup(2022)), "/app/keuangan/pengaturan?result=closing-period-locked", "tanggal 31 Des harus di periode terbuka");
assert.equal((await db.query(`SELECT count(*)::int AS n FROM v9.finance_journals WHERE organization_id=$1 AND source_reference='TUTUP-2022'`, [org])).rows[0].n, 0, "gagal = tanpa jejak jurnal penutup");

const ledger = (await db.query(`SELECT name FROM v9.schema_migrations ORDER BY name`)).rows.map((row) => row.name);
assert.deepEqual(ledger, [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0025_finance_budget_planning_and_journal_link.sql",
  "0034_finance_period_locking.sql",
  "0100_finance_year_end_closing.sql",
  "0101_finance_budget_commitments_dimensions.sql",
], "ledger migrasi utuh");
console.log("PASS 4/4 guard & audit: unik per tahun, konvensi TUTUP-YYYY + 31 Des, audit laba-rugi, periode-terkunci, ledger utuh");
console.log("test-finance-year-end-closing: ALL PASS");
