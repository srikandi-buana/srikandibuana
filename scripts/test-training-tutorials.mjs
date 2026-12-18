/**
 * test-training-tutorials.mjs — Tutorial & video pembelajaran (langkah 40).
 * Menguji skema 0110 + aksi saveTrainingTutorial/deleteTrainingTutorial
 * (gate cms:publish, validasi slug/isi/video, audit atomik, slug unik) +
 * penerjemah video-embed (YouTube/Vimeo → sematan aman) terhadap PGlite nyata.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata + modul ── */
const db = new PGlite();
globalThis.__tutDb = db;
globalThis.__tutStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tutDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export async function revalidatePath(){}`);
const ttlUrl = moduleUrl(`export function clearTtlCache(){}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__tutStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0110_training_tutorials.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const embedUrl = moduleUrl(read("../src/lib/video-embed.ts"));
const aksi = await import(moduleUrl(read("../src/app/actions/training-tutorials.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/ttl-cache"), JSON.stringify(ttlUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/video-embed"), JSON.stringify(embedUrl))));
const embed = await import(embedUrl);

assert.equal((await db.query("SELECT name FROM v9.schema_migrations WHERE name LIKE '0110%'")).rows.length, 1, "ledger 0110 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='training_tutorials'")).rows[0].n, 1, "tabel tutorial terpasang");
console.log("PASS 1/5 skema 0110 termuat (tabel + guard + ledger)");

/* ── 2. Seed ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const editor = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('editor-konten@example.test','x','active') RETURNING id")).rows[0].id;

/* ── 3. Validasi & simpan ── */
const simpan = async (fields) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return aksi.saveTrainingTutorial({ ok: false, message: "" }, form);
};

await assert.rejects(aksi.saveTrainingTutorial({ ok: false, message: "" }, new FormData()), /Forbidden/, "tanpa cms:publish ditolak");
globalThis.__tutStub.identity = { userId: editor, organizationId: org, permissions: ["cms:publish"], name: "Editor" };

assert.match((await simpan({ judul: "Panduan", slug: "Panduan_Salah", isi: "Isi" })).message, /slug/, "slug tak valid ditolak");
assert.match((await simpan({ judul: "Panduan", slug: "panduan-oke", isi: "   " })).message, /kosong/, "isi kosong ditolak");
assert.match((await simpan({ judul: "Panduan", slug: "panduan-oke", isi: "Isi lengkap", video_url: "javascript:alert(1)" })).message, /http/, "tautan video non-http ditolak");

const buat = await simpan({
  judul: "Cara Menanam Bawang Merah",
  slug: "cara-menanam-bawang-merah",
  ringkasan: "Panduan singkat dari pembibitan hingga panen.",
  isi: "<p>Siapkan lahan...</p>",
  video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  durasi: "12 menit",
  kategori: "Pertanian",
  status: "published",
});
assert.equal(buat.ok, true, "tutorial baru tersimpan");
const row = (await db.query("SELECT * FROM v9.training_tutorials WHERE slug='cara-menanam-bawang-merah'")).rows[0];
assert.equal(row.status, "published");
assert.equal(row.video_url, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='training.tutorial.created'")).rows[0].n, 1, "audit created tercatat");

const ganda = await simpan({ judul: "Lainnya", slug: "cara-menanam-bawang-merah", isi: "Isi lain" });
assert.equal(ganda.ok, false, "slug ganda ditolak");
assert.match(ganda.message, /sudah dipakai/);

const ubah = await simpan({
  id: row.id,
  judul: "Cara Menanam Bawang Merah (Revisi)",
  slug: "cara-menanam-bawang-merah",
  ringkasan: "Revisi ringkasan.",
  isi: "<p>Revisi isi...</p>",
  video_url: "",
  durasi: "",
  kategori: "Pertanian",
  status: "draft",
});
assert.equal(ubah.ok, true, "tutorial diperbarui");
const rowUbah = (await db.query("SELECT * FROM v9.training_tutorials WHERE id=$1", [row.id])).rows[0];
assert.equal(rowUbah.status, "draft");
assert.equal(rowUbah.video_url, null, "tautan video kosong dikosongkan");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='training.tutorial.updated'")).rows[0].n, 1, "audit updated tercatat");
console.log("PASS 2/5 simpan: validasi, gate, slug unik, audit created/updated");

/* ── 4. Hapus ── */
assert.match((await aksi.deleteTrainingTutorial({ ok: false, message: "" }, (() => { const f = new FormData(); f.set("id", "bukan-uuid"); return f; })())).message, /tidak valid/, "id asal ditolak");
const hapus = await aksi.deleteTrainingTutorial({ ok: false, message: "" }, (() => { const f = new FormData(); f.set("id", row.id); f.set("judul", row.title); return f; })());
assert.equal(hapus.ok, true, "tutorial dihapus");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.training_tutorials WHERE id=$1", [row.id])).rows[0].n, 0);
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='training.tutorial.deleted'")).rows[0].n, 1, "audit deleted tercatat");
console.log("PASS 3/5 hapus: guard id, baris hilang, audit deleted");

/* ── 5. Penerjemah video ── */
assert.equal(embed.videoEmbedSrc("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
assert.equal(embed.videoEmbedSrc("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
assert.equal(embed.videoEmbedSrc("https://www.youtube.com/shorts/abcDEF12345"), "https://www.youtube-nocookie.com/embed/abcDEF12345");
assert.equal(embed.videoEmbedSrc("https://vimeo.com/123456789"), "https://player.vimeo.com/video/123456789");
assert.equal(embed.videoEmbedSrc("https://contoh-lain.test/video.mp4"), null, "sumber asing tanpa sematan");
assert.equal(embed.videoEmbedSrc("javascript:alert(1)"), null, "skema berbahaya ditolak");
assert.equal(embed.isPlausibleVideoUrl("https://youtu.be/dQw4w9WgXcQ"), true);
assert.equal(embed.isPlausibleVideoUrl("ftp://aneh"), false);
console.log("PASS 4/5 video-embed: youtube/vimeo → sematan aman, lainnya null");

/* ── 6. Kawat halaman ── */
const sumberAksi = read("../src/app/actions/training-tutorials.ts");
assert.match(sumberAksi, /^"use server";/, "aksi server diawali use server");

const daftar = read("../src/app/(public)/tutorial/page.tsx");
assert.match(daftar, /features\.tutorials/, "daftar tutorial menjaga fitur-flag");
assert.match(daftar, /training_tutorials/, "daftar membaca tabel tutorial");
const detail = read("../src/app/(public)/tutorial/[slug]/page.tsx");
assert.match(detail, /videoEmbedSrc/, "detail memakai penerjemah video");
assert.match(detail, /iframe/, "detail menyematkan video");

const studio = read("../src/app/studio/tutorial/page.tsx");
assert.match(studio, /TutorialsManager/, "studio tutorial terhubung");
assert.match(studio, /cms:publish/, "studio tutorial menjaga gate");
const akses = read("../src/lib/app-access.ts");
assert.match(akses, /\/studio\/tutorial/, "akses rute studio tutorial terdaftar");
const sitemap = read("../src/app/sitemap.ts");
assert.match(sitemap, /"\/tutorial"/, "sitemap memuat /tutorial");
const nav = read("../src/config/navigation.ts");
assert.match(nav, /href: "\/tutorial"/, "navigasi publik memuat tutorial");
const skema = read("../src/lib/site-settings-schema.ts");
assert.match(skema, /"tutorials"/, "fitur-flag tutorials terdaftar");
console.log("PASS 5/5 kawat: halaman publik, studio, akses, sitemap, nav, fitur-flag");
