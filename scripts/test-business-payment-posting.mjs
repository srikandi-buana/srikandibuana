/**
 * test-business-payment-posting.mjs — Posting jurnal penjualan POS otomatis
 * setelah pembayaran disahkan (migrasi 0099): logika murni validasi
 * persetujuan pembayaran + pemetaan pesan galat, plus server action NYATA
 * (sahkanPembayaranPos) yang memanggil fungsi domain
 * v9.post_business_order_payment_sale_journal terhadap PostgreSQL (PGlite)
 * dengan migrasi nyata 0001+0009+0015+0016+0017+0018+0019+0031+0032+0033+
 * 0098+0099. Jurnal yang dibuat: debit register kas/bank, kredit pendapatan
 * penjualan (4-1000), sebesar nilai kuitansi PERSIS (kontrak penautan 0031).
 * Pemisahan tugas dipertahankan: pengesah ≠ penerima uang.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Lib murni: validasi persetujuan + pemetaan pesan galat ── */
const lib = await import(moduleUrl(read("../src/lib/payment-posting.ts")));
const { validasiPersetujuanPembayaran, pesanGalatPosting } = lib;

const dasarKonteks = {
  amount: 1000000,
  approvedAt: null,
  financeJournalId: null,
  catatan: [],
  sengketaTerbuka: false,
  penerimaId: "kasir-1",
  pengesahId: "bendahara-1",
};
assert.equal(validasiPersetujuanPembayaran(dasarKonteks).kode, "ok");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, amount: 100.005 }).kode, "invalid", "3 desimal ditolak");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, amount: 0 }).kode, "invalid");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, approvedAt: "2026-12-16" }).kode, "stale");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, financeJournalId: "jurnal-1" }).kode, "linked", "kuitansi terautkan tidak dapat diposting ulang");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, catatan: [{ kind: "pengembalian_dana", amount: 250000, status: "tercatat" }] }).kode, "ok", "pengembalian dana tidak menghalangi pengesahan (koreksi lewat jurnal)");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, catatan: [{ kind: "pembalikan_penerimaan", amount: 1000000, status: "tercatat" }] }).kode, "reversed");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, catatan: [{ kind: "pembalikan_penerimaan", amount: 1000000, status: "dibatalkan" }] }).kode, "ok", "catatan dibatalkan tidak menghalangi");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, sengketaTerbuka: true }).kode, "disputed");
assert.equal(validasiPersetujuanPembayaran({ ...dasarKonteks, pengesahId: "kasir-1" }).kode, "reviewer", "penerima uang tidak boleh mengesahkan sendiri");

assert.equal(pesanGalatPosting("Payment receipt not found."), "invalid");
assert.equal(pesanGalatPosting("Payment is already approved."), "stale");
assert.equal(pesanGalatPosting("Payment already has a linked journal."), "linked");
assert.equal(pesanGalatPosting("A sale journal for this receipt already exists."), "journal-exists");
assert.equal(pesanGalatPosting("Approval requires a second reviewer."), "reviewer");
assert.equal(pesanGalatPosting("A payment with an open dispute cannot be posted."), "disputed");
assert.equal(pesanGalatPosting("A fully reversed receipt cannot be posted."), "reversed");
assert.equal(pesanGalatPosting("Journal lines can only change inside an open finance period."), "blocked");
console.log("PASS 1/4 lib murni: validasi persetujuan pembayaran + pemetaan pesan galat");

/* ── 2. Skema nyata 0001+0009+0015+0016+0017+0018+0019+0031+0032+0033+0098+0099 ── */
const db = new PGlite();
globalThis.__postDb = db;
globalThis.__postStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__postDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__postStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const libUrl = moduleUrl(read("../src/lib/payment-posting.ts"));

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0015_business_catalog_inventory.sql",
  "0016_business_sales_orders.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0031_business_order_payment_receipts.sql",
  "0032_business_order_payment_idempotency.sql",
  "0033_business_order_payment_concurrency_guard.sql",
  "0098_business_order_payment_returns.sql",
  "0099_business_order_payment_posting.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const actions = await import(moduleUrl(read("../src/app/actions/business-payment-posting.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/payment-posting"), JSON.stringify(libUrl))));
const { sahkanPembayaranPos } = actions;

