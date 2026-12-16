/**
 * test-business-payment-refunds.mjs — Pengembalian dana, pembalikan
 * penerimaan, dan sengketa transaksi POS (migrasi 0098): logika murni
 * register pengembalian (validasi nilai, sisa kuitansi, kelayakan
 * pembalikan), plus server action NYATA (catatPengembalianPembayaran,
 * batalkanPengembalianPembayaran, bukaSengketaPembayaran,
 * selesaikanSengketaPembayaran) dan penautan kuitansi→jurnal terhadap
 * PostgreSQL (PGlite) dengan migrasi nyata 0001+0009+0015+0016+0017+0019+
 * 0031+0032+0033+0098. Register mencatat uang — saldo buku besar tidak
 * berubah (dicek lewat guard trigger & audit).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Lib murni: sisa pengembalian, kelayakan pembalikan, validasi ── */
const lib = await import(moduleUrl(read("../src/lib/payment-returns.ts")));
const { sisaPengembalian, dapatDibalik, validasiPengembalian } = lib;

assert.equal(sisaPengembalian(1000000, []), 1000000);
assert.equal(sisaPengembalian(1000000, [
  { kind: "pengembalian_dana", amount: 250000, status: "tercatat" },
  { kind: "pengembalian_dana", amount: 100000, status: "dibatalkan" },
]), 750000, "catatan dibatalkan tidak mengurangi sisa");
assert.equal(dapatDibalik(1000000, false, []), true);
assert.equal(dapatDibalik(1000000, true, []), false, "kuitansi terautkan tidak dapat dibalikkan");
assert.equal(dapatDibalik(1000000, false, [{ kind: "pengembalian_dana", amount: 1, status: "tercatat" }]), false);
assert.equal(dapatDibalik(1000000, false, [{ kind: "pengembalian_dana", amount: 1, status: "dibatalkan" }]), true, "catatan dibatalkan tidak menghalangi pembalikan");

const konteks = { nilaKuitasi: 1000000, sudahDitautkan: false, catatan: [] };
assert.equal(validasiPengembalian({ kind: "pengembalian_dana", amount: 250000.5, reason: "Barang tidak sesuai pesanan", ...konteks }).kode, "ok");
assert.equal(validasiPengembalian({ kind: "pengembalian_dana", amount: 1200000, reason: "Barang tidak sesuai pesanan", ...konteks }).kode, "exceeds");
assert.equal(validasiPengembalian({ kind: "lainnya", amount: 100, reason: "Alasan uji yang sah", ...konteks }).kode, "invalid");
assert.equal(validasiPengembalian({ kind: "pengembalian_dana", amount: 100.005, reason: "Alasan uji yang sah", ...konteks }).kode, "invalid", "3 desimal ditolak");
assert.equal(validasiPengembalian({ kind: "pengembalian_dana", amount: 100, reason: "ab", ...konteks }).kode, "invalid", "alasan < 3 karakter ditolak");
assert.equal(validasiPengembalian({ kind: "pembalikan_penerimaan", amount: 500000, reason: "Kuitansi ganda tercatat", ...konteks }).kode, "reversal-partial", "pembalikan wajib nilai penuh");
assert.equal(validasiPengembalian({ kind: "pembalikan_penerimaan", amount: 1000000, reason: "Kuitansi ganda tercatat", ...konteks, sudahDitautkan: true }).kode, "reversal-linked");
assert.equal(validasiPengembalian({ kind: "pembalikan_penerimaan", amount: 1000000, reason: "Kuitansi ganda tercatat", ...konteks, catatan: [{ kind: "pengembalian_dana", amount: 1, status: "tercatat" }] }).kode, "reversal-blocked");
assert.equal(validasiPengembalian({ kind: "pengembalian_dana", amount: 1, reason: "Setelah pembalikan", ...konteks, catatan: [{ kind: "pembalikan_penerimaan", amount: 1000000, status: "tercatat" }] }).kode, "return-blocked");
console.log("PASS 1/4 lib murni: sisa pengembalian, kelayakan pembalikan, validasi nilai/jenis/alasan");

