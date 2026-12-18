/**
 * test-office-costs.mjs — Biaya Operasional Kantor (register beban operasional,
 * langkah 33). Menguji skema 0105 + aksi src/app/actions/finance-office-costs.ts
 * terhadap PGlite: siklus draft → booked (jurnal office_cost) / cancelled,
 * guard akun beban & aset, immutability tanpa DELETE, dan jurnal hasil booking
 * tetap mengikuti alur persetujuan dua orang (submit → approve → post).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata + aksi ── */
const db = new PGlite();
globalThis.__officeDb = db;
globalThis.__officeStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__officeDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__officeStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0100_finance_year_end_closing.sql",
  "0105_finance_office_operational_costs.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const aksi = await import(moduleUrl(read("../src/app/actions/finance-office-costs.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));

const ledger = (await db.query("SELECT name FROM v9.schema_migrations WHERE name LIKE '0105%'")).rows;
assert.equal(ledger.length, 1, "ledger 0105 tercatat");
console.log("PASS 1/4 skema 0105 termuat (register + guard + ledger)");

/* ── 2. Fikstur: organisasi, pengguna, akun beban/aset ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const pembuat = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('staf-kantor@example.test','x','active') RETURNING id")).rows[0].id;
const penyetuju = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('bendahara-kantor@example.test','x','active') RETURNING id")).rows[0].id;

const buatAkun = (code, name, type, normal) =>
  db.query("INSERT INTO v9.finance_accounts(organization_id,account_code,account_name,account_type,normal_balance,group_label,is_postable,status,created_by) VALUES($1,$2,$3,$4,$5,'Operasional',true,'active',$6) RETURNING id", [org, code, name, type, normal, pembuat]).then((r) => r.rows[0].id);
const akunListrik = await buatAkun("5-1500", "Beban Listrik, Air & Internet", "beban", "debit");
const akunAtk = await buatAkun("5-1400", "Beban Alat Tulis & Administrasi", "beban", "debit");
const akunKas = await buatAkun("1-1000", "Kas Tunai", "aset", "debit");
const akunBank = await buatAkun("1-2000", "Bank", "aset", "debit");
const akunPendapatan = await buatAkun("4-1000", "Pendapatan Iuran", "pendapatan", "credit");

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
const identity = { userId: pembuat, organizationId: org, roleKey: "staff", permissions: ["finance:read", "finance:journal:write"] };
globalThis.__officeStub.identity = identity;

/* ── 3. Draf: catat, ubah, validasi akun ── */
assert.match(
  await tujuan(aksi.createOfficeCost(form([
    ["cost_date", "2026-06-05"], ["category", "utilitas"],
    ["description", "Tagihan listrik kantor Juni"], ["amount", "450000"],
    ["account_id", akunListrik], ["paid_from_account_id", akunBank],
    ["vendor_name", "PLN"], ["note", "Kuitansi 001"],
  ]))),
  /result=cost-created/,
);
const entri = (await db.query("SELECT id::text AS id, reference_no, status FROM v9.finance_office_costs WHERE description='Tagihan listrik kantor Juni'")).rows[0];
assert.match(entri.reference_no, /^BOK-\d{4}-\d{6}$/, "referensi BOK-YYYY-NNNNNN");
assert.equal(entri.status, "draft");

assert.match(
  await tujuan(aksi.updateOfficeCost(form([
    ["cost_id", entri.id], ["cost_date", "2026-06-06"], ["category", "utilitas"],
    ["description", "Tagihan listrik kantor Juni (koreksi)"], ["amount", "475000"],
    ["account_id", akunListrik], ["paid_from_account_id", akunBank],
  ]))),
  /result=cost-updated/,
);
assert.equal((await db.query("SELECT amount::text AS a FROM v9.finance_office_costs WHERE id=$1", [entri.id])).rows[0].a, "475000.00");