const kolom = (await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name='business_order_payments'`)).rows.map((row) => row.column_name);
for (const nama of ["approved_by", "approved_at", "finance_journal_id", "idempotency_key"]) {
  assert.ok(kolom.includes(nama), `kolom ${nama} wajib ada`);
}
assert.equal(kolom.length, 18, "tabel pembayaran = 18 kolom (16 + approved_by + approved_at)");
const constraints = (await db.query(`SELECT conname FROM pg_constraint WHERE conname='business_order_payment_approval_pair'`)).rows;
assert.equal(constraints.length, 1, "pasangan approved_by↔approved_at wajib dijaga CHECK");
const triggers = (await db.query(`SELECT tgname FROM pg_trigger WHERE tgname='business_order_payment_approval_guard'`)).rows;
assert.equal(triggers.length, 1, "guard persetujuan pembayaran wajib terpasang");
const fn = (await db.query(`SELECT proname FROM pg_proc WHERE proname='post_business_order_payment_sale_journal'`)).rows;
assert.equal(fn.length, 1, "fungsi posting jurnal penjualan POS wajib ada");
console.log("PASS 2/4 skema 0099: kolom persetujuan, CHECK pasangan, guard + fungsi posting");

/* ── 3. Aksi nyata: sahkan → jurnal terposting, blokade, penautan manual ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Kasir POS') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'kasir-pos@contoh.test','x') RETURNING id", [orang])).rows[0].id;
const orangDua = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Penguji') RETURNING id")).rows[0].id;
const akunDua = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-posting@contoh.test','x') RETURNING id", [orangDua])).rows[0].id;

const cashLedgerId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'1-1001','Kas Operasional','aset','debit','Aset Lancar','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const revenueId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'4-1000','Pendapatan Penjualan Produk','pendapatan','credit','Pendapatan Usaha','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const cashRegisterId = (await db.query(`INSERT INTO v9.finance_cash_accounts(organization_id, ledger_account_id, account_kind, display_name, status, created_by)
  VALUES ($1,$2,'cash','Kas Kasir POS','draft',$3) RETURNING id`, [org, cashLedgerId, akun])).rows[0].id;
await db.query(`UPDATE v9.finance_cash_accounts SET status='active' WHERE id=$1`, [cashRegisterId]);
const pelanggan = (await db.query("INSERT INTO v9.business_customers(organization_id, customer_name, created_by) VALUES ($1,'Pelanggan Uji', $2) RETURNING id", [org, akun])).rows[0].id;
const orderId = (await db.query(`INSERT INTO v9.business_orders(organization_id, customer_id, customer_name_snapshot, order_channel, status, confirmed_at, confirmed_by, fulfilled_at, fulfilled_by, subtotal, total_amount, created_by)
  VALUES ($1,$2,'Pelanggan Uji','pos','fulfilled',now(),$3,now(),$3,3000000,3000000,$3) RETURNING id`, [org, pelanggan, akun])).rows[0].id;

const buatPembayaran = async (nilai) => {
  const rows = await db.query(`INSERT INTO v9.business_order_payments(organization_id, field_key, order_id, cash_account_id, payment_date, amount, received_by)
    VALUES ($1,'usaha',$2,$3,current_date,$4,$5) RETURNING id, reference_no`, [org, orderId, cashRegisterId, nilai, akun]);
  return rows.rows[0];
};
const p1 = await buatPembayaran(1000000);
const p2 = await buatPembayaran(500000);
const p3 = await buatPembayaran(750000);
const p4 = await buatPembayaran(250000);
const p5 = await buatPembayaran(250000);
const p6 = await buatPembayaran(100000);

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

const kasir = { userId: akun, organizationId: org, roleKey: "officer", permissions: ["finance:read", "pos:sell", "field:usaha:business:write"] };
const kasirRangkap = { userId: akun, organizationId: org, roleKey: "officer", permissions: ["finance:read", "pos:sell", "finance:journal:approve"] };
const bendahara = { userId: akunDua, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:journal:write", "finance:journal:post", "finance:accounts:write"] };

// Gerbang izin: kasir biasa → /app.
globalThis.__postStub.identity = kasir;
const gerbang = await tujuan(sahkanPembayaranPos(form([["payment_id", p1.id]])));
assert.equal(gerbang, "/app", gerbang);

// Penerima uang tidak boleh mengesahkan sendiri (pemisahan tugas).
globalThis.__postStub.identity = kasirRangkap;
const selfReview = await tujuan(sahkanPembayaranPos(form([["payment_id", p1.id]])));
assert.equal(selfReview, `/app/pos/penerimaan/${p1.id}?result=payment-approve-reviewer`, selfReview);

// ID tidak sah.
const idSalah = await tujuan(sahkanPembayaranPos(form([["payment_id", "bukan-uuid"]])));
assert.equal(idSalah, "/app/pos/penerimaan?result=payment-approve-invalid", idSalah);

// Jalur bahagia: p1 disahkan bendahara → jurnal penjualan POS terposting otomatis.
globalThis.__postStub.identity = bendahara;
const sah = await tujuan(sahkanPembayaranPos(form([["payment_id", p1.id]])));
assert.equal(sah, `/app/pos/penerimaan/${p1.id}?result=payment-approved`, sah);
const jurnalP1 = (await db.query(`SELECT id, reference_no, status, source_type, source_reference, total_debit::text, total_credit::text, created_by, approved_by, posted_by
  FROM v9.finance_journals WHERE organization_id=$1 AND source_reference=$2`, [org, p1.reference_no])).rows;
assert.equal(jurnalP1.length, 1, "tepat satu jurnal penjualan untuk kuitansi");
assert.equal(jurnalP1[0].status, "posted");
assert.equal(jurnalP1[0].source_type, "sale");
assert.equal(jurnalP1[0].total_debit, "1000000.00", "nilai jurnal = nilai kuitansi penuh");
assert.equal(jurnalP1[0].created_by, akun, "jurnal dibuat atas nama penerima uang");
assert.equal(jurnalP1[0].approved_by, akunDua, "disetujui pemeriksa kedua");
assert.equal(jurnalP1[0].posted_by, akunDua);
const barisP1 = (await db.query(`SELECT account_id, line_number, debit::text, credit::text FROM v9.finance_journal_lines WHERE journal_id=$1 ORDER BY line_number`, [jurnalP1[0].id])).rows;
assert.equal(barisP1.length, 2);
assert.equal(barisP1[0].account_id, cashLedgerId, "debit ke register kas/bank kuitansi");
assert.equal(barisP1[0].debit, "1000000.00");
assert.equal(barisP1[1].account_id, revenueId, "kredit ke Pendapatan Penjualan Produk 4-1000");
assert.equal(barisP1[1].credit, "1000000.00");
const bayarP1 = (await db.query(`SELECT finance_journal_id, linked_by, approved_by, approved_at FROM v9.business_order_payments WHERE id=$1`, [p1.id])).rows[0];
assert.equal(bayarP1.finance_journal_id, jurnalP1[0].id, "kuitansi tertaut ke jurnal penjualannya");
assert.equal(bayarP1.linked_by, akunDua);
assert.equal(bayarP1.approved_by, akunDua);
assert.ok(bayarP1.approved_at, "approved_at terisi");

// Disahkan dua kali → stale.
const dua = await tujuan(sahkanPembayaranPos(form([["payment_id", p1.id]])));
assert.equal(dua, `/app/pos/penerimaan/${p1.id}?result=payment-approve-stale`, dua);

// Kuitansi yang sudah ditautkan manual → linked (jurnal otomatis tidak dibuat).
const buatJurnalPenjualan = async (kunci, sourceRef, nilai) => {
  const jurnal = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, created_by, source_type, source_reference)
    VALUES ($1,current_date,'Jurnal penjualan POS uji',$2,'draft',$3,'sale',$4) RETURNING id`, [org, kunci, akun, sourceRef])).rows[0].id;
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'Kas',$4,0)`, [org, jurnal, cashLedgerId, nilai]);
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'Pendapatan',0,$4)`, [org, jurnal, revenueId, nilai]);
  await db.query(`UPDATE v9.finance_journals SET total_debit=$2, total_credit=$2 WHERE id=$1`, [jurnal, nilai]);
  await db.query(`UPDATE v9.finance_journals SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1`, [jurnal, akun]);
  await db.query(`UPDATE v9.finance_journals SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1`, [jurnal, akunDua]);
  await db.query(`UPDATE v9.finance_journals SET status='posted', posted_by=$2, posted_at=now() WHERE id=$1`, [jurnal, akunDua]);
  return jurnal;
};
const jurnalP2 = await buatJurnalPenjualan("kunci-jurnal-p2", p2.reference_no, 500000);
await db.query(`UPDATE v9.business_order_payments SET finance_journal_id=$2, linked_by=$3, linked_at=now() WHERE id=$1`, [p2.id, jurnalP2, akunDua]);
const tertaut = await tujuan(sahkanPembayaranPos(form([["payment_id", p2.id]])));
assert.equal(tertaut, `/app/pos/penerimaan/${p2.id}?result=payment-approve-linked`, tertaut);