/* ── 2. Skema nyata 0001+0009+0015+0016+0017+0019+0031+0032+0033+0098 ── */
const db = new PGlite();
globalThis.__returnDb = db;
globalThis.__returnStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const f=globalThis.__returnStub;return (await globalThis.__returnDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__returnStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const libUrl = moduleUrl(read("../src/lib/payment-returns.ts"));
const coaUrl = moduleUrl(`export const COA = [];`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0015_business_catalog_inventory.sql",
  "0016_business_sales_orders.sql",
  "0017_native_finance_journal_core.sql",
  "0019_finance_cash_bank_register.sql",
  "0031_business_order_payment_receipts.sql",
  "0032_business_order_payment_idempotency.sql",
  "0033_business_order_payment_concurrency_guard.sql",
  "0098_business_order_payment_returns.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const actions = await import(moduleUrl(read("../src/app/actions/business-payment-returns.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/payment-returns"), JSON.stringify(libUrl))));
const finance = await import(moduleUrl(read("../src/app/actions/finance.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/data/coa"), JSON.stringify(coaUrl))));
const { catatPengembalianPembayaran, batalkanPengembalianPembayaran, bukaSengketaPembayaran, selesaikanSengketaPembayaran } = actions;
const { linkBusinessOrderPaymentJournal } = finance;

const jumlahKolom = async (tabel, harap) => {
  const rows = await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name=$1`, [tabel]);
  assert.equal(rows.rows.length, harap, `tabel ${tabel} lengkap ${harap} kolom`);
};
await jumlahKolom("business_order_payment_refunds", 11);
await jumlahKolom("business_order_payment_disputes", 12);
const grants = await db.query(`SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE table_schema='v9' AND grantee='v9_app' AND table_name IN ('business_order_payment_refunds','business_order_payment_disputes')`);
for (const tabel of ["business_order_payment_refunds", "business_order_payment_disputes"]) {
  for (const hak of ["SELECT", "INSERT", "UPDATE"]) {
    assert.ok(grants.rows.some((row) => row.table_name === tabel && row.privilege_type === hak), `v9_app ${hak} ${tabel}`);
  }
}
const indeks = await db.query(`SELECT indexdef FROM pg_indexes WHERE schemaname='v9' AND tablename IN ('business_order_payment_refunds','business_order_payment_disputes')`);
assert.ok(indeks.rows.some((row) => /UNIQUE/.test(row.indexdef) && row.indexdef.includes("reference_no")), "nomor register pengembalian unik");
assert.equal(indeks.rows.filter((row) => /UNIQUE/.test(row.indexdef) && row.indexdef.includes("reference_no")).length, 2, "nomor register sengketa juga unik");
console.log("PASS 2/4 skema 0098: 11+12 kolom, grants v9_app penuh, nomor register unik");

/* ── 3. Aksi nyata: catat, batalkan, balikkan, sengketa, gerbang ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Petugas Pengembalian') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'petugas-pengembalian@contoh.test','x') RETURNING id", [orang])).rows[0].id;
const orangDua = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Penguji') RETURNING id")).rows[0].id;
const akunDua = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-penguji@contoh.test','x') RETURNING id", [orangDua])).rows[0].id;

const cashLedgerId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'1-1001','Kas Operasional','aset','debit','Aset Lancar','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const revenueId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'4-1001','Pendapatan Penjualan','pendapatan','credit','Pendapatan','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const cashRegisterId = (await db.query(`INSERT INTO v9.finance_cash_accounts(organization_id, ledger_account_id, account_kind, display_name, status, created_by)
  VALUES ($1,$2,'cash','Kas Kasir POS','draft',$3) RETURNING id`, [org, cashLedgerId, akun])).rows[0].id;
await db.query(`UPDATE v9.finance_cash_accounts SET status='active' WHERE id=$1`, [cashRegisterId]);
const pelanggan = (await db.query("INSERT INTO v9.business_customers(organization_id, customer_name, created_by) VALUES ($1,'Pelanggan Uji', $2) RETURNING id", [org, akun])).rows[0].id;
const orderId = (await db.query(`INSERT INTO v9.business_orders(organization_id, customer_id, customer_name_snapshot, order_channel, status, confirmed_at, confirmed_by, fulfilled_at, fulfilled_by, subtotal, total_amount, created_by)
  VALUES ($1,$2,'Pelanggan Uji','pos','fulfilled',now(),$3,now(),$3,2250000,2250000,$3) RETURNING id`, [org, pelanggan, akun])).rows[0].id;

const buatPembayaran = async (nilai) => {
  const rows = await db.query(`INSERT INTO v9.business_order_payments(organization_id, field_key, order_id, cash_account_id, payment_date, amount, received_by)
    VALUES ($1,'usaha',$2,$3,current_date,$4,$5) RETURNING id, reference_no`, [org, orderId, cashRegisterId, nilai, akun]);
  return rows.rows[0];
};
const p1 = await buatPembayaran(1000000);
const p2 = await buatPembayaran(500000);
const p3 = await buatPembayaran(750000);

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

const petugas = { userId: akun, organizationId: org, roleKey: "officer", permissions: ["finance:read", "pos:sell", "field:usaha:business:write"] };
const bendahara = { userId: akunDua, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:journal:write", "finance:accounts:write"] };
globalThis.__returnStub.identity = petugas;

const dasar = (paymentId, extra) => form([["payment_id", paymentId], ...extra]);

// Pengembalian dana sebagian → tercatat.
const kembaliSatu = await tujuan(catatPengembalianPembayaran(dasar(p1.id, [
  ["kind", "pengembalian_dana"], ["amount", "250000"], ["reason", "Barang tidak sesuai pesanan"],
])));
assert.equal(kembaliSatu, `/app/pos/penerimaan/${p1.id}?result=return-recorded`, kembaliSatu);
const refundRows = (await db.query(`SELECT id, reference_no, kind, amount::text, status FROM v9.business_order_payment_refunds WHERE payment_id=$1 ORDER BY created_at`, [p1.id])).rows;
assert.equal(refundRows.length, 1);
assert.match(refundRows[0].reference_no, /^RET-/);
assert.equal(refundRows[0].amount, "250000.00");
assert.equal(refundRows[0].status, "tercatat");

// Melebihi sisa → ditolak; pembalikan parsial → ditolak; pembalikan saat ada catatan aktif → ditolak.
const melebihi = await tujuan(catatPengembalianPembayaran(dasar(p1.id, [
  ["kind", "pengembalian_dana"], ["amount", "800000"], ["reason", "Kelebihan bayar diminta kembali"],
])));
assert.equal(melebihi, `/app/pos/penerimaan/${p1.id}?result=return-exceeds`, melebihi);
const parsial = await tujuan(catatPengembalianPembayaran(dasar(p1.id, [
  ["kind", "pembalikan_penerimaan"], ["amount", "500000"], ["reason", "Kuitansi ganda tercatat"],
])));
assert.equal(parsial, `/app/pos/penerimaan/${p1.id}?result=reversal-partial`, parsial);
const bercampur = await tujuan(catatPengembalianPembayaran(dasar(p1.id, [
  ["kind", "pembalikan_penerimaan"], ["amount", "1000000"], ["reason", "Kuitansi ganda tercatat"],
])));
assert.equal(bercampur, `/app/pos/penerimaan/${p1.id}?result=reversal-blocked`, bercampur);
assert.equal((await db.query(`SELECT count(*)::int AS n FROM v9.business_order_payment_refunds WHERE payment_id=$1`, [p1.id])).rows[0].n, 1, "penolakan tidak meninggalkan catatan");

// Batalkan catatan → sisa kembali; batalkan dua kali ditolak.
const voidSatu = await tujuan(batalkanPengembalianPembayaran(dasar(p1.id, [["refund_id", refundRows[0].id]])));
assert.equal(voidSatu, `/app/pos/penerimaan/${p1.id}?result=return-voided`, voidSatu);
const voidDua = await tujuan(batalkanPengembalianPembayaran(dasar(p1.id, [["refund_id", refundRows[0].id]])));
assert.equal(voidDua, `/app/pos/penerimaan/${p1.id}?result=return-void-stale`, voidDua);

// Setelah dibatalkan, pembalikan penuh kuitansi boleh dicatat; pengembalian berikutnya ditolak.
const balik = await tujuan(catatPengembalianPembayaran(dasar(p1.id, [
  ["kind", "pembalikan_penerimaan"], ["amount", "1000000"], ["reason", "Pesanan dibatalkan sebelum diterima"],
])));
assert.equal(balik, `/app/pos/penerimaan/${p1.id}?result=reversal-recorded`, balik);
const setelahBalik = await tujuan(catatPengembalianPembayaran(dasar(p1.id, [
  ["kind", "pengembalian_dana"], ["amount", "100000"], ["reason", "Permintaan setelah pembalikan"],
])));
assert.equal(setelahBalik, `/app/pos/penerimaan/${p1.id}?result=return-blocked`, setelahBalik);

// Kuitansi terautkan ke jurnal: pembalikan ditolak, pengembalian dana tetap boleh.
const buatJurnalPenjualan = async (kunci, sourceRef, nilai) => {
  const jurnal = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, total_debit, total_credit, created_by, source_type, source_reference)
    VALUES ($1,current_date,'Jurnal penjualan POS uji',$2,'draft',$3,$3,$4,'sale',$5) RETURNING id`, [org, kunci, nilai, akun, sourceRef])).rows[0].id;
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,1,'Kas',$4,0)`, [org, jurnal, cashLedgerId, nilai]);
  await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit) VALUES ($1,$2,$3,2,'Pendapatan',0,$4)`, [org, jurnal, revenueId, nilai]);
  await db.query(`UPDATE v9.finance_journals SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1`, [jurnal, akun]);
  await db.query(`UPDATE v9.finance_journals SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1`, [jurnal, akunDua]);
  await db.query(`UPDATE v9.finance_journals SET status='posted', posted_by=$2, posted_at=now() WHERE id=$1`, [jurnal, akun]);
  return jurnal;
};
const jurnalDua = await buatJurnalPenjualan("uji-penjualan-p2", p2.reference_no, 500000);
globalThis.__returnStub.identity = bendahara;
const tautan = await tujuan(linkBusinessOrderPaymentJournal(form([["payment_id", p2.id], ["journal_id", jurnalDua]])));
assert.equal(tautan, "/app/keuangan/penerimaan?result=payment-linked", tautan);
const balikTerautkan = await tujuan(catatPengembalianPembayaran(dasar(p2.id, [
  ["kind", "pembalikan_penerimaan"], ["amount", "500000"], ["reason", "Kuitansi terlanjur dibukukan"],
])));
assert.equal(balikTerautkan, `/app/pos/penerimaan/${p2.id}?result=reversal-blocked`, balikTerautkan);
globalThis.__returnStub.identity = petugas;
const kembaliTerautkan = await tujuan(catatPengembalianPembayaran(dasar(p2.id, [
  ["kind", "pengembalian_dana"], ["amount", "100000"], ["reason", "Retur barang setelah pembukuan"],
])));
assert.equal(kembaliTerautkan, `/app/pos/penerimaan/${p2.id}?result=return-recorded`, kembaliTerautkan);

