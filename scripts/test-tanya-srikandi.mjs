/**
 * test-tanya-srikandi.mjs — "Tanya Srikandi" chatbot (LLM API) (langkah 42).
 * Menguji skema 0112 + klien LLM terpadu (status jujur, tanpa jawaban palsu)
 * + persona/orkestrasi + aksi percakapan (kepemilikan, batas harian, log
 * status jujur) + kawat navigasi & keamanan.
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
globalThis.__tanyaDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tanyaDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0112_tanya_srikandi_chat.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name='0112_tanya_srikandi_chat.sql'")).rows[0].n, 1, "ledger 0112 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name IN ('tanya_conversations','tanya_messages')")).rows[0].n, 2, "dua tabel percakapan terpasang");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname='v9' AND tablename IN ('tanya_conversations','tanya_messages')")).rows[0].n, 5, "index percakapan lengkap");
console.log("PASS 1/5 skema 0112 termuat (percakapan + pesan + ledger)");

/* ── 2. Klien LLM (fetch di-stub) ── */
const llmUrl = moduleUrl(read("../src/lib/llm.ts"));
const llm = await import(llmUrl);

delete process.env.AI_API_KEY;
let fetchDipanggil = 0;
globalThis.fetch = async () => { fetchDipanggil += 1; throw Error("jangan dipanggil"); };
let hasil = await llm.kirimPesanLLM([{ peran: "user", isi: "halo" }]);
assert.equal(hasil.status, "unavailable", "tanpa API key → unavailable");
assert.match(hasil.reason, /AI_API_KEY/, "alasan menyebut konfigurasi");
assert.equal(fetchDipanggil, 0, "tanpa API key tidak ada panggilan jaringan");

process.env.AI_API_KEY = "uji-kunci";
const capture = [];
globalThis.fetch = async (url, init) => {
  capture.push({ url: String(url), body: JSON.parse(init.body) });
  return { ok: true, json: async () => ({ choices: [{ message: { content: "  Jawaban uji.  " } }] }) };
};
hasil = await llm.kirimPesanLLM([{ peran: "system", isi: "sistem" }, { peran: "user", isi: "halo" }]);
assert.equal(hasil.status, "ok");
assert.equal(hasil.jawaban, "Jawaban uji.", "jawaban dipangkas, bukan dikarang");
assert.match(capture[0].url, /\/chat\/completions$/, "endpoint chat-completions");
assert.equal(capture[0].body.messages[1].content, "halo", "muatan diteruskan");

globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => null });
hasil = await llm.kirimPesanLLM([{ peran: "user", isi: "halo" }]);
assert.equal(hasil.status, "failed");
assert.match(hasil.reason, /502/, "HTTP gagal → failed dengan status");

globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [] }) });
hasil = await llm.kirimPesanLLM([{ peran: "user", isi: "halo" }]);
assert.equal(hasil.status, "unavailable", "jawaban tak terbaca → unavailable, bukan karangan");
globalThis.fetch = async () => { throw Error("putus"); };
hasil = await llm.kirimPesanLLM([{ peran: "user", isi: "halo" }]);
assert.equal(hasil.status, "unavailable", "koneksi gagal → unavailable");
console.log("PASS 2/5 klien LLM: konfigurasi jujur, ok/failed/unavailable apa adanya");

/* ── 3. Persona & orkestrasi ── */
const kirimPesanLLMStubUrl = moduleUrl(`export async function kirimPesanLLM(pesan){globalThis.__tanyaPesan=pesan;return {status:"ok",jawaban:"oke",model:"uji"};}`);
const tanyaUrl = moduleUrl(read("../src/lib/tanya-srikandi.ts")
  .replace(quote("@/lib/llm"), JSON.stringify(kirimPesanLLMStubUrl)));
const tanya = await import(tanyaUrl);

