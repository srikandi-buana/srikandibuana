/**
 * test-laporan-ai.mjs — Bantuan AI untuk penyusunan laporan (langkah 45).
 * Menguji skema 0115 + pemuat ringkasan data nyata (periode deterministik)
 * + prompt berdasar angka (tanpa karangan) + aksi draf (status AI jujur,
 * kepemilikan, validasi) + kawat.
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
globalThis.__lapDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__lapDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const llmStubUrl = moduleUrl(`export async function kirimPesanLLM(pesan){globalThis.__lapPesan=pesan;const r=globalThis.__lapLLM;return r.status==="ok"?{status:"ok",jawaban:"Draf uji dari data sistem.",model:"uji"}:r.status==="failed"?{status:"failed",reason:"Layanan AI merespons 502."}:{status:"unavailable",reason:"Koneksi ke layanan AI gagal."};}`);
globalThis.__lapLLM = { status: "ok" };

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0009_field_applications_operational_core.sql",
  "0011_agriculture_production_records.sql",
  "0017_native_finance_journal_core.sql",
  "0115_report_drafts.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name='0115_report_drafts.sql'")).rows[0].n, 1, "ledger 0115 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='report_drafts'")).rows[0].n, 1, "tabel report_drafts terpasang");
console.log("PASS 1/5 skema 0115 termuat (report_drafts + ledger)");

/* ── 2. Pemuat ringkasan data (SQL nyata, periode 2026-11) ── */
const lap = await import(moduleUrl(read("../src/lib/laporan-ai.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/llm"), JSON.stringify(llmStubUrl))));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const user = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('laporan@example.test','x','active') RETURNING id")).rows[0].id;

const orang = (await db.query("INSERT INTO v9.people (full_name) VALUES ('Bu Sri') RETURNING id")).rows[0].id;
await db.query("INSERT INTO v9.memberships (organization_id, person_id, status) VALUES ($1,$2,'active')", [org, orang]);
await db.query("INSERT INTO v9.memberships (organization_id, person_id, status) VALUES ($1,$2,'left')", [org, (await db.query("INSERT INTO v9.people (full_name) VALUES ('Bu Ana') RETURNING id")).rows[0].id]);

await db.query("INSERT INTO v9.field_programs (organization_id, field_key, title, status) VALUES ($1,'pertanian','Kebun Cabai Bersama','active')", [org]);
await db.query("INSERT INTO v9.field_programs (organization_id, field_key, title, status) VALUES ($1,'pertanian','Rencana Draf','draft')", [org]);
await db.query("INSERT INTO v9.field_tasks (organization_id, field_key, title, status, completed_at) VALUES ($1,'pertanian','Siapkan lahan','selesai', now())", [org]);
await db.query("INSERT INTO v9.field_tasks (organization_id, field_key, title, status) VALUES ($1,'pertanian','Belanja bibit','belum')", [org]);
await db.query("INSERT INTO v9.field_activities (organization_id, field_key, title, activity_date, status) VALUES ($1,'pertanian','Arisan','2026-11-05','scheduled')", [org]);
await db.query("INSERT INTO v9.field_activities (organization_id, field_key, title, activity_date, status, completed_at) VALUES ($1,'pertanian','Panen raya','2026-11-20','completed', now())", [org]);
await db.query("INSERT INTO v9.field_activities (organization_id, field_key, title, activity_date, status, completed_at) VALUES ($1,'pertanian','Kegiatan Oktober','2026-10-05','completed', now())", [org]);

const jurnal = (tanggal, status, nominal, kunci) => db.query(
  "INSERT INTO v9.finance_journals (organization_id, journal_date, description, source_type, status, total_debit, total_credit, idempotency_key, created_by, submitted_by, submitted_at, approved_by, approved_at, posted_by, posted_at) VALUES ($1, $2, 'Mutasi uji', 'manual', $3, $4, $4, $5, $6, $6, now(), $6, now(), $6, now())",
  [org, tanggal, status, nominal, kunci, user],
);
await jurnal("2026-11-05", "posted", 100_000, "lap-uji-0001");
await jurnal("2026-11-18", "posted", 250_000, "lap-uji-0002");
await jurnal("2026-11-10", "draft", 999_999, "lap-uji-0003");
await jurnal("2026-10-05", "posted", 888_888, "lap-uji-0004");

