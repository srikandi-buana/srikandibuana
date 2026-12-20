/**
 * test-pembayaran-digital.mjs — Kanal pembayaran digital QRIS/VA (langkah 51).
 * 5 bagian: (1) skema 0119; (2) kanal (guard, validasi, aktif/nonaktif);
 * (3) klaim (bukti, nominal, kanal aktif); (4) verifikasi (pemisahan tugas,
 * tolak beralasan, catat pembayaran, batas total jujur); (5) kawat sumber.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema 0119 ── */
console.log("=== 1. Skema 0119 (PGlite) ===");
const db = new PGlite();
globalThis.__tutDb = db;
globalThis.__tutStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tutDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const canModuleUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__tutStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const bayarUrl = moduleUrl(read("../src/lib/pembayaran-digital.ts"));

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0008_secretariat_document_register_and_files.sql",
  "0009_field_applications_operational_core.sql",
  "0015_business_catalog_inventory.sql",
  "0016_business_sales_orders.sql",
  "0017_native_finance_journal_core.sql",
  "0019_finance_cash_bank_register.sql",
  "0031_business_order_payment_receipts.sql",
  "0032_business_order_payment_idempotency.sql",
  "0033_business_order_payment_concurrency_guard.sql",
  "0043_shared_cloudinary_file_service.sql",
  "0119_digital_payment_channels.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}
const org = (await db.query("SELECT id::text AS id FROM v9.organizations WHERE slug = 'srikandi-buana'")).rows[0].id;
const buatUser = async (email) => {
  const person = (await db.query("INSERT INTO v9.people(full_name) VALUES($1) RETURNING id", [email])).rows[0].id;
  return (await db.query("INSERT INTO v9.user_accounts(person_id,email,password_hash) VALUES($1,$2,'x') RETURNING id", [person, email])).rows[0].id;
};
const userA = await buatUser("kasir@example.test");
const userB = await buatUser("verifikator@example.test");
const akun = (await db.query("INSERT INTO v9.finance_accounts(organization_id,account_code,account_name,account_type,normal_balance,group_label,status) VALUES($1,'1-1000','Kas Tunai','aset','debit','Aset Lancar','active') RETURNING id::text AS id", [org])).rows[0].id;
const register = (await db.query("INSERT INTO v9.finance_cash_accounts(organization_id,ledger_account_id,account_kind,display_name,status) VALUES($1,$2,'cash','Kas KWT','draft') RETURNING id::text AS id", [org, akun])).rows[0].id;
await db.query("UPDATE v9.finance_cash_accounts SET status = 'active' WHERE id = $1", [register]);
const pelanggan = (await db.query("INSERT INTO v9.business_customers(organization_id,field_key,customer_name) VALUES($1,'usaha','Bu Sari') RETURNING id::text AS id", [org])).rows[0].id;
const pesanan = (await db.query("INSERT INTO v9.business_orders(organization_id,field_key,customer_id,customer_name_snapshot,status,subtotal,total_amount,confirmed_by,confirmed_at,fulfilled_by,fulfilled_at) VALUES($1,'usaha',$2,'Bu Sari','fulfilled',1000000,1000000,$3,now(),$3,now()) RETURNING id::text AS id", [org, pelanggan, userA])).rows[0].id;

for (const tabel of ["payment_channels", "payment_channel_claims"]) {
  assert.equal(Number((await db.query(`SELECT count(*) FROM v9.${tabel}`)).rows[0].count), 0, `v9.${tabel} siap`);
}
await assert.rejects(
  () => db.query("INSERT INTO v9.payment_channels(organization_id,kind,label) VALUES ($1,'bitcoin','Salah')", [org]),
  /check|kind/i,
  "jenis kanal di luar daftar ditolak CHECK",
);
await assert.rejects(
  () => db.query("INSERT INTO v9.payment_channel_claims(organization_id,order_id,channel_id,amount,proof_asset_id,status,verified_by,verified_at) VALUES ($1,$2,$3,1000,$4,'diterima',$1,now())", [org, pesanan, randomUUID(), randomUUID()]),
  /check|payment_channel_claims/i,
  "status diterima tanpa payment_id ditolak CHECK konsistensi",
);
const ledger = (await db.query("SELECT checksum FROM v9.schema_migrations WHERE name = '0119_digital_payment_channels.sql'")).rows[0];
assert.equal(ledger?.checksum, "sha256:digital-payment-channels-20261230", "checksum ledger 0119");
console.log("PASS 1 — skema 0119 (tabel, CHECK konsistensi, ledger)");

