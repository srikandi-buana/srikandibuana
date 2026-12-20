/**
 * test-analitik-cerdas.mjs — Analitik cerdas (langkah 43).
 * Menguji skema 0113 + proyeksi panen statistik (fungsi murni, jujur saat
 * data kurang) + deteksi anomali keuangan (aturan transparan, minim palsu)
 * + pemuat data SQL nyata + aksi ringkasan AI (log status jujur) + kawat.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata ── */
const db = new PGlite();
globalThis.__anDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__anDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const llmStubUrl = moduleUrl(`export async function kirimPesanLLM(pesan){globalThis.__anPesan=pesan;const r=globalThis.__anLLM;return r.status==="ok"?{status:"ok",jawaban:"Ringkasan uji dari data.",model:"uji"}:r.status==="failed"?{status:"failed",reason:"Layanan AI merespons 502."}:{status:"unavailable",reason:"Koneksi ke layanan AI gagal."};}`);
globalThis.__anLLM = { status: "ok" };

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0011_agriculture_production_records.sql",
  "0017_native_finance_journal_core.sql",
  "0113_analytics_runs.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name='0113_analytics_runs.sql'")).rows[0].n, 1, "ledger 0113 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='analytics_runs'")).rows[0].n, 1, "tabel analytics_runs terpasang");
console.log("PASS 1/5 skema 0113 termuat (analytics_runs + ledger)");

/* ── 2. Proyeksi panen (fungsi murni) ── */
const analitik = await import(moduleUrl(read("../src/lib/analitik.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/llm"), JSON.stringify(llmStubUrl))));

let hasil = analitik.prediksiPanenDariDeret("Cabai", [
  { periode: "2026-08", beratKg: 100 }, { periode: "2026-09", beratKg: 200 }, { periode: "2026-10", beratKg: 300 },
]);
assert.equal(hasil.status, "ok");
assert.equal(hasil.sampel, 3);
assert.equal(Math.round(hasil.trenPerPeriode), 100, "tren linear +100 kg/periode");
assert.equal(Math.round(hasil.proyeksiKg), 400, "proyeksi = ekstrapolasi tren (bukan karangan)");
assert.equal(Math.round(hasil.rentangBawah), 400, "deret mulus → rentang = proyeksi");

hasil = analitik.prediksiPanenDariDeret("Padi", [
  { periode: "2026-07", beratKg: 500 }, { periode: "2026-08", beratKg: 500 },
  { periode: "2026-09", beratKg: 500 }, { periode: "2026-10", beratKg: 500 },
]);
assert.equal(Math.round(hasil.proyeksiKg), 500, "deret datar → proyeksi = rerata");
assert.equal(Math.round(hasil.trenPerPeriode), 0);

hasil = analitik.prediksiPanenDariDeret("Melon", [{ periode: "2026-10", beratKg: 50 }]);
assert.equal(hasil.status, "unavailable", "data < 3 periode tidak dipaksakan");
assert.match(hasil.reason, /minimal 3 periode/);
console.log("PASS 2/5 proyeksi panen: tren jujur, rentang wajar, data kurang = unavailable");

/* ── 3. Deteksi anomali (fungsi murni) ── */
const normal = Array.from({ length: 10 }, (_, i) => ({
  tanggal: `2026-10-${String(i * 2 + 1).padStart(2, "0")}`,
  deskripsi: `Transaksi rutin ${i}`, nominal: 100_000, referensi: `JU/2026/${String(i + 1).padStart(6, "0")}`,
}));
let anomali = analitik.deteksiAnomaliDariJurnal(normal);
assert.equal(anomali.status, "ok");
assert.equal(anomali.indikasi.length, 0, "seri normal → tanpa indikasi palsu");
assert.equal(anomali.median, 100_000);