await tanya.tanyaSrikandi(
  [{ peran: "user", isi: "A" }, { peran: "assistant", isi: "B" }],
  "Bagaimana merawat cabai?",
);
const pesanLLM = globalThis.__tanyaPesan;
assert.equal(pesanLLM[0].peran, "system", "pesan sistem selalu pertama");
assert.match(pesanLLM[0].isi, /JANGAN mengarang data internal/, "persona melarang pengarangan data internal");
assert.equal(pesanLLM[pesanLLM.length - 1].isi, "Bagaimana merawat cabai?", "pertanyaan terakhir");
assert.deepEqual(pesanLLM.slice(1, 3).map((p) => p.isi), ["A", "B"], "riwayat diteruskan berurutan");
assert.match(tanya.jawabanTidakTersedia("failed", "Layanan AI merespons 502."), /tidak dapat menjawab saat ini/, "teks gagal jujur");
assert.match(tanya.jawabanTidakTersedia("unavailable", "Koneksi ke layanan AI gagal."), /sedang tidak tersedia/, "teks unavailable jujur");
console.log("PASS 3/5 persona: sistem dulu, larangan karang data, riwayat terjaga");

/* ── 4. Aksi percakapan (modul nyata, fetch di-stub) ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const userA = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('tanya-a@example.test','x','active') RETURNING id")).rows[0].id;
const userB = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('tanya-b@example.test','x','active') RETURNING id")).rows[0].id;
globalThis.__tanyaIdentity = { userId: userA, organizationId: org };
const sessionStubUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__tanyaIdentity;}`);
const revalidateStubUrl = moduleUrl(`export function revalidatePath(){}`);
const tanyaUrlNyata = moduleUrl(read("../src/lib/tanya-srikandi.ts")
  .replace(quote("@/lib/llm"), JSON.stringify(llmUrl)));

const subsStubUrl = moduleUrl(`export async function cekModulLangganan(){return {ok:true,alasan:"",tier:"lembaga",status:"aktif"};}`);
const actionUrl = moduleUrl(read("../src/app/actions/tanya-srikandi.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionStubUrl))
  .replace(quote("@/lib/tanya-srikandi"), JSON.stringify(tanyaUrlNyata))
  .replace(quote("next/cache"), JSON.stringify(revalidateStubUrl))
  .replace(quote("@/lib/llm"), JSON.stringify(llmUrl))
  .replace(quote("@/lib/subscription"), JSON.stringify(subsStubUrl)));
const aksi = await import(actionUrl);

const form = (pertanyaan, percakapanId = "") => {
  const fd = new FormData();
  fd.set("pertanyaan", pertanyaan);
  fd.set("percakapan_id", percakapanId);
  return fd;
};

// (a) pertanyaan baru → percakapan + 2 pesan, status sent
process.env.AI_API_KEY = "uji-kunci";
globalThis.fetch = async (url, init) => {
  globalThis.__tanyaMuatan = JSON.parse(init.body);
  return { ok: true, json: async () => ({ choices: [{ message: { content: "Jawaban AI." } }] }) };
};
let state = await aksi.kirimPertanyaan(null, form("A".repeat(100)));
assert.equal(state.ok, true);
assert.ok(state.conversationId, "percakapan dibuat");
const judul = (await db.query("SELECT title FROM v9.tanya_conversations WHERE id=$1::uuid", [state.conversationId])).rows[0].title;
assert.equal(judul.length, 80, "judul = 80 karakter pertama pertanyaan");
let baris = (await db.query("SELECT role, status, content FROM v9.tanya_messages WHERE conversation_id=$1::uuid ORDER BY created_at, id", [state.conversationId])).rows;
assert.deepEqual(baris.map((r) => `${r.role}:${r.status}`), ["user:sent", "assistant:sent"], "dua pesan tercatat jujur");
assert.equal(baris[1].content, "Jawaban AI.");

// (b) lanjut percakapan sendiri → konteks diteruskan (sistem + 2 riwayat + pertanyaan)
state = await aksi.kirimPertanyaan(state, form("Lanjut ya?", state.conversationId));
assert.equal(state.ok, true);
assert.equal(globalThis.__tanyaMuatan.messages.length, 4, "konteks riwayat diteruskan");

// (c) percakapan milik orang lain → ditolak tanpa insert
const asing = (await db.query("INSERT INTO v9.tanya_conversations (organization_id, user_id, title) VALUES ($1,$2,'Rahasia') RETURNING id::text AS id", [org, userB])).rows[0].id;
state = await aksi.kirimPertanyaan(null, form("Coba intip", asing));
assert.equal(state.ok, false);
assert.match(state.message, /tidak ditemukan atau bukan milik Anda/);
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.tanya_messages WHERE conversation_id=$1::uuid", [asing])).rows[0].n, 0, "tidak ada pesan untuk percakapan asing");

// (d) AI gagal → log failed jujur, pertanyaan tetap tersimpan
globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => null });
state = await aksi.kirimPertanyaan(null, form("Uji gagal"));
assert.equal(state.ok, true, "pertanyaan tetap diterima");
assert.match(state.message, /bermasalah/, "pengguna diberi tahu sebab apa adanya");
baris = (await db.query("SELECT role, status, content, detail FROM v9.tanya_messages WHERE conversation_id=$1::uuid ORDER BY created_at, id", [state.conversationId])).rows;
assert.deepEqual(baris.map((r) => `${r.role}:${r.status}`), ["user:sent", "assistant:failed"]);
assert.match(baris[1].content, /tidak dapat menjawab saat ini/, "isi asisten = teks jujur, bukan karangan");
assert.match(baris[1].detail, /502/);

// (e) validasi + batas harian
state = await aksi.kirimPertanyaan(null, form("   "));
assert.equal(state.ok, false);
assert.match(state.message, /tidak boleh kosong/);
state = await aksi.kirimPertanyaan(null, form("x".repeat(2001)));
assert.equal(state.ok, false);
assert.match(state.message, /maksimal 2000/);
await db.query("INSERT INTO v9.tanya_conversations (organization_id, user_id, title) VALUES ($1,$2,'Batas')", [org, userA]);
await db.query("INSERT INTO v9.tanya_messages (organization_id, conversation_id, user_id, role, content) SELECT $1, c.id, $2, 'user', 'batas' FROM generate_series(1, 40) g, v9.tanya_conversations c WHERE c.user_id=$2 AND c.title='Batas'", [org, userA]);
const jumlah = (await db.query("SELECT count(*)::int AS n FROM v9.tanya_messages WHERE user_id=$1 AND role='user'", [userA])).rows[0].n;
assert.ok(jumlah >= 40, "log pertanyaan siap uji batas");
state = await aksi.kirimPertanyaan(null, form("Satu lagi?"));
assert.equal(state.ok, false);
assert.match(state.message, /Batas 40 pertanyaan/);
console.log("PASS 4/5 aksi: log jujur, kepemilikan ketat, batas harian, validasi");

/* ── 5. Kawat ── */
const sumberAksi = read("../src/app/actions/tanya-srikandi.ts");
assert.match(sumberAksi, /^"use server";/, 'baris 1 "use server"');
assert.match(sumberAksi, /requireIdentity/, "aksi memakai sesi");

const sumberHalaman = read("../src/app/app/(launcher)/tanya/page.tsx");
assert.match(sumberHalaman, /requireIdentity/, "halaman memakai sesi");
assert.match(sumberHalaman, /konfigurasiLLM/, "halaman melaporkan status AI apa adanya");

assert.match(read("../src/config/launcher-nav.ts"), /href: "\/app\/tanya"/, "launcher-nav mendaftarkan Tanya Srikandi");
assert.match(read("../src/lib/app-access.ts"), /"\/app\/tanya"/, "app-access mengizinkan tujuan");
assert.match(read("../src/config/apps.ts"), /Tanya Srikandi/, "pintasan anggota memuat Tanya Srikandi");
assert.match(read("../src/lib/llm.ts"), /AbortSignal\.timeout/, "klien LLM berbatas waktu");
console.log("PASS 5/5 kawat: use server, sesi, navigasi, timeout LLM");