/* ── 2. Kanal (runtime) ── */
console.log("=== 2. Kanal (runtime) ===");
const aksi = await import(moduleUrl(read("../src/app/actions/pembayaran-digital.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/identity"), JSON.stringify(canModuleUrl))
  .replace(quote("@/lib/pembayaran-digital"), JSON.stringify(bayarUrl))));

globalThis.__tutStub.identity = { userId: userA, organizationId: org, permissions: ["pos:sell"] };
await assert.rejects(() => aksi.createPaymentChannel({ kind: "qris", label: "QRIS Uji" }), /Forbidden/, "guard field:usaha:manage");
globalThis.__tutStub.identity = { userId: userA, organizationId: org, permissions: ["pos:sell", "field:usaha:manage", "field:usaha:business:write"] };

assert.equal((await aksi.createPaymentChannel({ kind: "va", label: "VA BSI", accountNumber: "" })).ok, false, "VA butuh nomor rekening");
const kanal = await aksi.createPaymentChannel({
  kind: "qris", label: "QRIS KWT", provider: "QRIS", accountNumber: "ID12345", holderName: "KWT Srikandi Buana",
  instructions: "Scan QRIS, bayar sesuai nominal, unggah bukti.",
});
assert.equal(kanal.ok, true, kanal.message);
assert.equal((await aksi.createPaymentChannel({ kind: "qris", label: "QRIS KWT" })).ok, false, "label kanal unik per organisasi");
{
  const audit = (await db.query("SELECT count(*) FROM v9.audit_events WHERE action = 'payment_channel.created'")).rows[0];
  assert.equal(Number(audit.count), 1, "audit payment_channel.created");
}
assert.equal((await aksi.setPaymentChannelActive("bukan-uuid", false, "alasan uji")).ok, false, "id kanal valid");
assert.equal((await aksi.setPaymentChannelActive((await db.query("SELECT id::text AS id FROM v9.payment_channels LIMIT 1")).rows[0].id, false, "x")).ok, false, "alasan 3–500 wajib");
const kanalId = (await db.query("SELECT id::text AS id FROM v9.payment_channels WHERE label = 'QRIS KWT'")).rows[0].id;

/* ── 3. Klaim (runtime) ── */
console.log("=== 3. Klaim (runtime) ===");
const buatAset = async (mime = "image/png", nama = "bukti.png") => {
  const id = randomUUID();
  await db.query(
    "INSERT INTO v9.file_assets(id,organization_id,uploaded_by,category,scope_kind,file_name,mime_type,size_bytes,sha256,cloudinary_asset_id,cloudinary_public_id,cloudinary_resource_type,cloudinary_delivery_type,cloudinary_version) VALUES($1,$2,$3,'bukti-bayar','self',$4,$5,100,$6,$7,$8,'image','authenticated',1)",
    [id, org, userA, nama, mime, "a".repeat(64), `aset-${id}`, `pub-${id}`],
  );
  return id;
};

globalThis.__tutStub.identity = { userId: userB, organizationId: org, permissions: ["field:usaha:manage"] };
{
  const aset = await buatAset();
  const hasil = await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 100000, proofAssetId: aset });
  assert.equal(hasil.ok, false, "hanya kasir/penulis bisnis yang boleh mengajukan");
}
globalThis.__tutStub.identity = { userId: userA, organizationId: org, permissions: ["pos:sell", "field:usaha:manage", "field:usaha:business:write"] };

