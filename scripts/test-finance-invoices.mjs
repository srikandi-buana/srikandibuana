/**
 * test-finance-invoices.mjs — Rincian Faktur (sub-ledger pihak ketiga,
 * migrasi 0097): validasi murni rincian baris & jadwal termin, umur tagihan
 * (aging), plus server action NYATA (buatInvoice, bayarTerminInvoice,
 * batalkanInvoice) terhadap PostgreSQL (PGlite) dengan migrasi nyata
 * 0001+0097, guard trigger imutabel, gerbang izin, dan audit. Pencatatan
 * faktur hanya mencatat tagihan — tidak ada perubahan saldo buku besar.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Lib murni: validasi rincian baris, jadwal termin, umur tagihan ── */
const lib = await import(moduleUrl(read("../src/lib/invoice-aging.ts")));
const { bulat2, tanggalIsoSah, selisihHari, validasiBarisFaktur, validasiTermin, umurTagihan, ringkasanPerPihak } = lib;

assert.equal(bulat2(2.005), 2.01, "pembulatan 2 desimal deterministik");
assert.equal(bulat2(2750002.5), 2750002.5);
assert.equal(tanggalIsoSah("2026-02-28"), true);
assert.equal(tanggalIsoSah("2026-02-30"), false, "tanggal tak wajar ditolak");
assert.equal(tanggalIsoSah("2026-13-01"), false);
assert.equal(tanggalIsoSah("01/12/2026"), false);
assert.equal(selisihHari("2026-09-16", "2026-12-16"), 91);
assert.equal(selisihHari("2026-12-16", "2026-12-16"), 0);

const barisOk = validasiBarisFaktur([
  { deskripsi: "Sewa aula", qty: 2, unitPrice: 1250000 },
  { deskripsi: "Konsumsi", qty: 10, unitPrice: 25000 },
]);
assert.deepEqual(barisOk.galat, []);
assert.equal(barisOk.total, 2750000, "total = Σ round(qty × harga satuan)");
assert.equal(barisOk.jumlah, 2);
assert.equal(validasiBarisFaktur([{ deskripsi: "X", qty: 3, unitPrice: 333.33 }]).total, 999.99, "pembulatan nilai baris tepat 2 desimal");
assert.equal(validasiBarisFaktur([]).galat.length, 1, "rincian wajib 1–50 baris");
assert.equal(validasiBarisFaktur(Array.from({ length: 51 }, (_, i) => ({ deskripsi: `Baris ${i}`, qty: 1, unitPrice: 100 }))).galat.length, 1);
assert.match(validasiBarisFaktur([{ deskripsi: "X", qty: 0, unitPrice: 100 }]).galat[0], /qty/, "qty nol ditolak");
assert.match(validasiBarisFaktur([{ deskripsi: "X", qty: -2, unitPrice: 100 }]).galat[0], /qty/);
assert.match(validasiBarisFaktur([{ deskripsi: "X", qty: "2", unitPrice: 100 }]).galat[0], /qty/, "tipe salah ditolak");
assert.match(validasiBarisFaktur([{ deskripsi: "", qty: 1, unitPrice: 100 }]).galat[0], /deskripsi/);
assert.match(validasiBarisFaktur([{ deskripsi: "X", qty: 1, unitPrice: 0.001 }]).galat[0], /harga satuan/, "lebih dari 2 desimal ditolak");

const totalUji = 2750000;
const terminOk = validasiTermin([
  { dueDate: "2026-12-15", amount: 1500000 },
  { dueDate: "2027-01-15", amount: 1250000 },
], totalUji, "2026-12-01");
assert.deepEqual(terminOk.galat, []);
assert.equal(terminOk.jumlah, 2);
assert.match(validasiTermin([{ dueDate: "2026-12-15", amount: 1 }], totalUji, "2026-12-01").galat[0], /wajib sama/, "jumlah termin wajib = total faktur");
assert.match(validasiTermin([{ dueDate: "2026-11-30", amount: totalUji }], totalUji, "2026-12-01").galat[0], /jatuh tempo/, "jatuh tempo tidak boleh sebelum tanggal faktur");
assert.equal(validasiTermin(Array.from({ length: 25 }, () => ({ dueDate: "2026-12-31", amount: 1 })), 25, "2026-12-01").galat.length, 1, "termin wajib 1–24");
assert.equal(validasiTermin([{ dueDate: "2026-12-15", amount: totalUji }], totalUji, "2026-12-01").galat.length, 0);