// Sengketa: buka sekali, tolak ganda, halangi penautan, selesaikan sekali jalan.
const sengketaBuka = await tujuan(bukaSengketaPembayaran(dasar(p3.id, [["reason", "Pelanggan menggugat nilai tagihan kasir"]])));
assert.equal(sengketaBuka, `/app/pos/penerimaan/${p3.id}?result=dispute-opened`, sengketaBuka);
const disputeRows = (await db.query(`SELECT id, reference_no, status FROM v9.business_order_payment_disputes WHERE payment_id=$1`, [p3.id])).rows;
assert.match(disputeRows[0].reference_no, /^SGK-/);
assert.equal(disputeRows[0].status, "terbuka");
const sengketaGanda = await tujuan(bukaSengketaPembayaran(dasar(p3.id, [["reason", "Sengketa kedua atas transaksi yang sama"]])));
assert.equal(sengketaGanda, `/app/pos/penerimaan/${p3.id}?result=dispute-duplicate`, sengketaGanda);

const jurnalTiga = await buatJurnalPenjualan("uji-penjualan-p3", p3.reference_no, 750000);
globalThis.__returnStub.identity = bendahara;
const tautanSengketa = await tujuan(linkBusinessOrderPaymentJournal(form([["payment_id", p3.id], ["journal_id", jurnalTiga]])));
assert.equal(tautanSengketa, "/app/keuangan/penerimaan?result=payment-link-disputed", tautanSengketa);
await assert.rejects(
  db.query(`UPDATE v9.business_order_payments SET finance_journal_id=$2, linked_by=$3, linked_at=now() WHERE id=$1`, [p3.id, jurnalTiga, akunDua]),
  /open dispute cannot be linked/,
  "guard DB juga menghalangi penautan saat sengketa terbuka",
);

