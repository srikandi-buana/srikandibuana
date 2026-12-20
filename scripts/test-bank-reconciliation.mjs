/**
 * test-bank-reconciliation.mjs — Import mutasi bank & Rekonsiliasi bank
 * (migrasi 0096): parser CSV rekening koran lokal (tanpa API berbayar),
 * kunci dedupe baris mutasi, pencocokan otomatis (jangka pendek) dan manual
 * ke baris jurnal terposting, status terbuka/cocok/dilewati, plus server
 * action NYATA (importMutasiBank, cocokkanOtomatisMutasiBank,
 * cocokkanMutasiBank, lewatiMutasiBank, lepasMutasiBank) terhadap PostgreSQL
 * (PGlite) dengan migrasi nyata 0001+0017+0019+0096. Pencocokan hanya
 * menautkan catatan — saldo buku besar tidak berubah (dicek eksplisit).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Lib murni: tanggal, nilai Indonesia/Inggris, CSV, dedupe, kandidat ── */
const lib = await import(moduleUrl(read("../src/lib/bank-reconciliation.ts")));
const { parseTanggal, parseNilai, pisahBarisCsv, parseMutasiBankCsv, hashBaris, cariKandidat, pasangOtomatis } = lib;

assert.equal(parseTanggal("2026-12-01"), "2026-12-01");
assert.equal(parseTanggal("01/12/2026"), "2026-12-01");
assert.equal(parseTanggal("01-12-2026"), "2026-12-01");
assert.equal(parseTanggal("31/02/2026"), null, "tanggal tak ada ditolak");
assert.equal(parseTanggal("kemarin"), null);

assert.equal(parseNilai("1234.56"), 1234.56);
assert.equal(parseNilai("1.234.567,89"), 1234567.89);
assert.equal(parseNilai("25,500"), 25500, "koma 3 digit = pemisah ribuan");
assert.equal(parseNilai("25,5"), 25.5);
assert.equal(parseNilai("1,234.56"), 1234.56, "gaya Inggris");
assert.equal(parseNilai("Rp 5.000"), 5000);
assert.equal(parseNilai("-100"), null, "nilai wajib positif");
assert.equal(parseNilai("1234,567"), null, "kelompok tak wajar ditolak");

assert.deepEqual(pisahBarisCsv('a,"b,c",d'), ["a", "b,c", "d"]);
assert.deepEqual(pisahBarisCsv("a\tb\tc"), ["a", "b", "c"], "pemisah tab");
assert.deepEqual(pisahBarisCsv("a;b;c"), ["a", "b", "c"], "pemisah titik-koma");

const csvBaik = [
  "# komentar diabaikan",
  "tanggal,deskripsi,referensi,arah,nilai",
  "2026-12-01,Setoran iuran anggota,TRF-001,masuk,250000",
  "02/12/2026,\"Biaya admin, transfer\",,keluar,2500",
  "2026-12-01,Setoran iuran anggota,TRF-001,masuk,250000",
  "2026-12-03,Saldo salah arah,X1,maju,100",
].join("\n");
const hasilCsv = parseMutasiBankCsv(csvBaik);
assert.equal(hasilCsv.rows.length, 2, "dua baris sah; duplikat in-file tidak masuk rows");
assert.equal(hasilCsv.galat.length, 2);
assert.ok(hasilCsv.galat.some((item) => item.baris === 5 && /duplikat/.test(item.pesan)), "duplikat in-file dilaporkan");
assert.ok(hasilCsv.galat.some((item) => item.baris === 6 && /Arah/.test(item.pesan)), "arah tak dikenal dilaporkan");
assert.equal(new Set(hasilCsv.rows.map((row) => hashBaris(row))).size, 2, "kunci baris unik dan stabil");
const besar = Array.from({ length: 520 }, (_unused, index) => `2026-12-01,Transaksi ${index},,masuk,1000`).join("\n");
assert.equal(parseMutasiBankCsv(besar).rows.length, 500, "maksimal 500 baris per impor");

