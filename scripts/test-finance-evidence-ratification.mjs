/**
 * test-finance-evidence-ratification.mjs — Alur lampiran bukti transaksi &
 * persetujuan laporan keuangan formal (migrasi 0102). Skema NYATA (PGlite,
 * rantai 0001+0017+0018+0019+0043+0102), server action NYATA
 * (attachFinanceJournalEvidence, removeFinanceJournalEvidence,
 * configureFinanceReportSigners, createFinanceReportRatification,
 * signFinanceReportRatification, cancelFinanceReportRatification), dan guard
 * DB: bukti immutable + beku setelah posting, snapshot laporan immutable,
 * tanda tangan permanen + hanya saat terkumpul, penandatangan = konfigurasi
 * pengurus (Bab 28 — aplikasi tidak mengarang kebijakan).
 */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata 0102 ── */
const db = new PGlite();
globalThis.__evidenceDb = db;
globalThis.__evidenceStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__evidenceDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(a, b){const permission = b === undefined ? a : b;const f=globalThis.__evidenceStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const cloudinaryUrl = moduleUrl(`export const MAX_FILE_BYTES = 3145728;
export function isAllowedFile(file){ return file.size > 0; }
export async function verifyFileSignature(file){ return Buffer.from(await file.arrayBuffer()); }
export function sha256Hex(value){ return require('node:crypto').createHash('sha256').update(value).digest('hex'); }
export async function uploadCloudinaryAsset(input){ return { asset_id: 'test-'+input.assetId, public_id: 'pub-'+input.assetId, resource_type: 'raw', version: 1, format: null }; }
export async function storeFileBlob(){}`.replace("require('node:crypto')", "globalThis.__hash"));

globalThis.__hash = { createHash: (algo) => createHash(algo) };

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
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const tabel = (nama) => db.query("SELECT to_regclass($1) AS t", [nama]);
for (const table of ["v9.finance_journal_evidence", "v9.finance_report_signers", "v9.finance_report_ratifications", "v9.finance_report_signatures"]) {
  assert.ok((await tabel(table)).rows[0].t, `tabel ${table} wajib ada`);
}
for (const trigger of ["finance_journal_evidence_guard", "finance_report_ratification_guard", "finance_report_signature_guard"]) {
  const rows = (await db.query("SELECT tgname FROM pg_trigger WHERE tgname=$1", [trigger])).rows;
  assert.equal(rows.length, 1, `trigger ${trigger} wajib terpasang`);
}
const refIdx = (await db.query(`SELECT indexdef FROM pg_indexes WHERE indexname='finance_report_ratifications_reference_no_key'`)).rows;
assert.equal(refIdx.length, 1, "satu referensi LPJ global");
console.log("PASS 1/5 skema 0102: bukti jurnal + signers + ratifikasi + tanda tangan, tiga trigger guard");

/* ── 2. Fixture: organisasi, akun, jurnal ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Bukti') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-bukti@contoh.test','x') RETURNING id", [orang])).rows[0].id;
const orangDua = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Ketua Penandatangan') RETURNING id")).rows[0].id;
const akunDua = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'ketua-ttd@contoh.test','x') RETURNING id", [orangDua])).rows[0].id;
const orangTiga = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Penasihat') RETURNING id")).rows[0].id;
const akunTiga = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'penasihat-ttd@contoh.test','x') RETURNING id", [orangTiga])).rows[0].id;

const kasId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'1-1000','Kas Tunai','aset','debit','Kas & Setara Kas','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const pendapatanId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'4-1000','Pendapatan Iuran','pendapatan','credit','Pendapatan Usaha','active',$2) RETURNING id`, [org, akun])).rows[0].id;

const jurnalId = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type)
  VALUES ($1,'2026-06-15','Penerimaan iuran Juni','kunci-bukti-1','draft',$2,'manual') RETURNING id`, [org, akun])).rows[0].id;
await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'Kas',500000,0)`, [org, jurnalId, kasId]);
await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'Iuran',0,500000)`, [org, jurnalId, pendapatanId]);
await db.query(`UPDATE v9.finance_journals SET total_debit=500000, total_credit=500000 WHERE id=$1`, [jurnalId]);
console.log("PASS 2/5 fixture: organisasi, tiga calon penandatangan, akun, jurnal draf seimbang");

/* ── 3. Aksi bukti transaksi: tautan + berkas + lepas + beku setelah posting ── */
const actions = await import(moduleUrl(read("../src/app/actions/finance-evidence.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/cloudinary-files"), JSON.stringify(cloudinaryUrl))));
const { attachFinanceJournalEvidence, removeFinanceJournalEvidence } = actions;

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