globalThis.__returnStub.identity = petugas;
const selesai = await tujuan(selesaikanSengketaPembayaran(dasar(p3.id, [
  ["dispute_id", disputeRows[0].id], ["status", "diselesaikan"], ["resolution_note", "Transaksi terbukti sah setelah diperiksa"],
])));
assert.equal(selesai, `/app/pos/penerimaan/${p3.id}?result=dispute-resolved`, selesai);
const selesaiDua = await tujuan(selesaikanSengketaPembayaran(dasar(p3.id, [
  ["dispute_id", disputeRows[0].id], ["status", "ditolak"], ["resolution_note", "Penyelesaian kedua yang tidak sah"],
])));
assert.equal(selesaiDua, `/app/pos/penerimaan/${p3.id}?result=dispute-stale`, selesaiDua);
globalThis.__returnStub.identity = bendahara;
const tautanSetelahSelesai = await tujuan(linkBusinessOrderPaymentJournal(form([["payment_id", p3.id], ["journal_id", jurnalTiga]])));
assert.equal(tautanSetelahSelesai, "/app/keuangan/penerimaan?result=payment-linked", tautanSetelahSelesai);

// Gerbang izin: tanpa kewenangan usaha/keuangan, aksi ditolak.
globalThis.__returnStub.identity = { userId: akunDua, organizationId: org, roleKey: "viewer", permissions: ["finance:read"] };
const tanpaIzin = await tujuan(catatPengembalianPembayaran(dasar(p2.id, [
  ["kind", "pengembalian_dana"], ["amount", "1"], ["reason", "Uji gerbang izin penulisan"],
])));
assert.equal(tanpaIzin, "/app", tanpaIzin);
console.log("PASS 3/4 aksi nyata: catat & tolak pengembalian, batalkan, pembalikan penuh, kuitansi terautkan, sengketa buka→halangi→selesaikan, gerbang izin");