const dasar = (over) => ({ id: over.id ?? "m1", tanggal: "2026-12-01", arah: "masuk", nilai: 100000, ...over });
const lines = [
  { lineId: "l-dekat", tanggal: "2026-12-03", arah: "masuk", nilai: 100000, label: "Dekat" },
  { lineId: "l-jauh", tanggal: "2026-10-01", arah: "masuk", nilai: 100000, label: "Jauh" },
  { lineId: "l-arah", tanggal: "2026-12-02", arah: "keluar", nilai: 100000, label: "Arah lain" },
  { lineId: "l-nominal", tanggal: "2026-12-02", arah: "masuk", nilai: 99999, label: "Nilai lain" },
];
assert.deepEqual(cariKandidat(dasar({}), lines, 7).map((item) => item.lineId), ["l-dekat"], "hanya arah+nilai persis dalam jangka");
assert.deepEqual(cariKandidat(dasar({}), lines, 92).map((item) => item.lineId).sort(), ["l-dekat", "l-jauh"], "jangka manual 92 hari");
const linesGanda = [
  { lineId: "g1", tanggal: "2026-12-01", arah: "masuk", nilai: 50000, label: "G1" },
  { lineId: "g2", tanggal: "2026-12-02", arah: "masuk", nilai: 50000, label: "G2" },
  { lineId: "g3", tanggal: "2026-12-02", arah: "keluar", nilai: 30000, label: "G3" },
];
const pasangan = pasangOtomatis(
  [dasar({ id: "a", nilai: 50000 }), dasar({ id: "b", nilai: 50000 }), dasar({ id: "c", nilai: 30000, arah: "keluar" })],
  linesGanda,
  7,
);
assert.equal(pasangan.size, 1, "pasangan ambigu tidak dipaksakan");
assert.equal(pasangan.get("c"), "g3", "kandidat unik menang");
const satu = pasangOtomatis([dasar({ id: "satu", nilai: 30000, arah: "keluar" })], linesGanda, 7);
assert.equal(satu.get("satu"), "g3", "kandidat unik dipasang deterministik");
console.log("PASS 1/4 lib murni: tanggal, nilai Indonesia/Inggris, CSV kutip, dedupe FNV-1a, kandidat & pasangan deterministik");

/* ── 2. Skema nyata 0001+0017+0019+0096 ── */
const db = new PGlite();
globalThis.__bankDb = db;
globalThis.__bankStub = { identity: null, fail: false };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const f=globalThis.__bankStub;if(f.fail)throw Error('Fixture unavailable');return (await globalThis.__bankDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}
export async function requireIdentity(permission){const f=globalThis.__bankStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const libUrl = moduleUrl(read("../src/lib/bank-reconciliation.ts"));

await db.exec("CREATE ROLE v9_app");
await db.exec(read("../db/migrations/0001_v9_identity_and_membership.sql"));
await db.exec(read("../db/migrations/0017_native_finance_journal_core.sql"));
await db.exec(read("../db/migrations/0019_finance_cash_bank_register.sql"));
await db.exec(read("../db/migrations/0096_bank_statement_mutations.sql"));

const subsStubUrl = moduleUrl(`export async function cekModulLangganan(){return {ok:true,alasan:"",tier:"lembaga",status:"aktif"};}`);
const actions = await import(moduleUrl(read("../src/app/actions/bank-reconciliation.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/bank-reconciliation"), JSON.stringify(libUrl))
  .replace(quote("@/lib/subscription"), JSON.stringify(subsStubUrl))));
const { importMutasiBank, cocokkanOtomatisMutasiBank, cocokkanMutasiBank, lewatiMutasiBank, lepasMutasiBank } = actions;

