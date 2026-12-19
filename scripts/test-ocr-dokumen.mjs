/**
 * test-ocr-dokumen.mjs — OCR dokumen KTP/Akta (langkah 44).
 * Menguji skema 0114 + muatan visi LLM (image_url) + ekstraktor jujur
 * (null untuk yang tak terbaca, gagal untuk non-JSON) + aksi unggah/simpan
 * (validasi berkas, log status jujur, simpan atomik people+audit) + kawat.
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
globalThis.__ocrDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__ocrDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0114_document_ocr_runs.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name='0114_document_ocr_runs.sql'")).rows[0].n, 1, "ledger 0114 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='document_ocr_runs'")).rows[0].n, 1, "tabel document_ocr_runs terpasang");
console.log("PASS 1/5 skema 0114 termuat (document_ocr_runs + ledger)");

/* ── 2. Muatan visi LLM ── */
const llmUrl = moduleUrl(read("../src/lib/llm.ts"));
const llm = await import(llmUrl);
process.env.AI_API_KEY = "uji-kunci";
let muatan = null;
globalThis.fetch = async (url, init) => {
  muatan = JSON.parse(init.body);
  return { ok: true, json: async () => ({ choices: [{ message: { content: "{}" } }] }) };
};
await llm.kirimPesanLLM([{ peran: "user", isi: "teks saja" }]);
assert.equal(muatan.messages[0].content, "teks saja", "pesan teks tetap string (kompatibel mundur)");
await llm.kirimPesanLLM([{ peran: "user", isi: "baca ini", gambar: "data:image/jpeg;base64,/9j/4AAQ" }]);
const konten = muatan.messages[0].content;
assert.ok(Array.isArray(konten), "pesan ber-gambar menjadi array bagian");
assert.equal(konten[0].type, "text");
assert.equal(konten[1].type, "image_url");
assert.match(konten[1].image_url.url, /^data:image\/jpeg;base64,/, "data URL gambar diteruskan");
console.log("PASS 2/5 muatan visi: bagian text+image_url, teks lama tetap string");

/* ── 3. Ekstraktor (modul nyata, fetch di-stub) ── */
const ocr = await import(moduleUrl(read("../src/lib/ocr-dokumen.ts")
  .replace(quote("@/lib/llm"), JSON.stringify(llmUrl))));

const JPEG = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]).toString("base64");

const ekstrakJson = {
  nama: "Siti Aminah", nik: "3374015509850001", nomor_akta: null, tempat_lahir: "Semarang",
  tanggal_lahir: "1985-09-15", jenis_kelamin: "Perempuan", alamat: "Jl. Melati 1", rt_rw: "002/006",
  desa: "Sisemut", kecamatan: "Gunungpati", kabupaten: "Kota Semarang", provinsi: "Jawa Tengah",
  nama_ayah: null, nama_ibu: null,
};
globalThis.fetch = async () => ({
  ok: true,
  json: async () => ({ choices: [{ message: { content: JSON.stringify(ekstrakJson) } }] }),
});
let hasil = await ocr.ekstrakOcrDokumen("ktp", JPEG);
assert.equal(hasil.status, "ok");
assert.equal(hasil.data.nama, "Siti Aminah");
assert.equal(hasil.data.nik, "3374015509850001");
assert.equal(hasil.data.nama_ayah, null, "kolom tak terbaca tetap null, bukan ditebak");

globalThis.fetch = async () => ({
  ok: true,
  json: async () => ({ choices: [{ message: { content: "```json\n{\"nama\": \"Budi\", \"nik\": \"123\", \"tanggal_lahir\": \"15-09-1985\"}\n```" } }] }),
});
hasil = await ocr.ekstrakOcrDokumen("ktp", JPEG);
assert.equal(hasil.status, "ok", "JSON dalam markdown tetap terurai");
assert.equal(hasil.data.nik, null, "NIK tidak 16 digit → dikosongkan, bukan dipaksakan");
assert.equal(hasil.data.tanggal_lahir, null, "tanggal tidak valid → dikosongkan");
assert.ok(hasil.peringatan.length >= 2, "peringatan jujur untuk kolom bermasalah");

globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "maaf, saya tidak bisa" } }] }) });
hasil = await ocr.ekstrakOcrDokumen("ktp", JPEG);
assert.equal(hasil.status, "failed");
assert.match(hasil.reason, /bukan JSON/, "respons non-JSON → failed, bukan karangan");

hasil = await ocr.ekstrakOcrDokumen("ktp", "data:text/plain;base64,aGVsbG8=");
assert.equal(hasil.status, "failed");
assert.match(hasil.reason, /JPEG\/PNG\/WebP/, "berkas non-gambar ditolak");

delete process.env.AI_API_KEY;
hasil = await ocr.ekstrakOcrDokumen("akta", JPEG);
assert.equal(hasil.status, "unavailable", "tanpa AI → unavailable jujur");
console.log("PASS 3/5 ekstraktor: null apa adanya, validasi NIK/tanggal, gagal jujur");