const bergejala = [
  { tanggal: "2026-10-01", deskripsi: "Beli benih", nominal: 100_000, referensi: "JU/2026/000001" },
  { tanggal: "2026-10-03", deskripsi: "beli benih", nominal: 100_000, referensi: "JU/2026/000002" },
  { tanggal: "2026-10-10", deskripsi: "Bayar sewa", nominal: 120_000, referensi: "JU/2026/000003" },
  { tanggal: "2026-10-20", deskripsi: "Renovasi pos", nominal: 2_400_000, referensi: "JU/2026/000004" },
];
anomali = analitik.deteksiAnomaliDariJurnal(bergejala);
assert.equal(anomali.status, "ok");
const lonjakan = anomali.indikasi.filter((i) => i.aturan === "lonjakan_nominal");
const duplikat = anomali.indikasi.filter((i) => i.aturan === "kemungkinan_duplikat");
assert.equal(lonjakan.length, 1);
assert.equal(lonjakan[0].severity, "tinggi", "≥10× median → severity tinggi");
assert.equal(duplikat.length, 1, "deskripsi+nominal identik ≤7 hari terdeteksi (beda kapital dianggap sama)");
assert.equal(duplikat[0].referensi, "JU/2026/000002");

const jauh = analitik.deteksiAnomaliDariJurnal([
  { tanggal: "2026-10-01", deskripsi: "Beli benih", nominal: 100_000, referensi: "A" },
  { tanggal: "2026-10-30", deskripsi: "Beli benih", nominal: 100_000, referensi: "B" },
]);
assert.equal(jauh.indikasi.filter((i) => i.aturan === "kemungkinan_duplikat").length, 0, "jeda >7 hari bukan duplikat");
assert.equal(analitik.deteksiAnomaliDariJurnal([]).status, "unavailable", "tanpa transaksi → unavailable jujur");
console.log("PASS 3/5 anomali: normal bersih, lonjakan & duplikat terdeteksi, jeda jauh aman");