const aset1 = await buatAset();
assert.equal((await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 0, proofAssetId: aset1 })).ok, false, "nominal positif");
assert.equal((await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 100.555, proofAssetId: aset1 })).ok, false, "maksimal dua desimal");
const klaim1 = await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 400000, payerNote: "Transfer dari m-banking", proofAssetId: aset1 });
assert.equal(klaim1.ok, true, klaim1.message);
assert.match(klaim1.message, /menunggu verifikasi/, "status jujur: belum dibayar sampai diverifikasi");
assert.equal((await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 100000, proofAssetId: aset1 })).ok, false, "bukti tidak boleh dipakai dua klaim");
{
  const asetTeks = await buatAset("text/plain", "bukti.txt");
  assert.equal((await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 100000, proofAssetId: asetTeks })).ok, false, "bukti harus gambar/PDF");
}
{
  const row = (await db.query("SELECT status FROM v9.payment_channel_claims WHERE id = $1", [klaim1.claimId])).rows[0];
  assert.equal(row.status, "menunggu_verifikasi");
  const audit = (await db.query("SELECT count(*) FROM v9.audit_events WHERE action = 'payment_claim.submitted'")).rows[0];
  assert.equal(Number(audit.count), 1, "audit payment_claim.submitted");
}
assert.equal((await aksi.setPaymentChannelActive(kanalId, false, "Kanal diuji nonaktif")).ok, true);
{
  const aset2 = await buatAset();
  assert.equal((await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 100000, proofAssetId: aset2 })).ok, false, "kanal nonaktif menolak klaim baru");
}
console.log("PASS 3 — klaim (bukti, nominal, kanal aktif)");

/* ── 4. Verifikasi (runtime) ── */
console.log("=== 4. Verifikasi (runtime) ===");
// Klaim kedua dengan kanal aktif untuk diuji terima.
assert.equal((await aksi.setPaymentChannelActive(kanalId, true, "Dibuka kembali untuk uji verifikasi")).ok, true);
const aset3 = await buatAset("image/jpeg", "bukti-2.jpg");
const klaim2 = await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 600000, proofAssetId: aset3 });
assert.equal(klaim2.ok, true, klaim2.message);

// Verifikasi sendiri dilarang (approver ≠ creator).
{
  const hasil = await aksi.verifikasiKlaimPembayaran({ claimId: klaim2.claimId, accept: true, cashAccountId: register });
  assert.equal(hasil.ok, false, "penerima klaim tidak boleh memverifikasi klaimnya sendiri");
  assert.match(hasil.message, /tidak boleh memverifikasi klaimnya sendiri/);
}
globalThis.__tutStub.identity = { userId: userB, organizationId: org, permissions: ["field:usaha:business:write"] };

// Tolak klaim pertama beralasan.
assert.equal((await aksi.verifikasiKlaimPembayaran({ claimId: klaim1.claimId, accept: false, reason: "x" })).ok, false, "alasan tolak 3–500 wajib");
{
  const hasil = await aksi.verifikasiKlaimPembayaran({ claimId: klaim1.claimId, accept: false, reason: "Mutasi bank tidak ditemukan untuk nominal ini." });
  assert.equal(hasil.ok, true, hasil.message);
  const row = (await db.query("SELECT status, reject_reason, payment_id FROM v9.payment_channel_claims WHERE id = $1", [klaim1.claimId])).rows[0];
  assert.equal(row.status, "ditolak");
  assert.match(row.reject_reason, /Mutasi bank/);
  assert.equal(row.payment_id, null, "klaim ditolak tidak melahirkan pembayaran");
  assert.equal((await aksi.verifikasiKlaimPembayaran({ claimId: klaim1.claimId, accept: false, reason: "Ulang" })).ok, false, "klaim sudah diputuskan tidak berubah");
}