const pembuat = { userId: akun, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:journal:write", "finance:journal:approve", "finance:period:close"] };
globalThis.__evidenceStub.identity = pembuat;

assert.match(await tujuan(attachFinanceJournalEvidence(form([
  ["journal_id", jurnalId], ["mode", "link"], ["label", "Bukti transfer bank"],
  ["external_url", "bukan-url"],
]))), /evidence-invalid/, "tautan non-https wajib ditolak");

assert.match(await tujuan(attachFinanceJournalEvidence(form([
  ["journal_id", jurnalId], ["mode", "link"], ["label", "Bukti transfer bank"],
  ["external_url", "https://drive.example.com/bukti-1"],
]))), /evidence-attached/, "tautan bukti wajib terlampir");

const berkas = new File([Buffer.from("%PDF-1.4 uji bukti")], "bukti.pdf", { type: "application/pdf" });
const formBerkas = new FormData();
formBerkas.set("journal_id", jurnalId);
formBerkas.set("mode", "file");
formBerkas.set("label", "Scan kuitansi iuran");
formBerkas.set("file", berkas);
assert.match(await tujuan(attachFinanceJournalEvidence(formBerkas)), /evidence-attached/, "berkas bukti wajib terlampir");

const bukti = (await db.query(`SELECT id::text AS id, file_asset_id::text AS file_asset_id, external_url FROM v9.finance_journal_evidence WHERE journal_id=$1 ORDER BY created_at`, [jurnalId])).rows;
assert.equal(bukti.length, 2);
assert.equal(bukti[0].external_url, "https://drive.example.com/bukti-1");
assert.ok(bukti[1].file_asset_id, "berkas tersimpan sebagai file_asset");

await assert.rejects(
  () => db.query(`UPDATE v9.finance_journal_evidence SET label='ubah' WHERE id=$1`, [bukti[0].id]),
  /immutable/i,
  "bukti tidak dapat diubah",
);

assert.match(await tujuan(removeFinanceJournalEvidence(form([["evidence_id", bukti[0].id]]))), /evidence-removed/, "bukti dapat dilepas selama jurnal belum terposting");
assert.equal((await db.query(`SELECT count(*)::int AS n FROM v9.finance_journal_evidence WHERE journal_id=$1`, [jurnalId])).rows[0].n, 1);

// Posting jurnal → bukti beku.
for (const [status, kolom] of [["submitted", "submitted_by"], ["approved", "approved_by"], ["posted", "posted_by"]]) {
  await db.query(`UPDATE v9.finance_journals SET status='${status}', ${kolom}=$2, ${status}_at=now() WHERE id=$1`, [jurnalId, akunDua]);
}
assert.match(await tujuan(attachFinanceJournalEvidence(form([
  ["journal_id", jurnalId], ["mode", "link"], ["label", "Terlambat"], ["external_url", "https://x.example.com/1"],
]))), /evidence-journal-posted/, "bukti baru ditolak setelah posting");
assert.match(await tujuan(removeFinanceJournalEvidence(form([["evidence_id", bukti[1].id]]))), /evidence-journal-posted/, "bukti tidak dapat dilepas setelah posting");
console.log("PASS 3/5 aksi bukti: tautan+berkas terlampir, immutable, beku setelah posting");

/* ── 4. Konfigurasi penandatangan (Bab 28) + pengesahan laporan ── */
const ratif = await import(moduleUrl(read("../src/app/actions/finance-report-ratification.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));
const { configureFinanceReportSigners, createFinanceReportRatification, signFinanceReportRatification, cancelFinanceReportRatification } = ratif;

// Belum ada penandatangan → pengajuan ditolak.
assert.match(await tujuan(createFinanceReportRatification(form([
  ["title", "Laporan Keuangan Juni 2026"], ["date_start", "2026-06-01"], ["date_end", "2026-06-30"],
]))), /report-no-signers/, "tanpa konfigurasi penandatangan, pengesahan tidak tersedia (Bab 28)");

assert.match(await tujuan(configureFinanceReportSigners(form([
  ["role_label_1", "Ketua"], ["signer_user_id_1", akunDua],
  ["role_label_2", "Bendahara"], ["signer_user_id_2", akun],
]))), /signer-config-saved/, "konfigurasi penandatangan tersimpan");
assert.equal((await db.query(`SELECT count(*)::int AS n FROM v9.finance_report_signers WHERE organization_id=$1`, [org])).rows[0].n, 2);

assert.match(await tujuan(createFinanceReportRatification(form([
  ["title", "Laporan Keuangan Juni 2026"], ["date_start", "2026-06-01"], ["date_end", "2026-06-30"],
]))), /report-submitted/, "laporan diajukan dengan snapshot");
const lpj = (await db.query(`SELECT id::text AS id, reference_no, snapshot, status FROM v9.finance_report_ratifications WHERE organization_id=$1`, [org])).rows[0];
assert.match(lpj.reference_no, /^LPJ-\d{4}-\d{6}$/, "referensi LPJ-YYYY-NNNNNN");
assert.ok(lpj.snapshot && lpj.snapshot.summary, "snapshot angka laporan terbekukan");
assert.equal(lpj.status, "collecting");

// Bukan penandatangan kursi → ditolak.
const bukanSigner = { userId: akunTiga, organizationId: org, roleKey: "advisor", permissions: ["finance:read"] };
globalThis.__evidenceStub.identity = bukanSigner;
assert.match(await tujuan(signFinanceReportRatification(form([["ratification_id", lpj.id], ["position", "1"]]))), /report-not-signer/, "hanya penandatangan kursi yang boleh menandatangani");

// Kursi 1 (Ketua) menandatangani → parsial; kursi 2 (Bendahara) → sah.
globalThis.__evidenceStub.identity = { userId: akunDua, organizationId: org, roleKey: "chair", permissions: ["finance:read"] };
assert.match(await tujuan(signFinanceReportRatification(form([["ratification_id", lpj.id], ["position", "1"]]))), /report-signed/, "tanda tangan pertama terkumpul");
globalThis.__evidenceStub.identity = pembuat;
assert.match(await tujuan(signFinanceReportRatification(form([["ratification_id", lpj.id], ["position", "2"]]))), /report-ratified/, "tanda tangan terakhir menetapkan status sah");
assert.equal((await db.query(`SELECT status FROM v9.finance_report_ratifications WHERE id=$1`, [lpj.id])).rows[0].status, "ratified");

await assert.rejects(
  () => db.query(`UPDATE v9.finance_report_signatures SET signer_user_id=$2 WHERE ratification_id=$1`, [lpj.id, akunTiga]),
  /permanent/i,
  "tanda tangan permanen",
);
await assert.rejects(
  () => db.query(`UPDATE v9.finance_report_ratifications SET title='ubah' WHERE id=$1`, [lpj.id]),
  /immutable/i,
  "snapshot laporan tidak dapat diubah",
);
console.log("PASS 4/5 konfigurasi Bab 28 + LPJ: snapshot beku, kursi menandatangani, kumpul = sah, immutable");

/* ── 5. Pembatalan + guard status tanda tangan ── */
assert.match(await tujuan(createFinanceReportRatification(form([
  ["title", "Laporan Keuangan Juli 2026"], ["date_start", "2026-07-01"], ["date_end", "2026-07-31"],
]))), /report-submitted/);
const lpjDua = (await db.query(`SELECT id::text AS id FROM v9.finance_report_ratifications WHERE title='Laporan Keuangan Juli 2026'`)).rows[0];
globalThis.__evidenceStub.identity = { userId: akunDua, organizationId: org, roleKey: "chair", permissions: ["finance:read"] };
assert.match(await tujuan(signFinanceReportRatification(form([["ratification_id", lpjDua.id], ["position", "1"]]))), /report-signed/);
globalThis.__evidenceStub.identity = pembuat;
assert.match(await tujuan(cancelFinanceReportRatification(form([["ratification_id", lpjDua.id], ["cancel_note", ""]]))), /report-invalid/, "pembatalan tanpa alasan ditolak");
assert.match(await tujuan(cancelFinanceReportRatification(form([["ratification_id", lpjDua.id], ["cancel_note", "Perlu koreksi data"]]))), /report-cancelled/, "pengajuan dapat dibatalkan dengan alasan");
assert.equal((await db.query(`SELECT status FROM v9.finance_report_ratifications WHERE id=$1`, [lpjDua.id])).rows[0].status, "cancelled");
await assert.rejects(
  () => db.query(`INSERT INTO v9.finance_report_signatures(organization_id, ratification_id, position, role_label, signer_user_id) VALUES ($1,$2,2,'Bendahara',$3)`, [org, lpjDua.id, akun]),
  /only be collected while/i,
  "tanda tangan tidak dapat ditambahkan setelah batal/sah",
);
const audit = (await db.query(`SELECT action FROM v9.audit_events WHERE organization_id=$1 ORDER BY occurred_at`, [org])).rows.map((row) => row.action);
for (const action of ["finance_journal_evidence.attached", "finance_report_signer.configured", "finance_report_ratification.submitted", "finance_report_signature.signed", "finance_report_ratification.ratified", "finance_report_ratification.cancelled"]) {
  assert.ok(audit.includes(action), `audit wajib mencatat ${action}`);
}
console.log("PASS 5/5 pembatalan beralasan, guard status tanda tangan, jejak audit lengkap");
