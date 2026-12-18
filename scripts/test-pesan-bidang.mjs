/**
 * test-pesan-bidang.mjs — Obrolan grup per bidang (langkah 38). Menguji skema
 * 0108 + src/lib/pesan-bidang.ts + aksi src/app/actions/pesan-bidang.ts
 * terhadap PGlite: satu grup resmi per bidang (unik), pembuatan malas +
 * sistem pesan, auto-join pengguna berhak (percakapan yang pernah ditinggalkan
 * tidak dimasukkan ulang), guard kunci bidang, dan otorisasi aksi.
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
globalThis.__bidangDb = db;
globalThis.__bidangStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__bidangDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission) || (permission.startsWith('field:') && permission.endsWith(':read') && identity.permissions.includes('field:read')));}\nexport async function requireIdentity(permission){const f=globalThis.__bidangStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0005_secretariat_letters.sql",
  "0006_secretariat_meetings_minutes_attendance.sql",
  "0008_secretariat_document_register_and_files.sql",
  "0043_shared_cloudinary_file_service.sql",
  "0079_pesan_chat_messaging.sql",
  "0080_pesan_interaksi_push.sql",
  "0108_pesan_grup_bidang.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const libUrl = moduleUrl(read("../src/lib/pesan-bidang.ts").replace(quote("@/lib/db"), JSON.stringify(dbUrl)));
const lib = await import(libUrl);
const aksi = await import(moduleUrl(read("../src/app/actions/pesan-bidang.ts")
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/pesan-bidang"), JSON.stringify(libUrl))));

assert.equal((await db.query("SELECT name FROM v9.schema_migrations WHERE name LIKE '0108%'")).rows.length, 1, "ledger 0108 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname='pesan' AND indexname='percakapan_bidang_unik_idx'")).rows[0].n, 1, "indeks unik bidang terpasang");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname='percakapan_bidang_check'")).rows[0].n, 1, "guard CHECK bidang terpasang");
console.log("PASS 1/4 skema 0108 termuat (kolom bidang + guard + indeks unik + ledger)");

/* ── 2. Grup per bidang: buat malas + auto-join ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const userA = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('koordinator-tani@example.test','x','active') RETURNING id")).rows[0].id;
const userB = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('staf-tani@example.test','x','active') RETURNING id")).rows[0].id;

assert.equal(await lib.pastikanPercakapanBidang("tambak", userA), null, "kunci bidang tak dikenal ditolak");

const idA1 = await lib.pastikanPercakapanBidang("pertanian", userA);
assert.ok(idA1, "grup bidang pertanian dibuat");
const grup = (await db.query("SELECT * FROM pesan.percakapan WHERE id=$1", [idA1])).rows[0];
assert.equal(grup.jenis, "grup");
assert.equal(grup.bidang, "pertanian");
assert.match(grup.judul, /Pertanian/, "judul grup menyebut bidang");
assert.ok(grup.terakhir_pesan_pada, "penanda waktu pesan diisi");

const idA2 = await lib.pastikanPercakapanBidang("pertanian", userA);
assert.equal(idA2, idA1, "pemanggilan ulang mengembalikan grup yang sama");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pesan.percakapan WHERE bidang='pertanian'")).rows[0].n, 1, "hanya satu grup resmi per bidang");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pesan.pesan WHERE percakapan_id=$1 AND jenis='sistem'", [idA1])).rows[0].n, 1, "pesan sistem hanya sekali");

const idB = await lib.pastikanPercakapanBidang("pertanian", userB);
assert.equal(idB, idA1);
const pesertaB = (await db.query("SELECT * FROM pesan.peserta WHERE percakapan_id=$1 AND user_id=$2", [idA1, userB])).rows[0];
assert.equal(pesertaB.peran, "anggota", "pengguna berikutnya bergabung sebagai anggota");
assert.equal(pesertaB.keluar_pada, null);

await db.query("UPDATE pesan.peserta SET keluar_pada=now() WHERE percakapan_id=$1 AND user_id=$2", [idA1, userB]);
await lib.pastikanPercakapanBidang("pertanian", userB);
const setelahKeluar = (await db.query("SELECT keluar_pada FROM pesan.peserta WHERE percakapan_id=$1 AND user_id=$2", [idA1, userB])).rows[0];
assert.ok(setelahKeluar.keluar_pada, "yang pernah keluar tidak dimasukkan lagi");

const idUsaha = await lib.pastikanPercakapanBidang("usaha", userA);
assert.ok(idUsaha && idUsaha !== idA1, "setiap bidang punya grupnya sendiri");
console.log("PASS 2/4 grup bidang: dibuat malas, idempoten, auto-join, hargai keluar");

/* ── 3. Aksi server ── */
const jalan = async (fields, hasil) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  await assert.rejects(aksi.bukaObrolanBidang(form), (err) => {
    if (hasil === "/app/pesan") assert.equal(err.url, "/app/pesan", "ditolak → daftar pesan");
    else assert.equal(err.url, `/app/pesan/${idA1}`, "diarahkan ke ruang obrolan bidang");
    return true;
  });
};

globalThis.__bidangStub.identity = { userId: userA, organizationId: org, permissions: ["member:self", "field:pertanian:read"], name: "Koordinator" };
await jalan({ field: "pertanian" }, "ok");

globalThis.__bidangStub.identity = { userId: userB, organizationId: org, permissions: ["member:self", "field:usaha:read"], name: "Staf" };
await jalan({ field: "pertanian" }, "/app/pesan");
globalThis.__bidangStub.identity = { userId: userB, organizationId: org, permissions: ["member:self"], name: "Staf" };
await jalan({ field: "usaha" }, "/app/pesan");
console.log("PASS 3/4 aksi: buka → ruang obrolan; tanpa izin bidang → daftar pesan");

/* ── 4. Kawat halaman ── */
const sumberAksi = read("../src/app/actions/pesan-bidang.ts");
assert.match(sumberAksi, /^"use server";/, "aksi server diawali use server");

const dasbor = read("../src/components/field-dashboard.tsx");
assert.match(dasbor, /bukaObrolanBidang/, "dasbor bidang memuat aksi obrolan");
assert.match(dasbor, /name="field" value=\{field\.slug\}/, "kunci bidang dikirim dari dasbor");
assert.match(dasbor, /Obrolan grup bidang/, "kartu obrolan tampil di dasbor");

const migrasi = read("../db/migrations/0108_pesan_grup_bidang.sql");
assert.match(migrasi, /percakapan_bidang_unik_idx/, "migrasi memuat indeks unik bidang");
console.log("PASS 4/4 kawat: dasbor bidang, aksi use server, migrasi terhubung");