// Jurnal penjualan dengan referensi kuitansi sudah ada (belum ditautkan) → journal-exists.
await buatJurnalPenjualan("kunci-jurnal-p3", p3.reference_no, 750000);
const adaJurnal = await tujuan(sahkanPembayaranPos(form([["payment_id", p3.id]])));
assert.equal(adaJurnal, `/app/pos/penerimaan/${p3.id}?result=payment-approve-journal-exists`, adaJurnal);

// Sengketa terbuka → pengesahan ditunda.
await db.query(`INSERT INTO v9.business_order_payment_disputes(organization_id, field_key, payment_id, reason, opened_by)
  VALUES ($1,'usaha',$2,'Selisih nilai kuitansi uji',$3)`, [org, p4.id, akun]);
const bersengketa = await tujuan(sahkanPembayaranPos(form([["payment_id", p4.id]])));
assert.equal(bersengketa, `/app/pos/penerimaan/${p4.id}?result=payment-approve-disputed`, bersengketa);

// Pembalikan penuh aktif → tidak ada yang perlu diposting.
await db.query(`INSERT INTO v9.business_order_payment_refunds(organization_id, field_key, payment_id, kind, amount, reason, recorded_by)
  VALUES ($1,'usaha',$2,'pembalikan_penerimaan',250000,'Kuitansi ganda tercatat uji',$3)`, [org, p5.id, akun]);