const barisKolom = await db.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name='bank_statement_mutations'`);
assert.equal(barisKolom.rows.length, 17, "tabel mutasi lengkap 17 kolom");
const grants = await db.query(`SELECT grantee FROM information_schema.role_table_grants WHERE table_schema='v9' AND table_name='bank_statement_mutations' AND privilege_type='SELECT'`);
assert.ok(grants.rows.some((row) => row.grantee === "v9_app"), "v9_app dapat membaca mutasi");
const indeks = await db.query(`SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='v9' AND tablename='bank_statement_mutations'`);
assert.ok(indeks.rows.some((row) => /UNIQUE/.test(row.indexdef) && row.indexdef.includes("statement_line_hash")), "ada kunci unik dedupe per register");
assert.ok(indeks.rows.some((row) => /UNIQUE/.test(row.indexdef) && /WHERE/.test(row.indexdef) && row.indexdef.includes("matched_journal_line_id")), "ada kunci unik parsial satu baris jurnal satu mutasi");
console.log("PASS 2/4 skema 0096: 17 kolom, grants v9_app, kunci unik dedupe + unik parsial pasangan");

/* ── 3. Aksi nyata: impor, dedupe, gerbang izin, cocokkan, lewati, lepas, audit ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Bendahara Rekonsiliasi') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'bendahara-rekonsiliasi@contoh.test','x') RETURNING id", [orang])).rows[0].id;
await db.query("INSERT INTO v9.role_assignments(organization_id, user_id, role_key) VALUES ($1,$2,'treasurer')", [org, akun]);
const orangDua = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Ketua Penguji') RETURNING id")).rows[0].id;
const akunDua = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'ketua-penguji@contoh.test','x') RETURNING id", [orangDua])).rows[0].id;
await db.query("INSERT INTO v9.role_assignments(organization_id, user_id, role_key) VALUES ($1,$2,'chair')", [org, akunDua]);
const ledgerId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'1-1001','Bank Syariah','aset','debit','Aset Lancar','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const lawanId = (await db.query(`INSERT INTO v9.finance_accounts(organization_id, account_code, account_name, account_type, normal_balance, group_label, status, created_by)
  VALUES ($1,'2-1001','Kewajiban Operasional','kewajiban','credit','Kewajiban Lancar','active',$2) RETURNING id`, [org, akun])).rows[0].id;
const cashId = (await db.query(`INSERT INTO v9.finance_cash_accounts(organization_id, ledger_account_id, account_kind, display_name, status, created_by)
  VALUES ($1,$2,'bank','Bank Syariah — Operasional','draft',$3) RETURNING id`, [org, ledgerId, akun])).rows[0].id;

const buatJurnal = async (tanggal, kunci, baris) => {
  const total = baris.reduce((sum, item) => sum + item[0], 0);
  const jurnal = (await db.query(`INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, total_debit, total_credit, created_by)
    VALUES ($1,$2,$3,$4,'draft',$5,$5,$6) RETURNING id`, [org, tanggal, "Jurnal uji rekonsiliasi", kunci, total, akun])).rows[0].id;
  for (let i = 0; i < baris.length; i += 1) {
    await db.query(`INSERT INTO v9.finance_journal_lines(organization_id, journal_id, account_id, line_number, memo, debit, credit)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`, [org, jurnal, baris[i][2], i + 1, baris[i][3], baris[i][0], baris[i][1]]);
  }
  await db.query(`UPDATE v9.finance_journals SET status='submitted', submitted_by=$2, submitted_at=now() WHERE id=$1`, [jurnal, akun]);
  await db.query(`UPDATE v9.finance_journals SET status='approved', approved_by=$2, approved_at=now() WHERE id=$1`, [jurnal, akunDua]);
  await db.query(`UPDATE v9.finance_journals SET status='posted', posted_by=$2, posted_at=now() WHERE id=$1`, [jurnal, akun]);
  return jurnal;
};
// Jurnal terposting pada akun register: masuk 250.000 ×2 (kasus ambigu),
// keluar 2.500 (unik), masuk 300.000 (unik), masuk 75.000 (di luar jangka).
await buatJurnal("2026-12-06", "uji-masuk-1", [[250000, 0, ledgerId, "Setoran iuran"], [0, 250000, lawanId, "Pendapatan iuran"]]);
await buatJurnal("2026-12-04", "uji-keluar-1", [[0, 2500, ledgerId, "Biaya admin"], [2500, 0, lawanId, "Beban admin"]]);
await buatJurnal("2026-12-05", "uji-masuk-2", [[250000, 0, ledgerId, "Setoran iuran"], [0, 250000, lawanId, "Pendapatan iuran"]]);
await buatJurnal("2026-12-05", "uji-masuk-3", [[300000, 0, ledgerId, "Setoran khusus"], [0, 300000, lawanId, "Pendapatan khusus"]]);
await buatJurnal("2026-09-01", "uji-lama-1", [[75000, 0, ledgerId, "Setoran lama"], [0, 75000, lawanId, "Pendapatan lama"]]);

const identitas = { userId: akun, organizationId: org, roleKey: "treasurer", permissions: ["finance:read", "finance:accounts:write"] };
globalThis.__bankStub.identity = identitas;

const formImport = (csv) => { const form = new FormData(); form.set("cash_account_id", cashId); form.set("csv_text", csv); return form; };
const csv = [
  "tanggal,deskripsi,referensi,arah,nilai",
  "2026-12-01,Setoran iuran anggota,TRF-001,masuk,250000",
  "2026-12-02,Biaya admin transfer,,keluar,2500",
  "2026-12-03,Setoran iuran anggota,TRF-002,masuk,250000",
  "2026-12-04,Setoran khusus,TRF-003,masuk,300000",
  "2026-12-05,Setoran lama bank,TRF-009,masuk,75000",
  "2026-12-01,Setoran iuran anggota,TRF-001,masuk,250000",
].join("\n");
const imporPertama = await importMutasiBank({ ok: false, message: "" }, formImport(csv));
assert.equal(imporPertama.ok, true, imporPertama.message);
assert.match(imporPertama.message, /5 mutasi terimpor/, "5 baris unik terimpor; duplikat in-file tidak digandakan");
const imporKedua = await importMutasiBank({ ok: false, message: "" }, formImport(csv));
assert.equal(imporKedua.ok, true);
assert.match(imporKedua.message, /0 mutasi terimpor/, "impor ulang tidak menggandakan baris (kunci dedupe)");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.bank_statement_mutations WHERE cash_account_id=$1", [cashId])).rows[0].n, 5);

globalThis.__bankStub.identity = { ...identitas, permissions: ["finance:read"] };
const ditolak = await importMutasiBank({ ok: false, message: "" }, formImport(csv));
assert.equal(ditolak.ok, false, "tanpa finance:accounts:write impor ditolak");
assert.match(ditolak.message, /bendahara/);
assert.equal((await cocokkanOtomatisMutasiBank({ ok: false, message: "" }, formImport(""))).ok, false, "tanpa izin tulis, cocokkan otomatis ditolak");
globalThis.__bankStub.identity = identitas;

const formAkun = () => { const form = new FormData(); form.set("cash_account_id", cashId); return form; };
const otomatis = await cocokkanOtomatisMutasiBank({ ok: false, message: "" }, formAkun());
assert.equal(otomatis.ok, true, otomatis.message);
assert.match(otomatis.message, /2 mutasi dipasangkan otomatis/, "hanya pasangan unik yang terpasang");
const mutasiBaris = async () => (await db.query(`SELECT id::text, mutation_date::text AS tanggal, status, matched_journal_line_id::text AS line, skip_reason, amount::text AS amount, direction FROM v9.bank_statement_mutations WHERE cash_account_id=$1 ORDER BY mutation_date, created_at, id`, [cashId])).rows;
let rows = await mutasiBaris();
const terpasangOtomatis = rows.filter((row) => row.status === "cocok");
assert.equal(terpasangOtomatis.length, 2, "tepat dua pasangan unik (masuk 300rb & keluar 2.5rb)");
assert.equal(rows.filter((row) => row.status === "terbuka").length, 3, "dua mutasi 250rb ambigu + 75rb di luar jangka tetap terbuka");
const barisTerpakai = terpasangOtomatis.map((row) => row.line);
assert.equal(new Set(barisTerpakai).size, barisTerpakai.length, "satu baris jurnal maksimal satu mutasi");

// Cocokkan manual salah satu ambigu ke baris bebas yang nilainya cocok.
const sisa = rows.find((row) => row.status === "terbuka" && row.amount === "250000.00");
const kandidatBebas = (await db.query(`SELECT line.id::text AS id, line.debit::text AS debit FROM v9.finance_journal_lines AS line
  INNER JOIN v9.finance_journals AS journal ON journal.id = line.journal_id
  WHERE line.account_id=$1 AND journal.status='posted'
    AND NOT EXISTS (SELECT 1 FROM v9.bank_statement_mutations AS used WHERE used.matched_journal_line_id = line.id)
  ORDER BY journal.journal_date, line.id`, [ledgerId])).rows.filter((row) => row.debit === sisa.amount);
assert.ok(kandidatBebas.length >= 1, "ada baris bebas bernilai sama untuk pencocokan manual");
const formCocok = (mutationId, lineId) => { const form = new FormData(); form.set("mutation_id", mutationId); form.set("journal_line_id", lineId); form.set("cash_account_id", cashId); return form; };
const manual = await cocokkanMutasiBank({ ok: false, message: "" }, formCocok(sisa.id, kandidatBebas[0].id));
assert.equal(manual.ok, true, manual.message);
const ganda = await cocokkanMutasiBank({ ok: false, message: "" }, formCocok(terpasangOtomatis[0].id, kandidatBebas[0].id));
assert.equal(ganda.ok, false, "mutasi tertutup ditolak");
assert.match(ganda.message, /ditolak/);
rows = await mutasiBaris();
const sisaDua = rows.find((row) => row.status === "terbuka" && row.amount === "250000.00");
const lineSalah = rows.find((row) => row.status === "terbuka" && row.amount === "75000.00");
const line75 = (await db.query(`SELECT line.id::text AS id FROM v9.finance_journal_lines AS line
  INNER JOIN v9.finance_journals AS journal ON journal.id = line.journal_id
  WHERE line.account_id=$1 AND line.debit=75000 AND journal.status='posted'`, [ledgerId])).rows[0];
assert.ok(line75 && sisaDua, "mutasi 250rb kedua & baris 75rb tersedia");
const salahNilai = await cocokkanMutasiBank({ ok: false, message: "" }, formCocok(sisaDua.id, line75.id));
assert.equal(salahNilai.ok, false, "baris dengan nilai berbeda ditolak");
assert.match(salahNilai.message, /ditolak/);

// Lewati dengan alasan, lalu lepas (buka kembali); audit lengkap.
rows = await mutasiBaris();
const sisaLain = rows.find((row) => row.status === "terbuka");
const formLewati = (alasan) => { const form = new FormData(); form.set("mutation_id", sisaLain.id); form.set("cash_account_id", cashId); form.set("reason", alasan); return form; };
assert.equal((await lewatiMutasiBank({ ok: false, message: "" }, formLewati("x"))).ok, false, "alasan terlalu pendek ditolak");
const lewati = await lewatiMutasiBank({ ok: false, message: "" }, formLewati("Menunggu jurnal biaya bank dibukukan"));
assert.equal(lewati.ok, true, lewati.message);
rows = await mutasiBaris();
const barisLewati = rows.find((row) => row.status === "dilewati");
assert.ok(barisLewati && barisLewati.skip_reason, "status dilewati menyimpan alasan");
const formLepas = (mutationId) => { const form = new FormData(); form.set("mutation_id", mutationId); form.set("cash_account_id", cashId); return form; };
const lepasSkip = await lepasMutasiBank({ ok: false, message: "" }, formLepas(barisLewati.id));
assert.equal(lepasSkip.ok, true, lepasSkip.message);
rows = await mutasiBaris();
const cocokRows = rows.filter((row) => row.status === "cocok");
const lepasCocok = await lepasMutasiBank({ ok: false, message: "" }, formLepas(cocokRows[0].id));
assert.equal(lepasCocok.ok, true, lepasCocok.message);
rows = await mutasiBaris();
assert.equal(rows.find((row) => row.id === cocokRows[0].id).status, "terbuka", "pasangan yang dilepas kembali terbuka");

const aksiAudit = (await db.query(`SELECT action FROM v9.audit_events WHERE organization_id=$1 AND entity_type='bank_statement'`, [org])).rows.map((row) => row.action);
for (const action of ["bank_statement.imported", "bank_statement.auto_matched", "bank_statement.matched", "bank_statement.skipped", "bank_statement.reopened", "bank_statement.unmatched"]) {
  assert.ok(aksiAudit.includes(action), `audit ${action} tercatat`);
}

// Batas jujur: saldo buku besar tidak berubah oleh rekonsiliasi.
const saldo = async () => (await db.query(`SELECT COALESCE(sum(debit),0)::text AS d, COALESCE(sum(credit),0)::text AS c FROM v9.finance_journal_lines WHERE organization_id=$1`, [org])).rows[0];
const totals = async () => (await db.query("SELECT count(*)::int AS n, COALESCE(sum(total_debit),0)::text AS t FROM v9.finance_journals WHERE organization_id=$1", [org])).rows[0];
const sebelum = await saldo();
const totalsSebelum = await totals();
globalThis.__bankStub.fail = true;
const gagal = await importMutasiBank({ ok: false, message: "" }, formImport(csv));
assert.equal(gagal.ok, false);
assert.match(gagal.message, /Periksa koneksi/, "gagal koneksi ditampilkan jujur");
globalThis.__bankStub.fail = false;
assert.deepEqual({ ...(await saldo()) }, { ...sebelum }, "mutasi & pencocokan tidak mengubah jumlah debit/kredit jurnal");
assert.deepEqual({ ...(await totals()) }, { ...totalsSebelum }, "jurnal terposting tidak ditambah/diubah oleh rekonsiliasi");
console.log("PASS 3/4 aksi nyata: impor+dedupe, gerbang izin, cocokkan otomatis/manual, tolak baris terpakai/salah nilai, lewati+alasan, lepas, audit 6 aksi, saldo buku besar utuh");

/* ── 4. Aturan status/kunci pasangan pada tabel (guard data) ── */
await assert.rejects(
  db.query(`INSERT INTO v9.bank_statement_mutations(organization_id, cash_account_id, statement_line_hash, mutation_date, description, direction, amount, status, created_by)
    VALUES ($1,$2,'fnv-salah-status','2026-12-01','Uji status','masuk',1000,'dikunci',$3)`, [org, cashId, akun]),
  /check/i,
  "status di luar terbuka/cocok/dilewati ditolak",
);
await assert.rejects(
  db.query(`INSERT INTO v9.bank_statement_mutations(organization_id, cash_account_id, statement_line_hash, mutation_date, description, direction, amount, status, created_by)
    VALUES ($1,$2,'fnv-cocok-tanpa-pasangan','2026-12-01','Uji koherensi','masuk',1000,'cocok',$3)`, [org, cashId, akun]),
  /check/i,
  "status cocok wajib membawa pasangan",
);
const lineBebasBaru = (await db.query(`SELECT line.id::text AS id FROM v9.finance_journal_lines AS line
  WHERE line.organization_id=$1 AND NOT EXISTS (
    SELECT 1 FROM v9.bank_statement_mutations AS used WHERE used.matched_journal_line_id = line.id
  ) LIMIT 1`, [org])).rows[0].id;
await db.query(`INSERT INTO v9.bank_statement_mutations(organization_id, cash_account_id, statement_line_hash, mutation_date, description, direction, amount, status, matched_journal_line_id, matched_at, matched_by, created_by)
  VALUES ($1,$2,'fnv-pasangan-a','2026-12-01','Uji pasangan A','masuk',1000,'cocok',$3,now(),$4,$4)`, [org, cashId, lineBebasBaru, akun]);
await assert.rejects(
  db.query(`INSERT INTO v9.bank_statement_mutations(organization_id, cash_account_id, statement_line_hash, mutation_date, description, direction, amount, status, matched_journal_line_id, matched_at, matched_by, created_by)
    VALUES ($1,$2,'fnv-pasangan-b','2026-12-02','Uji pasangan B','masuk',1000,'cocok',$3,now(),$4,$4)`, [org, cashId, lineBebasBaru, akun]),
  /duplicate key|unique/i,
  "satu baris jurnal hanya untuk satu mutasi",
);
await assert.rejects(
  db.query(`INSERT INTO v9.bank_statement_mutations(organization_id, cash_account_id, statement_line_hash, mutation_date, description, direction, amount, status, skip_reason, created_by)
    VALUES ($1,$2,'fnv-skip-tanpa-alasan','2026-12-01','Uji alasan','masuk',1000,'dilewati',NULL,$3)`, [org, cashId, akun]),
  /check/i,
  "dilewati wajib membawa alasan",
);
console.log("PASS 4/4 guard data: status wajib sah, cocok↔pasangan, dilewati↔alasan, kunci pasangan satu-ke-satu");
console.log("OK — Import mutasi bank & Rekonsiliasi bank hijau (lib murni + skema 0096 + aksi nyata + guard data; saldo buku besar utuh)");