const plot = (await db.query("INSERT INTO v9.agriculture_plots (organization_id, plot_code, owner_label, village, commodity, area_ha) VALUES ($1,'P-LAP','Bu Sri','Sisemut','Cabai',0.4) RETURNING id", [org])).rows[0].id;
const siklus = (await db.query("INSERT INTO v9.agriculture_cycles (organization_id, plot_id, crop_name, status, harvested_on) VALUES ($1,$2,'Cabai','harvested', now()::date) RETURNING id", [org, plot])).rows[0].id;
const panen = (tanggal, komoditas, berat) => db.query(
  "INSERT INTO v9.agriculture_harvests (organization_id, plot_id, cycle_id, harvest_date, commodity, weight_kg, recorded_by_label) VALUES ($1,$2,$3,$4,$5,$6,'Uji')",
  [org, plot, siklus, tanggal, komoditas, berat],
);
await panen("2026-11-06", "Cabai", 100);
await panen("2026-11-21", "Cabai", 50);
await panen("2026-11-10", "Padi", 300);
await panen("2026-10-10", "Padi", 999);

const ringkas = await lap.muatRingkasanDataLaporan(org, "2026-11");
assert.equal(ringkas.anggotaAktif, 1, "hanya anggota aktif yang dihitung");
assert.equal(ringkas.kegiatan, 2, "kegiatan periode ini saja (bukan Oktober)");
assert.equal(ringkas.programBerjalan, 1, "hanya program planned/active");
assert.equal(ringkas.tugasSelesai, 1);
assert.equal(ringkas.tugasTotal, 2);
assert.equal(ringkas.jurnalPosted, 2, "hanya jurnal posted periode ini");
assert.equal(ringkas.totalDebit, 350_000);
assert.equal(ringkas.panenKg, 450, "panen periode ini saja");
assert.deepEqual(ringkas.panenPerKomoditas.map((p) => `${p.komoditas}:${p.beratKg}`), ["Padi:300", "Cabai:150"], "urut dari yang terbesar");
console.log("PASS 2/5 pemuat data: agregasi periode tepat, angka dari SQL nyata");

/* ── 3. Prompt berdasar ── */
assert.match(lap.SISTEM_ASISTEN_LAPORAN, /JANGAN mengarang/, "persona dilarang mengarang");
assert.match(lap.SISTEM_ASISTEN_LAPORAN, /belum ada data/, "bagian tanpa data ditulis apa adanya");
const prompt = lap.bangunPromptLaporan(ringkas);
assert.match(prompt.isi, /Anggota aktif: 1/);
assert.match(prompt.isi, /total debit Rp 350000/, "angka keuangan diteruskan apa adanya");
assert.match(prompt.isi, /- Padi: 300 kg/);
assert.match(prompt.isi, /- Cabai: 150 kg/);
assert.match(prompt.isi, /November 2026/, "label periode benar");
console.log("PASS 3/5 prompt: angka diteruskan verbatim, larangan karang bawaan");