const hariIni = "2026-12-16";
const umur = umurTagihan([
  { dueDate: "2027-01-10", amount: 100, paidAt: null },
  { dueDate: "2026-12-16", amount: 200, paidAt: null },
  { dueDate: "2026-11-16", amount: 300, paidAt: null },
  { dueDate: "2026-11-15", amount: 400, paidAt: null },
  { dueDate: "2026-09-18", amount: 500, paidAt: null },
  { dueDate: "2026-09-17", amount: 600, paidAt: null },
  { dueDate: "2026-09-16", amount: 700, paidAt: null },
  { dueDate: "2026-01-01", amount: 9999, paidAt: "2026-01-05T10:00:00Z" },
], hariIni);
assert.equal(umur.belumJatuhTempo, 100, "jatuh tempo mendatang = belum jatuh tempo");
assert.equal(umur.terlambat0_30, 500, "0 dan 30 hari terlambat = bucket 0–30");
assert.equal(umur.terlambat31_60, 400);
assert.equal(umur.terlambat61_90, 1100, "61–90 hari termasuk batas 90");
assert.equal(umur.terlambat90Lebih, 700, "91 hari = bucket >90");
assert.equal(umur.sisa, 2800, "termin lunas tidak dihitung");

const invoiceUji = [
  { id: "a", invoiceNo: "INV-1", direction: "piutang", counterparty: "PT Sinar", invoiceDate: "2026-12-01", description: "x", total: 3000, sisa: 2000, status: "terbuka",
    lines: [], terms: [{ id: "t1", termNo: 1, dueDate: "2026-12-10", amount: 1000, paidAt: null, paidNote: null }, { id: "t2", termNo: 2, dueDate: "2026-11-01", amount: 2000, paidAt: null, paidNote: null }] },
  { id: "b", invoiceNo: "INV-2", direction: "piutang", counterparty: "PT Sinar", invoiceDate: "2026-12-01", description: "x", total: 500, sisa: 500, status: "batal",
    lines: [], terms: [{ id: "t3", termNo: 1, dueDate: "2026-12-20", amount: 500, paidAt: null, paidNote: null }] },
  { id: "c", invoiceNo: "INV-3", direction: "utang", counterparty: "CV Bina", invoiceDate: "2026-12-01", description: "x", total: 800, sisa: 0, status: "lunas",
    lines: [], terms: [{ id: "t4", termNo: 1, dueDate: "2026-12-05", amount: 800, paidAt: "2026-12-06T00:00:00Z", paidNote: null }] },
];
const perPihak = ringkasanPerPihak(invoiceUji, hariIni);
assert.equal(perPihak.length, 2, "faktur batal tidak masuk ringkasan per pihak");
const pihakSinar = perPihak.find((baris) => baris.pihak === "PT Sinar");
assert.equal(pihakSinar.jumlahFaktur, 1, "faktur batal tidak dihitung");
assert.equal(pihakSinar.sisa, 2000);
assert.equal(pihakSinar.terlambatTerlama, 45, "keterlambatan terlama dari termin belum dibayar");
console.log("PASS 1/4 lib murni: validasi rincian baris & termin (Σ = total), umur tagihan 5 bucket, ringkasan per pihak");

/* ── 2. Skema nyata 0001+0097 ── */
const db = new PGlite();
globalThis.__invoiceDb = db;
globalThis.__invoiceStub = { identity: null, fail: false };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const f=globalThis.__invoiceStub;if(f.fail)throw Error('Fixture unavailable');return (await globalThis.__invoiceDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__invoiceStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const libUrl = moduleUrl(read("../src/lib/invoice-aging.ts"));

await db.exec("CREATE ROLE v9_app");
await db.exec(read("../db/migrations/0001_v9_identity_and_membership.sql"));
await db.exec(read("../db/migrations/0097_finance_invoices.sql"));

const actions = await import(moduleUrl(read("../src/app/actions/finance-invoices.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/invoice-aging"), JSON.stringify(libUrl))));
const { buatInvoice, bayarTerminInvoice, batalkanInvoice } = actions;