const dibalikkan = await tujuan(sahkanPembayaranPos(form([["payment_id", p5.id]])));
assert.equal(dibalikkan, `/app/pos/penerimaan/${p5.id}?result=payment-approve-reversed`, dibalikkan);
assert.equal((await db.query(`SELECT count(*)::int AS n FROM v9.finance_journals WHERE organization_id=$1 AND source_reference=$2`, [org, p5.reference_no])).rows[0].n, 0, "tidak ada jurnal untuk kuitansi terbalikkan");
console.log("PASS 3/4 aksi nyata: gerbang izin, pemisahan tugas, posting otomatis, blokade tertaut/ada-jurnal/sengketa/terbalikkan");

/* ── 4. Guard & audit: sekali-sahkan permanen, fungsi atomik, audit, ledger ── */
await assert.rejects(
  db.query(`UPDATE v9.business_order_payments SET approved_by=$2, approved_at=now() WHERE id=$1`, [p1.id, akun]),
  /Payment approval is permanent/,
  "persetujuan pembayaran permanen",
);
await assert.rejects(
  db.query(`UPDATE v9.business_order_payments SET approved_at=now() WHERE id=$1 AND approved_at IS NULL`, [p6.id]),
  /must post and link its sale journal together/,
  "persetujuan wajib satu paket dengan penautan jurnal",
);
// Fungsi DB defensif: penerima uang memanggil fungsi langsung → ditolak, tanpa efek.
await assert.rejects(
  db.query(`SELECT v9.post_business_order_payment_sale_journal($1::uuid, $2::uuid, $3::uuid)`, [p6.id, org, akun]),
  /second reviewer/,
  "fungsi posting menolak penerima uang sebagai pengesah",
);
assert.equal((await db.query(`SELECT count(*)::int AS n FROM v9.finance_journals WHERE organization_id=$1 AND source_reference=$2`, [org, p6.reference_no])).rows[0].n, 0, "panggilan gagal tidak meninggalkan jurnal (transaksi atomik)");
await assert.rejects(
  db.query(`DELETE FROM v9.business_order_payments WHERE id=$1`, [p1.id]),
  /retained for audit/,
  "kuitansi tidak dapat dihapus",
);

const auditJurnal = (await db.query(`SELECT action FROM v9.audit_events WHERE entity_type='finance_journal' AND entity_id=$1 ORDER BY occurred_at, action`, [jurnalP1[0].id])).rows.map((row) => row.action);
for (const aksi of ["finance_journal.draft_created", "finance_journal.submitted", "finance_journal.approved", "finance_journal.posted"]) {
  assert.ok(auditJurnal.includes(aksi), `audit ${aksi} wajib ada`);
}
const auditBayar = (await db.query(`SELECT action FROM v9.audit_events WHERE entity_type='business_order_payment' AND entity_id=$1`, [p1.id])).rows.map((row) => row.action);
assert.ok(auditBayar.includes("business_order_payment.approved"), "audit persetujuan pembayaran wajib ada");

const ledger = (await db.query(`SELECT name FROM v9.schema_migrations ORDER BY name`)).rows.map((row) => row.name);
assert.deepEqual(ledger, [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0015_business_catalog_inventory.sql",
  "0016_business_sales_orders.sql",
  "0017_native_finance_journal_core.sql",
  "0018_native_finance_integrity_hardening.sql",
  "0019_finance_cash_bank_register.sql",
  "0031_business_order_payment_receipts.sql",
  "0032_business_order_payment_idempotency.sql",
  "0033_business_order_payment_concurrency_guard.sql",
  "0098_business_order_payment_returns.sql",
  "0099_business_order_payment_posting.sql",
], "ledger migrasi utuh");
console.log("PASS 4/4 guard & audit: persetujuan permanen, atomisitas fungsi, audit lengkap, ledger utuh");
console.log("test-business-payment-posting: ALL PASS");