/* ── 4. Pemuat SQL + aksi ringkasan AI ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const user = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('analitik@example.test','x','active') RETURNING id")).rows[0].id;

const plot = (await db.query("INSERT INTO v9.agriculture_plots (organization_id, plot_code, owner_label, village, commodity, area_ha) VALUES ($1,'P-01','Bu Sari','Sisemut','Cabai',0.5) RETURNING id", [org])).rows[0].id;
const siklus = (await db.query("INSERT INTO v9.agriculture_cycles (organization_id, plot_id, crop_name, status, harvested_on) VALUES ($1,$2,'Cabai','harvested', now()::date) RETURNING id", [org, plot])).rows[0].id;
for (const [bulanLalu, berat] of [[3, 100], [2, 200], [1, 300]]) {
  await db.query("INSERT INTO v9.agriculture_harvests (organization_id, plot_id, cycle_id, harvest_date, commodity, weight_kg, recorded_by_label) VALUES ($1,$2,$3, (date_trunc('month', now()) - make_interval(months => $4))::date + 10, 'Cabai', $5, 'Uji')", [org, plot, siklus, bulanLalu, berat]);
}
const peta = await analitik.muatPanenOrganisasi(org);
assert.equal(peta.get("Cabai").length, 3, "pemuat panen membaca SQL nyata (3 periode)");
assert.equal(Math.round(analitik.prediksiPanenDariDeret("Cabai", peta.get("Cabai")).proyeksiKg), 400);

const jurnal = (ref, tanggalHariLalu, deskripsi, nominal, kunci) => db.query(
  "INSERT INTO v9.finance_journals (organization_id, journal_date, description, source_type, status, total_debit, total_credit, idempotency_key, created_by, submitted_by, submitted_at, approved_by, approved_at, posted_by, posted_at) VALUES ($1, (now()::date - $2::int), $3, 'manual', 'posted', $4, $4, $5, $6, $6, now(), $6, now(), $6, now())",
  [org, tanggalHariLalu, deskripsi, nominal, kunci, user],
);
await jurnal("1", 30, "Beli benih", 100_000, "an-uji-0001");
await jurnal("2", 28, "beli benih", 100_000, "an-uji-0002");
await jurnal("3", 20, "Bayar sewa", 100_000, "an-uji-0003");
await jurnal("4", 5, "Renovasi pos", 5_000_000, "an-uji-0004");
const transaksi = await analitik.muatJurnalOrganisasi(org, 6);
assert.equal(transaksi.length, 4, "pemuat jurnal hanya mengambil status posted 6 bulan");
const hasilAnomali = analitik.deteksiAnomaliDariJurnal(transaksi);
assert.equal(hasilAnomali.indikasi.filter((i) => i.aturan === "lonjakan_nominal").length, 1);
assert.equal(hasilAnomali.indikasi.filter((i) => i.aturan === "kemungkinan_duplikat").length, 1);

// Aksi ringkasan AI — sukses
globalThis.__anIdentity = { userId: user, organizationId: org };
const sessionStubUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__anIdentity;}`);
const revalidateStubUrl = moduleUrl(`export function revalidatePath(){}`);
const subsStubUrl = moduleUrl(`export async function cekModulLangganan(){return {ok:true,alasan:"",tier:"lembaga",status:"aktif"};}`);
const actionUrl = moduleUrl(read("../src/app/actions/analitik.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionStubUrl))
  .replace(quote("@/lib/analitik"), JSON.stringify(moduleUrl(read("../src/lib/analitik.ts")
    .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
    .replace(quote("@/lib/llm"), JSON.stringify(llmStubUrl)))))
  .replace(quote("next/cache"), JSON.stringify(revalidateStubUrl))
  .replace(quote("@/lib/subscription"), JSON.stringify(subsStubUrl)));
const aksi = await import(actionUrl);

let state = await aksi.buatRingkasanAnalitik(null, new FormData());
assert.equal(state.ok, true);
assert.equal(state.status, "sent");
assert.match(globalThis.__anPesan[1].isi, /Cabai/, "prompt AI memuat angka data nyata");
assert.match(globalThis.__anPesan[1].isi, /proyeksi periode berikutnya 400 kg/, "angka proyeksi diteruskan apa adanya");
assert.equal((await db.query("SELECT status FROM v9.analytics_runs WHERE organization_id=$1", [org])).rows[0].status, "sent", "keluaran AI tercatat");

// Aksi — AI tidak tersedia → log jujur, tanpa ringkasan palsu
globalThis.__anLLM = { status: "unavailable" };
state = await aksi.buatRingkasanAnalitik(null, new FormData());
assert.equal(state.ok, false);
assert.match(state.message, /tidak tersedia/);
const baris = (await db.query("SELECT status, content FROM v9.analytics_runs WHERE organization_id=$1 ORDER BY created_at DESC", [org])).rows;
assert.equal(baris[0].status, "unavailable");
assert.match(baris[0].content, /tidak dapat menyusun ringkasan/, "isi log = teks jujur, bukan karangan");
console.log("PASS 4/5 SQL nyata + aksi: angka diteruskan, status AI dicatat jujur");

/* ── 5. Kawat ── */
assert.match(read("../src/app/actions/analitik.ts"), /^"use server";/, 'baris 1 "use server"');
const sumberHalaman = read("../src/app/app/(area)/pengurus/analitik/page.tsx");
assert.match(sumberHalaman, /requireIdentity\("organization:read"\)/, "halaman dijaga organization:read");
assert.match(sumberHalaman, /prediksiPanenDariDeret/, "halaman memakai proyeksi statistik");
assert.match(sumberHalaman, /deteksiAnomaliDariJurnal/, "halaman memakai deteksi anomali");
assert.match(read("../src/lib/analitik.ts"), /JANGAN mengarang/, "persona AI dilarang mengarang");
assert.match(read("../src/config/apps.ts"), /Analitik Cerdas/, "pintasan pengurus memuat Analitik Cerdas");
assert.match(read("../src/app/app/(area)/pengurus/analitik/ringkasan-panel.tsx"), /buatRingkasanAnalitik/, "panel memanggil aksi ringkasan");
console.log("PASS 5/5 kawat: use server, guard, aturan jujur, navigasi");
