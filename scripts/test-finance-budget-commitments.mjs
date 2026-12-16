/**
 * test-finance-budget-commitments.mjs — Anggaran yang disahkan, komitmen
 * belanja, serta dimensi program/sumber dana pada jurnal (migrasi 0101).
 * Skema NYATA (PGlite, rantai 0001+0009+0017+0018+0019+0025+0026+0034+0101),
 * server action NYATA (createFinanceBudgetCommitment, settleFinanceBudgetCommitment,
 * releaseFinanceBudgetCommitment), dan guard DB: jurnal hanya boleh menautkan
 * anggaran berstatus approved, ketersediaan baris = plafon − realisasi terposting
 * − komitmen terbuka, komitmen immutable + tanpa DELETE, tutup anggaran ditolak
 * selama masih ada komitmen terbuka, dan setiap perubahan anggaran tercatat di
 * v9.finance_budget_revisions.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata 0101 ── */
const db = new PGlite();
globalThis.__commitDb = db;
globalThis.__commitStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__commitDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__commitStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const cryptoUrl = moduleUrl(`export function randomUUID(){return globalThis.__crypto.randomUUID();}`);
globalThis.__crypto = { randomUUID: () => crypto.randomUUID() };

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0025_finance_budget_planning_and_journal_link.sql",
  "0026_finance_budget_pending_journal_close_guard.sql",
  "0034_finance_period_locking.sql",
  "0101_finance_budget_commitments_dimensions.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const tabel = (nama) => db.query("SELECT to_regclass($1) AS t", [nama]);
assert.ok((await tabel("v9.finance_budget_commitments")).rows[0].t, "tabel komitmen wajib ada");
assert.ok((await tabel("v9.finance_budget_revisions")).rows[0].t, "tabel riwayat revisi wajib ada");
const uniqueProgram = (await db.query(`SELECT indexdef FROM pg_indexes WHERE indexname='field_programs_id_organization_id_key'`)).rows;
assert.equal(uniqueProgram.length, 1, "UNIQUE (id, organization_id) pada field_programs wajib ada untuk FK komposit");
const refIdx = (await db.query(`SELECT indexdef FROM pg_indexes WHERE indexname='finance_budget_commitments_org_ref_key'`)).rows;
assert.equal(refIdx.length, 1, "satu referensi komitmen per organisasi");
for (const trigger of ["finance_journal_budget_link_guard", "finance_budget_commitment_guard", "finance_budget_commitment_availability", "finance_budget_revision_header", "finance_budget_revision_lines"]) {
  const rows = (await db.query("SELECT tgname FROM pg_trigger WHERE tgname=$1", [trigger])).rows;
  assert.ok(rows.length >= 1, `trigger ${trigger} wajib terpasang`);
}
for (const fungsi of ["v9.protect_finance_budget_commitment", "v9.check_finance_budget_commitment_availability", "v9.validate_finance_journal_budget_link", "v9.record_finance_budget_revision"]) {
  const rows = (await db.query("SELECT to_regprocedure($1) AS f", [`${fungsi}()`])).rows;
  assert.ok(rows[0].f, `fungsi ${fungsi} wajib ada`);
}
console.log("PASS 1/5 skema 0101: komitmen + revisi, UNIQUE program komposit, empat trigger guard");