assert.match(
  await tujuan(aksi.createOfficeCost(form([
    ["cost_date", "2026-06-07"], ["category", "atk"],
    ["description", "Salah akun"], ["amount", "10000"],
    ["account_id", akunPendapatan], ["paid_from_account_id", akunKas],
  ]))),
  /result=cost-account-invalid/,
  "akun pendapatan ditolak sebagai akun beban",
);
assert.match(
  await tujuan(aksi.createOfficeCost(form([
    ["cost_date", "2026-06-07"], ["category", "atk"],
    ["description", "Salah sumber dana"], ["amount", "10000"],
    ["account_id", akunAtk], ["paid_from_account_id", akunListrik],
  ]))),
  /result=cost-paid-from-invalid/,
  "akun beban ditolak sebagai sumber pembayaran",
);
console.log("PASS 2/4 draf: catat/ubah berfungsi, BOK-YYYY-NNNNNN, guard akun beban & aset");

/* ── 4. Bukukan → jurnal office_cost + immutability ── */
assert.match(await tujuan(aksi.bookOfficeCost(form([["cost_id", entri.id]]))), /result=cost-booked/);
const setelah = (await db.query("SELECT status, journal_id::text AS journal_id FROM v9.finance_office_costs WHERE id=$1", [entri.id])).rows[0];
assert.equal(setelah.status, "booked");
assert.ok(setelah.journal_id, "jurnal tertaut");

const jurnal = (await db.query("SELECT id::text AS id, reference_no, status, source_type, source_reference, total_debit::text AS total_debit FROM v9.finance_journals WHERE id=$1", [setelah.journal_id])).rows[0];
assert.equal(jurnal.status, "draft");
assert.equal(jurnal.source_type, "office_cost");
assert.equal(jurnal.source_reference, entri.reference_no);
assert.equal(jurnal.total_debit, "475000.00", "totals tersinkron oleh trigger 0100");
const baris = (await db.query("SELECT account_id::text AS account_id, debit::text AS debit, credit::text AS credit FROM v9.finance_journal_lines WHERE journal_id=$1 ORDER BY line_number", [jurnal.id])).rows;
assert.equal(baris.length, 2);
assert.equal(baris[0].account_id, akunListrik);
assert.equal(baris[0].debit, "475000.00");
assert.equal(baris[1].account_id, akunBank);
assert.equal(baris[1].credit, "475000.00");

assert.match(await tujuan(aksi.bookOfficeCost(form([["cost_id", entri.id]]))), /result=(cost-blocked|cost-immutable)/, "booking ulang ditolak");
assert.match(await tujuan(aksi.updateOfficeCost(form([
  ["cost_id", entri.id], ["cost_date", "2026-06-06"], ["category", "utilitas"],
  ["description", "Coba ubah setelah booked"], ["amount", "1"],
  ["account_id", akunListrik], ["paid_from_account_id", akunBank],
]))), /result=(cost-immutable|cost-blocked)/, "entri booked tidak bisa diubah");
assert.match(await tujuan(aksi.cancelOfficeCost(form([["cost_id", entri.id], ["cancel_note", "Tidak jadi"]]))), /result=(cost-immutable|cost-blocked)/, "entri booked tidak bisa dibatalkan");

let deleteDitolak = false;
try {
  await db.query("DELETE FROM v9.finance_office_costs WHERE id=$1", [entri.id]);
} catch {
  deleteDitolak = true;
}
assert.ok(deleteDitolak, "DELETE ditolak — register permanen");
console.log("PASS 3/4 booking: jurnal office_cost (Dr beban/Cr aset) terbentuk, entri terkunci tanpa DELETE");