/* ── 4. Guard trigger + audit + ledger utuh ── */
globalThis.__returnStub.identity = petugas;
const refundAktif = (await db.query(`SELECT id FROM v9.business_order_payment_refunds WHERE payment_id=$1 AND status='tercatat'`, [p2.id])).rows[0];
await assert.rejects(
  db.query(`DELETE FROM v9.business_order_payment_refunds WHERE id=$1`, [refundAktif.id]),
  /cannot be deleted/,
  "catatan pengembalian tidak dapat dihapus",
);
await assert.rejects(
  db.query(`UPDATE v9.business_order_payment_refunds SET amount=1 WHERE id=$1`, [refundAktif.id]),
  /immutable/,
  "nilai pengembalian permanen setelah dicatat",
);
await assert.rejects(
  db.query(`UPDATE v9.business_order_payment_refunds SET status='tercatat' WHERE payment_id=$1 AND status='dibatalkan'`, [p1.id]),
  /only move from recorded to voided/,
  "catatan batal tidak dapat diaktifkan kembali",
);
await assert.rejects(
  db.query(`DELETE FROM v9.business_order_payment_disputes WHERE payment_id=$1`, [p3.id]),
  /retained for audit/,
  "catatan sengketa tidak dapat dihapus",
);
await assert.rejects(
  db.query(`UPDATE v9.business_order_payment_disputes SET reason='diubah' WHERE payment_id=$1`, [p3.id]),
  /immutable/,
  "alasan sengketa permanen",
);