/* ── 2. Fixture: organisasi, akun, program, anggaran approved ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Komitmen') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-komitmen@contoh.test','x') RETURNING id", [orang])).rows[0].id;
const orangDua = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Pemeriksa Anggaran') RETURNING id")).rows[0].id;
const akunDua = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'pemeriksa-anggaran@contoh.test','x') RETURNING id", [orangDua])).rows[0].id;

const kasId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'1-1000','Kas Tunai','aset','debit','Kas & Setara Kas','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const bebanId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'5-1100','Beban Saprodi & Benih','beban','debit','Beban Program','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const bebanDuaId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'5-1200','Beban Pelatihan','beban','debit','Beban Program','active',$2) RETURNING id`, [org, akun])).rows[0].id;

const programFieldKey = (await db.query("SELECT field_key FROM v9.field_applications WHERE organization_id=$1 LIMIT 1", [org])).rows[0].field_key;
const programId = (await db.query(`INSERT INTO v9.field_programs(organization_id, field_key, title, reference_no, status, created_by)
  VALUES ($1,$2,'Program Padi Sejahtera','PRG-2026-0001','active',$3) RETURNING id`, [org, programFieldKey, akun])).rows[0].id;

// Anggaran disetujui (jalur trigger revisi: created → submitted → approved).
const budgetDraft = (await db.query(`INSERT INTO v9.finance_budgets(organization_id, budget_code, title, fiscal_year, period_start, period_end, funding_source, status, created_by)
  VALUES ($1,'BG-2026-01','Anggaran Program Padi',2026,'2026-01-01','2026-12-31','Iuran anggota','draft',$2) RETURNING id`, [org, akun])).rows[0].id;
const lineId = (await db.query(`INSERT INTO v9.finance_budget_lines(organization_id, budget_id, line_number, account_id, description, planned_amount)
  VALUES ($1,$2,1,$3,'Benih & pupuk',1000000) RETURNING id`, [org, budgetDraft, bebanId])).rows[0].id;
await db.query(`UPDATE v9.finance_budgets SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1`, [budgetDraft, akun]);
await db.query(`UPDATE v9.finance_budgets SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1`, [budgetDraft, akunDua]);

const budgetDraftId = (await db.query(`INSERT INTO v9.finance_budgets(organization_id, budget_code, title, fiscal_year, period_start, period_end, status, created_by)
  VALUES ($1,'BG-2026-02','Anggaran Draf',2026,'2026-01-01','2026-12-31','draft',$2) RETURNING id`, [org, akun])).rows[0].id;
const lineDraftId = (await db.query(`INSERT INTO v9.finance_budget_lines(organization_id, budget_id, line_number, account_id, description, planned_amount)
  VALUES ($1,$2,1,$3,'Pelatihan',500000) RETURNING id`, [org, budgetDraftId, bebanDuaId])).rows[0].id;

// Realisasi terposting 200.000 pada baris anggaran (jurnal menautkan anggaran).
const jurnalRealisasi = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type, budget_id, program_id, funding_source)
  VALUES ($1,'2026-03-10','Pembelian pupuk','kunci-realisasi','draft',$2,'purchase',$3,$4,'Hibah') RETURNING id`, [org, akun, budgetDraft, programId])).rows[0].id;
await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'Pupuk',200000,0)`, [org, jurnalRealisasi, bebanId]);
await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'Kas',0,200000)`, [org, jurnalRealisasi, kasId]);
await db.query(`UPDATE v9.finance_journals SET total_debit=200000, total_credit=200000 WHERE id=$1`, [jurnalRealisasi]);
for (const [status, kolom] of [["submitted", "submitted_by"], ["approved", "approved_by"], ["posted", "posted_by"]]) {
  await db.query(`UPDATE v9.finance_journals SET status='${status}', ${kolom}=$2, ${status}_at=now() WHERE id=$1`, [jurnalRealisasi, akunDua]);
}
console.log("PASS 2/5 fixture: anggaran approved + draf, realisasi terposting 200.000, jurnal berdimensi program/sumber dana");

/* ── 3. Guard DB: dimensi jurnal + budget wajib approved ── */
await assert.rejects(
  () => db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type, program_id)
    VALUES ($1,'2026-04-01','Program tidak ada','kunci-bad-program','draft',$2,'manual','00000000-0000-4000-8000-000000000000')`, [org, akun]),
  /field_programs|foreign key/i,
  "program_id yang tidak ada wajib ditolak FK komposit",
);
await assert.rejects(
  () => db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type, funding_source)
    VALUES ($1,'2026-04-01','Sumber dana panjang','kunci-bad-funding','draft',$2,'manual',$3)`, [org, akun, "x".repeat(161)]),
  /funding_source|check/i,
  "funding_source lebih dari 160 karakter wajib ditolak CHECK",
);
await assert.rejects(
  () => db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type, budget_id)
    VALUES ($1,'2026-04-01','Jurnal anggaran draf','kunci-budget-draft','draft',$2,'manual',$3)`, [org, akun, budgetDraftId]),
  /approved finance budget/i,
  "jurnal hanya boleh menautkan anggaran berstatus approved (INSERT)",
);
await assert.rejects(
  () => db.query(`UPDATE v9.finance_journals SET budget_id=$2 WHERE id=$1`, [jurnalRealisasi, budgetDraftId]),
  /approved finance budget/i,
  "guard yang sama berlaku saat budget_id diubah",
);
const dimensi = (await db.query(`SELECT program_id::text AS program_id, funding_source FROM v9.finance_journals WHERE id=$1`, [jurnalRealisasi])).rows[0];
assert.equal(dimensi.program_id, programId, "dimensi program tersimpan pada jurnal");
assert.equal(dimensi.funding_source, "Hibah", "dimensi sumber dana tersimpan pada jurnal");
console.log("PASS 3/5 guard DB: dimensi program/sumber dana valid, jurnal ditautkan hanya ke anggaran approved");

/* ── 4. Aksi komitmen nyata: create → melebihi → settle → release ── */
const actions = await import(moduleUrl(read("../src/app/actions/finance-budget-commitments.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("node:crypto"), JSON.stringify(cryptoUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));
const { createFinanceBudgetCommitment, settleFinanceBudgetCommitment, releaseFinanceBudgetCommitment } = actions;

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

const pembuat = { userId: akun, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:budget:write"] };
globalThis.__commitStub.identity = pembuat;

// Tidak eligible: anggaran draf.
assert.match(await tujuan(createFinanceBudgetCommitment(form([
  ["budget_id", budgetDraftId], ["budget_line_id", lineDraftId], ["account_id", bebanDuaId],
  ["description", "Komitmen pada anggaran draf"], ["amount", "100000"],
]))), /commitment-budget-not-approved/, "komitmen pada anggaran draf wajib ditolak");

// Tidak cocok: baris anggaran bukan milik anggaran yang dituju.
assert.match(await tujuan(createFinanceBudgetCommitment(form([
  ["budget_id", budgetDraft], ["budget_line_id", lineDraftId], ["account_id", bebanDuaId],
  ["description", "Baris tidak cocok"], ["amount", "100000"],
]))), /commitment-line-mismatch/, "baris komitmen wajib milik anggaran yang sama");

// Komitmen pertama 500.000 (tersedia 800.000 = 1.000.000 − 200.000).
const urlBuat = await tujuan(createFinanceBudgetCommitment(form([
  ["budget_id", budgetDraft], ["budget_line_id", lineId], ["account_id", bebanId],
  ["description", "Pengadaan pupuk tahap 1"], ["amount", "500000"],
])));
assert.match(urlBuat, /commitment-created/, "komitmen valid wajib tercatat");
const komitmenSatu = (await db.query(`SELECT reference_no, amount::text AS amount, status FROM v9.finance_budget_commitments WHERE budget_id=$1 ORDER BY created_at`, [budgetDraft])).rows;
assert.equal(komitmenSatu.length, 1);
assert.match(komitmenSatu[0].reference_no, /^KMT-\d{4}-\d{6}$/, "referensi komitmen memakai pola KMT-YYYY-NNNNNN");

// Melebihi ketersediaan: sisa 300.000, coba 400.000.
assert.match(await tujuan(createFinanceBudgetCommitment(form([
  ["budget_id", budgetDraft], ["budget_line_id", lineId], ["account_id", bebanId],
  ["description", "Melebihi ketersediaan"], ["amount", "400000"],
]))), /commitment-exceeds/, "komitmen di atas ketersediaan wajib ditolak");

// Komitmen kedua 300.000 (pas dengan sisa).
assert.match(await tujuan(createFinanceBudgetCommitment(form([
  ["budget_id", budgetDraft], ["budget_line_id", lineId], ["account_id", bebanId],
  ["description", "Pengadaan pupuk tahap 2"], ["amount", "300000"],
]))), /commitment-created/, "komitmen kedua dalam batas ketersediaan wajib tercatat");
const baris = (await db.query(`SELECT planned_amount, (SELECT COALESCE(sum(amount),0) FROM v9.finance_budget_commitments WHERE budget_line_id=$1 AND status='open') AS komitmen FROM v9.finance_budget_lines WHERE id=$1`, [lineId])).rows[0];
assert.equal(Number(baris.komitmen), 800000, "komitmen terbuka terakumulasi per baris");
console.log("PASS 4/5 aksi komitmen: ditolak saat draf/tidak cocok/melebihi, referensi KMT-YYYY-NNNNNN, akumulasi per baris");

/* ── 5. Settle, release, immutability, guard tutup, revisi ── */
const [komitmenA, komitmenB] = (await db.query(`SELECT id::text AS id FROM v9.finance_budget_commitments WHERE budget_id=$1 ORDER BY created_at`, [budgetDraft])).rows.map((row) => row.id);

// Jurnal penyelesaian wajib terposting + menautkan anggaran yang sama.
const jurnalDraft = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type, budget_id)
  VALUES ($1,'2026-05-01','Jurnal belum terposting','kunci-draft-settle','draft',$2,'manual',$3) RETURNING id`, [org, akun, budgetDraft])).rows[0].id;