/* ── 4. Aksi draf (modul nyata) ── */
globalThis.__lapIdentity = { userId: user, organizationId: org };
const sessionStubUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__lapIdentity;}`);
const revalidateStubUrl = moduleUrl(`export function revalidatePath(){}`);

const subsStubUrl = moduleUrl(`export async function cekModulLangganan(){return {ok:true,alasan:"",tier:"lembaga",status:"aktif"};}`);
const actionUrl = moduleUrl(read("../src/app/actions/laporan-ai.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionStubUrl))
  .replace(quote("@/lib/laporan-ai"), JSON.stringify(moduleUrl(read("../src/lib/laporan-ai.ts")
    .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
    .replace(quote("@/lib/llm"), JSON.stringify(llmStubUrl)))))
  .replace(quote("next/cache"), JSON.stringify(revalidateStubUrl))
  .replace(quote("@/lib/llm"), JSON.stringify(llmStubUrl))
  .replace(quote("@/lib/subscription"), JSON.stringify(subsStubUrl)));
const aksi = await import(actionUrl);

const formPeriode = (bulan, tahun) => {
  const fd = new FormData();
  fd.set("bulan", String(bulan));
  fd.set("tahun", String(tahun));
  return fd;
};

// (a) susun draf sukses → draf tersimpan dengan ai_status sent
let state = await aksi.buatDrafLaporan(null, formPeriode(11, 2026));
assert.equal(state.ok, true);
assert.equal(state.aiStatus, "sent");
assert.equal(state.periode, "November 2026");
assert.match(globalThis.__lapPesan[1].isi, /total debit Rp 350000/, "AI menerima angka nyata");
const draf = (await db.query("SELECT title, period_label, ai_status, content FROM v9.report_drafts WHERE id=$1::uuid", [state.draftId])).rows[0];
assert.equal(draf.ai_status, "sent");
assert.equal(draf.period_label, "November 2026");
assert.equal(draf.content, "Draf uji dari data sistem.");

// (b) validasi periode
state = await aksi.buatDrafLaporan(null, formPeriode(13, 2026));
assert.equal(state.ok, false);
assert.match(state.message, /Bulan harus/);
state = await aksi.buatDrafLaporan(null, formPeriode(11, 1999));
assert.equal(state.ok, false);
assert.match(state.message, /Tahun harus/);

// (c) AI gagal → draf jujur tercatat, bukan karangan
globalThis.__lapLLM = { status: "failed" };
state = await aksi.buatDrafLaporan(null, formPeriode(11, 2026));
assert.equal(state.ok, false);
assert.match(state.message, /tidak dikarang/);
const gagal = (await db.query("SELECT ai_status, content, ai_detail FROM v9.report_drafts WHERE id=$1::uuid", [state.draftId])).rows[0];
assert.equal(gagal.ai_status, "failed");
assert.match(gagal.content, /tidak dapat menyusun draf/, "isi draf = teks jujur");
assert.match(gagal.ai_detail, /502/);
globalThis.__lapLLM = { status: "ok" };

// (d) simpan suntingan → tersimpan; pemilik lain ditolak
const fdSimpan = new FormData();
fdSimpan.set("draft_id", state.draftId);
fdSimpan.set("judul", "Laporan Organisasi November 2026 (Final)");
fdSimpan.set("konten", "Isi laporan hasil suntingan pengurus.");
let simpan = await aksi.simpanDrafLaporan(null, fdSimpan);
assert.equal(simpan.ok, true);
assert.equal((await db.query("SELECT content FROM v9.report_drafts WHERE id=$1::uuid", [state.draftId])).rows[0].content, "Isi laporan hasil suntingan pengurus.");

globalThis.__lapIdentity = { userId: (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('lain@example.test','x','active') RETURNING id")).rows[0].id, organizationId: org };
simpan = await aksi.simpanDrafLaporan(null, fdSimpan);
assert.equal(simpan.ok, false);
assert.match(simpan.message, /bukan milik Anda/);
globalThis.__lapIdentity = { userId: user, organizationId: org };

fdSimpan.set("judul", "x");
simpan = await aksi.simpanDrafLaporan(null, fdSimpan);
assert.equal(simpan.ok, false);
assert.match(simpan.message, /Judul laporan wajib 3–160/);
console.log("PASS 4/5 aksi: draf jujur terekam, kepemilikan ketat, validasi judul/periode");

/* ── 5. Kawat ── */
assert.match(read("../src/app/actions/laporan-ai.ts"), /^"use server";/, 'baris 1 "use server"');
const sumberHalaman = read("../src/app/app/(area)/pengurus/laporan-ai/page.tsx");
assert.match(sumberHalaman, /requireIdentity\("organization:read"\)/, "halaman dijaga organization:read");
assert.match(sumberHalaman, /report_drafts/, "riwayat membaca log draf");
assert.match(read("../src/lib/laporan-ai.ts"), /muatRingkasanDataLaporan/, "pemuat data nyata tersedia");
assert.match(read("../src/config/apps.ts"), /Penyusun Laporan/, "pintasan pengurus memuat Penyusun Laporan");
assert.match(read("../src/app/app/(area)/pengurus/laporan-ai/draf-panel.tsx"), /simpanDrafLaporan/, "panel memanggil aksi simpan");
console.log("PASS 5/5 kawat: use server, guard, data nyata, navigasi");