const sengketaP2 = await tujuan(bukaSengketaPembayaran(dasar(p2.id, [["reason", "Pembayaran ganda dilaporkan pelanggan"]])));
assert.equal(sengketaP2, `/app/pos/penerimaan/${p2.id}?result=dispute-opened`, sengketaP2);
const disputeP2 = (await db.query(`SELECT id FROM v9.business_order_payment_disputes WHERE payment_id=$1`, [p2.id])).rows[0];
await assert.rejects(
  db.query(`UPDATE v9.business_order_payment_disputes SET status='diselesaikan', resolved_by=$2, resolved_at=now() WHERE id=$1`, [disputeP2.id, akun]),
  /violates/,
  "penyelesaian tanpa catatan penyelesaian ditolak (CHECK)",
);
await assert.rejects(
  db.query(`UPDATE v9.business_order_payment_disputes SET status='diselesaikan', resolution_note='Catatan uji yang sah', resolved_by=$1, resolved_at=now() WHERE payment_id=$2`, [akun, p3.id]),
  /can only be resolved once/,
  "sengketa yang sudah selesai tidak dapat diselesaikan ulang",
);

const auditRows = (await db.query(`SELECT action, entity_type, after_state FROM v9.audit_events WHERE organization_id=$1 ORDER BY occurred_at`, [org])).rows;
const aksiAudit = auditRows.map((row) => row.action);
assert.equal(aksiAudit.filter((aksi) => aksi === "business_order_payment_refund.recorded").length, 3, "audit refund.recorded per catatan (termasuk pembalikan)");
assert.equal(aksiAudit.filter((aksi) => aksi === "business_order_payment_refund.voided").length, 1);
assert.equal(aksiAudit.filter((aksi) => aksi === "business_order_payment_dispute.opened").length, 2, "audit dispute.opened (P3 + P2)");
assert.equal(aksiAudit.filter((aksi) => aksi === "business_order_payment_dispute.resolved").length, 1);
assert.equal(aksiAudit.filter((aksi) => aksi === "business_order_payment.journal_linked").length, 2, "audit penautan jurnal (P2 + P3 setelah sengketa selesai)");
assert.ok(auditRows.every((row) => row.entity_type !== "invoice"), "audit register tidak memakai entitas invoice");

const ledger = (await db.query(`SELECT name FROM v9.schema_migrations ORDER BY name`)).rows.map((row) => row.name);
assert.deepEqual(ledger, [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0015_business_catalog_inventory.sql",
  "0016_business_sales_orders.sql",
  "0017_native_finance_journal_core.sql",
  "0019_finance_cash_bank_register.sql",
  "0031_business_order_payment_receipts.sql",
  "0032_business_order_payment_idempotency.sql",
  "0033_business_order_payment_concurrency_guard.sql",
  "0098_business_order_payment_returns.sql",
], "ledger migrasi utuh");
console.log("PASS 4/4 guard & audit: hapus/ubah ditolak trigger, balik status ditolak, audit lengkap, ledger utuh");
console.log("test-business-payment-refunds: ALL PASS");