assert.match(await tujuan(settleFinanceBudgetCommitment(form([
  ["commitment_id", komitmenA], ["journal_id", jurnalDraft],
]))), /commitment-journal-not-posted/, "jurnal belum terposting wajib ditolak");
const jurnalLain = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type)
  VALUES ($1,'2026-05-02','Jurnal tanpa anggaran','kunci-jurnal-lain','draft',$2,'manual') RETURNING id`, [org, akun])).rows[0].id;
await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'Beban',10000,0)`, [org, jurnalLain, bebanDuaId]);
await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'Kas',0,10000)`, [org, jurnalLain, kasId]);
await db.query(`UPDATE v9.finance_journals SET total_debit=10000, total_credit=10000 WHERE id=$1`, [jurnalLain]);
for (const [status, kolom] of [["submitted", "submitted_by"], ["approved", "approved_by"], ["posted", "posted_by"]]) {
  await db.query(`UPDATE v9.finance_journals SET status='${status}', ${kolom}=$2, ${status}_at=now() WHERE id=$1`, [jurnalLain, akunDua]);
}
assert.match(await tujuan(settleFinanceBudgetCommitment(form([
  ["commitment_id", komitmenA], ["journal_id", jurnalLain],
]))), /commitment-journal-mismatch/, "jurnal dari anggaran berbeda wajib ditolak");
assert.match(await tujuan(settleFinanceBudgetCommitment(form([
  ["commitment_id", komitmenA], ["journal_id", jurnalRealisasi],
]))), /commitment-settled/, "komitmen wajib dapat diselesaikan dengan jurnal terposting yang tepat");
assert.match(await tujuan(settleFinanceBudgetCommitment(form([
  ["commitment_id", komitmenA], ["journal_id", jurnalRealisasi],
]))), /commitment-not-eligible/, "komitmen yang sudah berstatus bukan open wajib ditolak");

// Release dengan alasan.
assert.match(await tujuan(releaseFinanceBudgetCommitment(form([
  ["commitment_id", komitmenB], ["release_note", ""],
]))), /commitment-release-invalid|commitment-not-eligible|commitment-invalid/, "pembebasan tanpa alasan wajib ditolak");
assert.match(await tujuan(releaseFinanceBudgetCommitment(form([
  ["commitment_id", komitmenB], ["release_note", "Rencana dibatalkan"],
]))), /commitment-released/, "komitmen wajib dapat dibebaskan dengan alasan");

// Immutability + tanpa DELETE.
await assert.rejects(
  () => db.query(`UPDATE v9.finance_budget_commitments SET amount=1 WHERE id=$1`, [komitmenA]),
  /immutable/i,
  "isi komitmen wajib immutable",
);
await assert.rejects(
  () => db.query(`DELETE FROM v9.finance_budget_commitments WHERE id=$1`, [komitmenA]),
  /retained for audit|release a commitment/i,
  "komitmen tidak boleh dihapus",
);

// Guard tutup anggaran: blok selama ada komitmen open; izinkan setelah bersih.
// Lepas dulu jurnal draf uji agar blokade jurnal tak terposting tidak menyelimuti.
await db.query(`UPDATE v9.finance_journals SET budget_id=NULL WHERE id=$1`, [jurnalDraft]);
const komitmenC = await tujuan(createFinanceBudgetCommitment(form([
  ["budget_id", budgetDraft], ["budget_line_id", lineId], ["account_id", bebanId],
  ["description", "Komitmen pengunci"], ["amount", "100000"],
])));
assert.match(komitmenC, /commitment-created/);
await assert.rejects(
  () => db.query(`UPDATE v9.finance_budgets SET status='closed', closed_by=$2, closed_at=now() WHERE id=$1`, [budgetDraft, akunDua]),
  /open spending commitments/i,
  "tutup anggaran wajib ditolak selama ada komitmen terbuka",
);
const komitmenTerkunci = (await db.query(`SELECT id::text AS id FROM v9.finance_budget_commitments WHERE budget_id=$1 AND status='open'`, [budgetDraft])).rows[0].id;
assert.match(await tujuan(releaseFinanceBudgetCommitment(form([
  ["commitment_id", komitmenTerkunci], ["release_note", "Tahun anggaran berakhir"],
]))), /commitment-released/);
await db.query(`UPDATE v9.finance_budgets SET status='closed', closed_by=$2, closed_at=now() WHERE id=$1`, [budgetDraft, akunDua]);

// Riwayat revisi: created, lines_changed, submitted, approved, closed.
const revisi = (await db.query(`SELECT change_kind FROM v9.finance_budget_revisions WHERE budget_id=$1 ORDER BY revision_no`, [budgetDraft])).rows.map((row) => row.change_kind);
for (const kind of ["created", "lines_changed", "submitted", "approved", "closed"]) {
  assert.ok(revisi.includes(kind), `riwayat revisi wajib mencatat '${kind}' (dapat: ${revisi.join(", ")})`);
}
console.log("PASS 5/5 settle/release, immutability tanpa DELETE, guard tutup anggaran, riwayat revisi lengkap");