/* ── 4. Aksi unggah + simpan (modul nyata) ── */
process.env.AI_API_KEY = "uji-kunci";
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const user = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('ocr@example.test','x','active') RETURNING id")).rows[0].id;
globalThis.__ocrIdentity = { userId: user, organizationId: org };
const sessionStubUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__ocrIdentity;}`);
const revalidateStubUrl = moduleUrl(`export function revalidatePath(){}`);

const actionUrl = moduleUrl(read("../src/app/actions/ocr-dokumen.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionStubUrl))
  .replace(quote("@/lib/ocr-dokumen"), JSON.stringify(moduleUrl(read("../src/lib/ocr-dokumen.ts")
    .replace(quote("@/lib/llm"), JSON.stringify(llmUrl)))))
  .replace(quote("next/cache"), JSON.stringify(revalidateStubUrl))
  .replace(quote("@/lib/llm"), JSON.stringify(llmUrl)));
const aksi = await import(actionUrl);

const gambarFile = (nama, isi, type) => new File([isi], nama, { type });

// (a) unggah valid → run tercatat + data dikembalikan untuk tinjauan
globalThis.fetch = async () => ({
  ok: true,
  json: async () => ({ choices: [{ message: { content: '{"nama": "Siti Aminah", "nik": "3374015509850001", "desa": "Sisemut", "kecamatan": "Gunungpati", "kabupaten": "Kota Semarang", "provinsi": "Jawa Tengah", "alamat": "Jl. Melati 1"}' } }] }),
});
let fd = new FormData();
fd.set("jenis", "ktp");
fd.set("berkas", gambarFile("ktp.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]), "image/jpeg"));
let state = await aksi.prosesOcrDokumen(null, fd);
assert.equal(state.ok, true);
assert.equal(state.jenis, "ktp");
assert.equal(state.data.nama, "Siti Aminah");
const run = (await db.query("SELECT status, document_kind, fields->>'nama' AS nama FROM v9.document_ocr_runs WHERE id=$1::uuid", [state.runId])).rows[0];
assert.equal(run.status, "sent", "ekstraksi tercatat jujur");
assert.equal(run.nama, "Siti Aminah", "fields jsonb tersimpan");

// (b) berkas tidak valid → ditolak tanpa run palsu
fd = new FormData();
fd.set("jenis", "ktp");
fd.set("berkas", gambarFile("bukan.txt", new TextEncoder().encode("halo"), "image/plain"));
state = await aksi.prosesOcrDokumen(null, fd);
assert.equal(state.ok, false);
assert.match(state.message, /JPEG\/PNG\/WebP/);
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.document_ocr_runs")).rows[0].n, 1, "berkas rusak tidak membuat log palsu");

// (c) AI gagal → log failed jujur
globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "bukan json" } }] }) });
fd = new FormData();
fd.set("jenis", "akta");
fd.set("berkas", gambarFile("akta.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]), "image/png"));
state = await aksi.prosesOcrDokumen(null, fd);
assert.equal(state.ok, false);
assert.match(state.message, /tidak dikarang/);
assert.equal((await db.query("SELECT status FROM v9.document_ocr_runs ORDER BY created_at DESC")).rows[0].status, "failed");

// (d) simpan → people + audit + penautan run (atomik)
const runId = (await db.query("SELECT id::text AS id FROM v9.document_ocr_runs WHERE status='sent'")).rows[0].id;
fd = new FormData();
fd.set("run_id", runId);
fd.set("nama", "Siti Aminah");
fd.set("nik", "3374015509850001");
fd.set("alamat", "Jl. Melati 1");
fd.set("desa", "Sisemut");
fd.set("kecamatan", "Gunungpati");
fd.set("kabupaten", "Kota Semarang");
fd.set("provinsi", "Jawa Tengah");
const stateSimpan = await aksi.simpanDataOcr(null, fd);
assert.equal(stateSimpan.ok, true);
const orang = (await db.query("SELECT full_name, village, district FROM v9.people WHERE id=$1::uuid", [stateSimpan.personId])).rows[0];
assert.equal(orang.full_name, "Siti Aminah");
assert.equal(orang.village, "Sisemut");
const audit = (await db.query("SELECT action, entity_type FROM v9.audit_events WHERE entity_id=$1", [stateSimpan.personId])).rows[0];
assert.equal(audit.action, "member.person.ocr_created", "1 baris audit tertulis atomik");
assert.equal(audit.entity_type, "person");
assert.equal((await db.query("SELECT person_id IS NOT NULL AS tertaut FROM v9.document_ocr_runs WHERE id=$1::uuid", [runId])).rows[0].tertaut, true, "run tertaut ke data orang");

// (e) run yang sudah dipakai tidak bisa dipakai ulang; nama wajib
fd = new FormData();
fd.set("run_id", runId);
fd.set("nama", "Siti Aminah");
state = await aksi.simpanDataOcr(null, fd);
assert.equal(state.ok, false);
assert.match(state.message, /tidak ditemukan atau sudah pernah disimpan/);
fd = new FormData();
fd.set("run_id", runId);
fd.set("nama", "");
state = await aksi.simpanDataOcr(null, fd);
assert.equal(state.ok, false);
assert.match(state.message, /Nama wajib diisi/);
console.log("PASS 4/5 aksi: validasi berkas, log jujur, simpan atomik people+audit");

/* ── 5. Kawat ── */
assert.match(read("../src/app/actions/ocr-dokumen.ts"), /^"use server";/, 'baris 1 "use server"');
assert.match(read("../src/app/actions/ocr-dokumen.ts"), /requireIdentity\("membership:activate"\)/, "simpan dijaga izin keanggotaan");
const sumberHalaman = read("../src/app/app/(area)/sekretariat/ocr/page.tsx");
assert.match(sumberHalaman, /requireIdentity\("secretariat:read"\)/, "halaman dijaga secretariat:read");
assert.match(sumberHalaman, /document_ocr_runs/, "riwayat membaca log ekstraksi");
assert.match(read("../src/lib/llm.ts"), /image_url/, "klien LLM mendukung gambar");
assert.match(read("../src/config/apps.ts"), /OCR Dokumen/, "pintasan sekretariat memuat OCR Dokumen");
console.log("PASS 5/5 kawat: use server, guard berlapis, visi, navigasi");