const jumlahKolom = async (tabel, harap) => {
  const rows = await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name=$1`, [tabel]);
  assert.equal(rows.rows.length, harap, `tabel ${tabel} lengkap ${harap} kolom`);
};
await jumlahKolom("finance_invoices", 12);
await jumlahKolom("finance_invoice_lines", 9);
await jumlahKolom("finance_invoice_terms", 9);
const grants = await db.query(`SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE table_schema='v9' AND grantee='v9_app' AND table_name LIKE 'finance_invoice%'`);
for (const tabel of ["finance_invoices", "finance_invoice_lines", "finance_invoice_terms"]) {
  for (const hak of ["SELECT", "INSERT", "UPDATE"]) {
    assert.ok(grants.rows.some((row) => row.table_name === tabel && row.privilege_type === hak), `v9_app ${hak} ${tabel}`);
  }
}
const indeks = await db.query(`SELECT indexdef FROM pg_indexes WHERE schemaname='v9' AND tablename IN ('finance_invoices','finance_invoice_lines','finance_invoice_terms')`);
assert.ok(indeks.rows.some((row) => /UNIQUE/.test(row.indexdef) && row.indexdef.includes("invoice_no")), "nomor faktur unik per organisasi");
assert.ok(indeks.rows.some((row) => /UNIQUE/.test(row.indexdef) && row.indexdef.includes("line_number")), "nomor rincian unik per faktur");
assert.ok(indeks.rows.some((row) => /UNIQUE/.test(row.indexdef) && row.indexdef.includes("term_number")), "nomor termin unik per faktur");
console.log("PASS 2/4 skema 0097: 12+9+9 kolom, grants v9_app penuh, kunci unik nomor faktur/rincian/termin");

/* ── 3. Aksi nyata: catat faktur, bayar termin, auto lunas, batalkan, gerbang ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Faktur') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-faktur@contoh.test','x') RETURNING id", [orang])).rows[0].id;
await db.query("INSERT INTO v9.role_assignments(organization_id, user_id, role_key) VALUES ($1,$2,'treasurer')", [org, akun]);

const identitas = { userId: akun, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:accounts:write"] };
globalThis.__invoiceStub.identity = identitas;

const formBuat = (over = {}) => {
  const form = new FormData();
  form.set("direction", over.direction ?? "piutang");
  form.set("invoice_no", over.invoiceNo ?? "INV/2026/001");
  form.set("counterparty_name", over.counterparty ?? "PT Sinar Tani");
  form.set("invoice_date", over.invoiceDate ?? "2026-12-01");
  form.set("description", over.description ?? "Sewa aula rapat anggota");
  form.set("lines_json", over.lines ?? JSON.stringify([
    { deskripsi: "Sewa aula", qty: 2, unitPrice: 1250000 },
    { deskripsi: "Konsumsi", qty: 10, unitPrice: 25000 },
  ]));
  form.set("terms_json", over.terms ?? JSON.stringify([
    { dueDate: "2026-12-15", amount: 1500000 },
    { dueDate: "2027-01-15", amount: 1250000 },
  ]));
  return form;
};

const dibuat = await buatInvoice({ ok: false, message: "" }, formBuat());
assert.equal(dibuat.ok, true, dibuat.message);
assert.match(dibuat.message, /INV\/2026\/001 tercatat — 2 rincian, 2 termin/);
const faktur1 = (await db.query(`SELECT id, total_amount::text, status FROM v9.finance_invoices WHERE organization_id=$1 AND invoice_no='INV/2026/001'`, [org])).rows[0];
assert.equal(faktur1.total_amount, "2750000.00", "total faktur = Σ rincian");
assert.equal(faktur1.status, "terbuka");
const rincian1 = (await db.query(`SELECT line_number, amount::text FROM v9.finance_invoice_lines WHERE invoice_id=$1 ORDER BY line_number`, [faktur1.id])).rows;
assert.deepEqual(rincian1.map((row) => row.amount), ["2500000.00", "250000.00"], "nilai baris = round(qty × harga satuan)");

const ganda = await buatInvoice({ ok: false, message: "" }, formBuat());
assert.equal(ganda.ok, false);
assert.match(ganda.message, /sudah dipakai/, "nomor faktur kembar ditolak");
const bedaTotal = await buatInvoice({ ok: false, message: "" }, formBuat({ invoiceNo: "INV/2026/X1", terms: JSON.stringify([{ dueDate: "2026-12-15", amount: 999 }]) }));
assert.equal(bedaTotal.ok, false);
assert.match(bedaTotal.message, /wajib sama/, "Σ termin ≠ total ditolak");
const tempoMundur = await buatInvoice({ ok: false, message: "" }, formBuat({ invoiceNo: "INV/2026/X2", terms: JSON.stringify([{ dueDate: "2026-11-30", amount: 2750000 }]) }));
assert.equal(tempoMundur.ok, false);
assert.match(tempoMundur.message, /jatuh tempo/, "jatuh tempo sebelum tanggal faktur ditolak");
const barisRusak = await buatInvoice({ ok: false, message: "" }, formBuat({ invoiceNo: "INV/2026/X3", lines: JSON.stringify([{ deskripsi: "X", qty: 0, unitPrice: 100 }]) }));
assert.equal(barisRusak.ok, false);
const totalNol = await buatInvoice({ ok: false, message: "" }, formBuat({ invoiceNo: "INV/2026/X4", lines: JSON.stringify([{ deskripsi: "X", qty: 1, unitPrice: 0 }]), terms: JSON.stringify([{ dueDate: "2026-12-15", amount: 0.01 }]) }));
assert.equal(totalNol.ok, false, "nilai baris nol ditolak");

globalThis.__invoiceStub.identity = { ...identitas, permissions: ["finance:read"] };
const tanpaIzin = await buatInvoice({ ok: false, message: "" }, formBuat({ invoiceNo: "INV/2026/X5" }));
assert.equal(tanpaIzin.ok, false);
assert.match(tanpaIzin.message, /bendahara/, "menulis faktur butuh finance:accounts:write");
globalThis.__invoiceStub.identity = identitas;

const terminIds = (await db.query(`SELECT id, term_number FROM v9.finance_invoice_terms WHERE invoice_id=$1 ORDER BY term_number`, [faktur1.id])).rows;
const formBayar = (termId, catatan = "") => {
  const form = new FormData();
  form.set("term_id", termId);
  if (catatan) form.set("paid_note", catatan);
  return form;
};
const bayarSatu = await bayarTerminInvoice({ ok: false, message: "" }, formBayar(terminIds[0].id, "Transfer BCA"));
assert.equal(bayarSatu.ok, true, bayarSatu.message);
assert.match(bayarSatu.message, /1 termin belum lunas/);
const bayarUlang = await bayarTerminInvoice({ ok: false, message: "" }, formBayar(terminIds[0].id));
assert.equal(bayarUlang.ok, false, "termin tidak boleh dibayar dua kali");
const batalDini = await batalkanInvoice({ ok: false, message: "" }, (() => { const f = new FormData(); f.set("invoice_id", faktur1.id); return f; })());
assert.equal(batalDini.ok, false, "faktur dengan termin terbayar tidak dapat dibatalkan");

const bayarDua = await bayarTerminInvoice({ ok: false, message: "" }, formBayar(terminIds[1].id));
assert.equal(bayarDua.ok, true, bayarDua.message);
assert.match(bayarDua.message, /faktur lunas/, "termin terakhir menandai faktur lunas");
assert.equal((await db.query(`SELECT status FROM v9.finance_invoices WHERE id=$1`, [faktur1.id])).rows[0].status, "lunas");

const dibuatDua = await buatInvoice({ ok: false, message: "" }, formBuat({
  invoiceNo: "INV/2026/002", direction: "utang", counterparty: "CV Bina Jaya",
  lines: JSON.stringify([{ deskripsi: " ATK kantor", qty: 4, unitPrice: 75000 }]),
  terms: JSON.stringify([{ dueDate: "2026-12-20", amount: 300000 }]),
}));
assert.equal(dibuatDua.ok, true, dibuatDua.message);
const faktur2 = (await db.query(`SELECT id FROM v9.finance_invoices WHERE invoice_no='INV/2026/002'`)).rows[0];
const dibatalkan = await batalkanInvoice({ ok: false, message: "" }, (() => { const f = new FormData(); f.set("invoice_id", faktur2.id); return f; })());
assert.equal(dibatalkan.ok, true, dibatalkan.message);
assert.match(dibatalkan.message, /dibatalkan/);
assert.equal((await db.query(`SELECT status FROM v9.finance_invoices WHERE id=$1`, [faktur2.id])).rows[0].status, "batal");
const terminBatal = (await db.query(`SELECT id FROM v9.finance_invoice_terms WHERE invoice_id=$1`, [faktur2.id])).rows[0];
const bayarBatal = await bayarTerminInvoice({ ok: false, message: "" }, formBayar(terminBatal.id));
assert.equal(bayarBatal.ok, false, "termin faktur batal tidak dapat dibayar");
const batalUlang = await batalkanInvoice({ ok: false, message: "" }, (() => { const f = new FormData(); f.set("invoice_id", faktur2.id); return f; })());
assert.equal(batalUlang.ok, false, "faktur batal tidak dibatalkan dua kali");
console.log("PASS 3/4 aksi nyata: catat faktur utuh, tolak nomor kembar/Σ beda/tempo mundur, bayar termin, auto lunas, batalkan, gerbang izin");

/* ── 4. Guard trigger + audit + ledger utuh ── */
await assert.rejects(
  db.query(`DELETE FROM v9.finance_invoices WHERE id=$1`, [faktur2.id]),
  /retained permanently/,
  "faktur tidak dapat dihapus",
);
await assert.rejects(
  db.query(`UPDATE v9.finance_invoices SET description='diubah' WHERE id=$1`, [faktur2.id]),
  /immutable/,
  "isi faktur tidak dapat diubah setelah dicatat",
);
await assert.rejects(
  db.query(`UPDATE v9.finance_invoices SET status='lunas' WHERE id=$1`, [faktur2.id]),
  /Invalid invoice status transition/,
  "batal tidak dapat berbalik menjadi lunas",
);
await assert.rejects(
  db.query(`UPDATE v9.finance_invoice_lines SET amount=1 WHERE invoice_id=$1`, [faktur1.id]),
  /cannot be changed/,
  "rincian baris faktur permanen",
);
await assert.rejects(
  db.query(`UPDATE v9.finance_invoice_terms SET paid_at=now() WHERE id=$1`, [terminIds[0].id]),
  /already paid/,
  "termin terbayar tidak dapat dibayar ulang",
);
await assert.rejects(
  db.query(`UPDATE v9.finance_invoice_terms SET due_date='2030-01-01' WHERE id=$1`, [terminBatal.id]),
  /immutable/,
  "jadwal termin permanen",
);
await db.query(`INSERT INTO v9.finance_invoice_terms(organization_id, invoice_id, term_number, due_date, amount) VALUES ($1,$2,3,'2027-06-30',1)`, [org, faktur1.id]);
await assert.rejects(
  db.query(`UPDATE v9.finance_invoice_terms SET paid_at=now() WHERE invoice_id=$1 AND term_number=3`, [faktur1.id]),
  /only accepted for open invoices/,
  "termin faktur lunas tidak dapat dibayar",
);

const auditRows = (await db.query(`SELECT action, entity_type, entity_id, after_state FROM v9.audit_events WHERE organization_id=$1 ORDER BY occurred_at`, [org])).rows;
const aksiAudit = auditRows.map((row) => row.action);
assert.ok(aksiAudit.filter((aksi) => aksi === "invoice.created").length >= 2, "audit invoice.created tercatat");
assert.equal(aksiAudit.filter((aksi) => aksi === "invoice_term.paid").length, 2, "audit invoice_term.paid per termin");
assert.equal(aksiAudit.filter((aksi) => aksi === "invoice.cancelled").length, 1, "audit invoice.cancelled tercatat");
assert.ok(auditRows.every((row) => row.entity_type === "invoice"), "semua audit ber-entity invoice");
assert.ok(auditRows.some((row) => row.action === "invoice.created" && row.after_state.invoice_no === "INV/2026/001"), "after_state membawa nomor faktur");

const ledger = (await db.query(`SELECT name FROM v9.schema_migrations ORDER BY name`)).rows.map((row) => row.name);
assert.deepEqual(ledger, ["0001_v9_identity_and_membership.sql", "0097_finance_invoices.sql"], "ledger migrasi utuh 0001+0097");
const tabelV9 = (await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='v9'`)).rows.map((row) => row.table_name);
for (const tabel of ["finance_invoices", "finance_invoice_lines", "finance_invoice_terms", "schema_migrations", "people", "organizations"]) {
  assert.ok(tabelV9.includes(tabel), `tabel ${tabel} ada`);
}
console.log("PASS 4/4 guard & audit: hapus/ubah faktur ditolak trigger, rincian & jadwal permanen, bayar ulang ditolak, audit lengkap, ledger utuh");
console.log("test-finance-invoices: ALL PASS");