/* ── 5. Pembatalan beralasan + jurnal tetap lewat alur persetujuan 2 orang ── */
assert.match(
  await tujuan(aksi.createOfficeCost(form([
    ["cost_date", "2026-06-10"], ["category", "konsumsi"],
    ["description", "Konsumsi rapat pengurus"], ["amount", "150000"],
    ["account_id", akunAtk], ["paid_from_account_id", akunKas],
  ]))),
  /result=cost-created/,
);
const draf2 = (await db.query("SELECT id::text AS id FROM v9.finance_office_costs WHERE description='Konsumsi rapat pengurus'")).rows[0].id;
assert.match(await tujuan(aksi.cancelOfficeCost(form([["cost_id", draf2], ["cancel_note", "x"]]))), /result=cost-cancel-invalid/, "alasan < 3 karakter ditolak");
assert.match(await tujuan(aksi.cancelOfficeCost(form([["cost_id", draf2], ["cancel_note", "Acara ditunda"]]))), /result=cost-cancelled/);
const batal = (await db.query("SELECT status, cancel_note, journal_id FROM v9.finance_office_costs WHERE id=$1", [draf2])).rows[0];
assert.equal(batal.status, "cancelled");
assert.equal(batal.cancel_note, "Acara ditunda");
assert.equal(batal.journal_id, null);
assert.match(await tujuan(aksi.cancelOfficeCost(form([["cost_id", draf2], ["cancel_note", "Lagi"]]))), /result=(cost-immutable|cost-blocked)/, "entri batal tidak bisa disentuh lagi");

// Alur jurnal standar atas jurnal hasil booking: submit → approve (reviewer lain) → post.
globalThis.__officeStub.identity = { userId: pembuat, organizationId: org, roleKey: "staff", permissions: ["finance:read", "finance:journal:write"] };
await db.query("UPDATE v9.finance_journals SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1", [jurnal.id, pembuat]);
await db.query("UPDATE v9.finance_journals SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1", [jurnal.id, penyetuju]);
await db.query("UPDATE v9.finance_journals SET status='posted', posted_by=$2, posted_at=now() WHERE id=$1", [jurnal.id, penyetuju]);
assert.equal((await db.query("SELECT status FROM v9.finance_journals WHERE id=$1", [jurnal.id])).rows[0].status, "posted", "jurnal booking lolos alur 2-orang");

// Guard persetujuan: jurnal booking KEDUA mencoba approve oleh pembuat sendiri → ditolak.
assert.match(
  await tujuan(aksi.createOfficeCost(form([
    ["cost_date", "2026-06-12"], ["category", "atk"],
    ["description", "Pembelian map arsip"], ["amount", "80000"],
    ["account_id", akunAtk], ["paid_from_account_id", akunKas],
  ]))),
  /result=cost-created/,
);
const draf3 = (await db.query("SELECT id::text AS id FROM v9.finance_office_costs WHERE description='Pembelian map arsip'")).rows[0].id;
assert.match(await tujuan(aksi.bookOfficeCost(form([["cost_id", draf3]]))), /result=cost-booked/);
const jurnal3 = (await db.query("SELECT journal_id::text AS journal_id FROM v9.finance_office_costs WHERE id=$1", [draf3])).rows[0].journal_id;

let approveSendiriDitolak = false;
try {
  await db.query("UPDATE v9.finance_journals SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1", [jurnal3, pembuat]);
  await db.query("UPDATE v9.finance_journals SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1", [jurnal3, pembuat]);
} catch (error) {
  approveSendiriDitolak = true;
  assert.match(String(error && error.message), /separate authorized reviewer/, "guard persetujuan 0017 yang menolak");
}
assert.ok(approveSendiriDitolak, "guard persetujuan 0017 tetap berlaku untuk jurnal office_cost");
console.log("PASS 3b/4 pembatalan beralasan + jurnal booking lolos alur submit/approve/post dua orang");

/* ── 6. Asersi kawat ── */
const aksiSrc = read("../src/app/actions/finance-office-costs.ts");
assert.ok(aksiSrc.startsWith('"use server";') || aksiSrc.startsWith("'use server';"), '"use server" baris 1');

const page = read("../src/app/app/(area)/keuangan/biaya-kantor/page.tsx");
assert.match(page, /createOfficeCost/, "halaman memakai aksi catat");
assert.match(page, /bookOfficeCost/, "halaman memakai aksi bukukan");
assert.match(page, /requireIdentity\("finance:read"\)/, "halaman dijaga izin finance:read");
assert.match(read("../src/config/apps.ts"), /\/app\/keuangan\/biaya-kantor/, "nav keuangan memuat Biaya Kantor");
console.log("PASS 4/4 kawat: aksi use-server, halaman register, nav keuangan terhubung");