// Terima klaim kedua → pembayaran tercatat.
assert.equal((await aksi.verifikasiKlaimPembayaran({ claimId: klaim2.claimId, accept: true })).ok, false, "terima butuh register tujuan");
{
  const hasil = await aksi.verifikasiKlaimPembayaran({ claimId: klaim2.claimId, accept: true, cashAccountId: register });
  assert.equal(hasil.ok, true, hasil.message);
  const klaimRow = (await db.query("SELECT status, payment_id, verified_by::text AS verified_by FROM v9.payment_channel_claims WHERE id = $1", [klaim2.claimId])).rows[0];
  assert.equal(klaimRow.status, "diterima");
  assert.equal(klaimRow.verified_by, userB);
  assert.ok(klaimRow.payment_id, "klaim terkaitkan ke pembayaran");
  const bayarRow = (await db.query("SELECT amount, payment_reference FROM v9.business_order_payments WHERE id = $1", [klaimRow.payment_id])).rows[0];
  assert.equal(Number(bayarRow.amount), 600000, "pembayaran tercatat sebesar klaim");
  assert.equal(bayarRow.payment_reference, "QRIS KWT", "referensi = label kanal");
  const audit = (await db.query("SELECT count(*) FROM v9.audit_events WHERE action IN ('payment_claim.approved','business_order_payment.recorded')")).rows[0];
  assert.equal(Number(audit.count), 2, "audit klaim diterima + pembayaran tercatat");
}

// Batas total pesanan: sisa 400.000 — klaim 500.000 ditolak jujur.
globalThis.__tutStub.identity = { userId: userA, organizationId: org, permissions: ["pos:sell", "field:usaha:manage", "field:usaha:business:write"] };
const aset4 = await buatAset("image/png", "bukti-3.png");
const klaim3 = await aksi.ajukanKlaimPembayaran({ orderId: pesanan, channelId: kanalId, amount: 500000, proofAssetId: aset4 });
assert.equal(klaim3.ok, true, klaim3.message);
globalThis.__tutStub.identity = { userId: userB, organizationId: org, permissions: ["field:usaha:business:write"] };
{
  const hasil = await aksi.verifikasiKlaimPembayaran({ claimId: klaim3.claimId, accept: true, cashAccountId: register });
  assert.equal(hasil.ok, false, "pembayaran melebihi total pesanan ditolak");
  assert.match(hasil.message, /register|total|tagihan/);
  assert.equal(Number((await db.query("SELECT count(*) FROM v9.business_order_payments")).rows[0].count), 1, "tidak ada pembayaran tambahan yang lahir");
}
console.log("PASS 4 — verifikasi (pemisahan tugas, tolak beralasan, catat pembayaran, batas total)");

/* ── 5. Kawat sumber ── */
console.log("=== 5. Kawat sumber ===");
const migrasi = read("../db/migrations/0119_digital_payment_channels.sql");
assert.match(migrasi, /'sha256:digital-payment-channels-20261230'/);
assert.match(migrasi, /GRANT SELECT, INSERT, UPDATE ON v9\.payment_channels TO v9_app/);
assert.match(migrasi, /payment_id IS NOT NULL/);

const aksiSrc = read("../src/app/actions/pembayaran-digital.ts");
assert.equal(aksiSrc.split("\n")[0], '"use server";');
assert.match(aksiSrc, /tidak boleh memverifikasi klaimnya sendiri/);
assert.match(aksiSrc, /payment_claim\.approved/);
assert.match(aksiSrc, /payment_claim\.rejected/);
assert.match(aksiSrc, /business_order_payment\.recorded/);

const consoleSrc = read("../src/components/pembayaran-console.tsx");
assert.match(consoleSrc, /Klaim bukan pembayaran/);
assert.match(consoleSrc, /mutasi/);
assert.match(consoleSrc, /bukti-bayar/);

const filesSrc = read("../src/app/api/files/[id]/route.ts");
assert.match(filesSrc, /bukti-bayar/);
assert.match(filesSrc, /field:usaha:business:write/);
assert.match(filesSrc, /"qris"/);

const navSrc = read("../src/config/field-nav.ts");
assert.match(navSrc, /key: "pembayaran", label: "Pembayaran Digital"/);
assert.match(navSrc, /"pembayaran"\) return field\.slug === "usaha"/);
const pageSrc = read("../src/app/app/(area)/bidang/[field]/[section]/page.tsx");
assert.match(pageSrc, /section === "pembayaran"/);
assert.match(pageSrc, /FieldPembayaranSection/);
const dataSrc = read("../src/lib/pembayaran-data.ts");
assert.match(dataSrc, /menunggu_verifikasi/);
assert.match(dataSrc, /display_name/);
console.log("PASS 5 — kawat sumber (nav, dispatch, guard, label jujur)");

console.log("ALL 5 PARTS PASS");
