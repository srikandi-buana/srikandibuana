/**
 * test-mobile-member.mjs — Mobile Member (langkah 46): absensi GPS + materi
 * belajar. Menguji skema 0116 + route checkins (validasi GPS jujur, batas
 * harian, keanggotaan aktif) + route materials (hanya published) + kontrak
 * layar & navigasi aplikasi Expo.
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
globalThis.__mmDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__mmDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const nextServer = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new Response(JSON.stringify(body), { status: init.status ?? 200, headers: new Headers(init.headers) }); } }`);

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0110_training_tutorials.sql", "0116_member_checkins.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name='0116_member_checkins.sql'")).rows[0].n, 1, "ledger 0116 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='member_checkins'")).rows[0].n, 1, "tabel member_checkins terpasang");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname='v9' AND tablename='member_checkins'")).rows[0].n, 3, "index absensi lengkap");
console.log("PASS 1/5 skema 0116 termuat (member_checkins + ledger)");

/* ── Siapkan pengguna + modul tiruan ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people (full_name) VALUES ('Bu Rina') RETURNING id")).rows[0].id;
const user = (await db.query("INSERT INTO v9.user_accounts (person_id, email, password_hash, status) VALUES ($1,'rina@test.id','x','active') RETURNING id", [orang])).rows[0].id;
await db.query("INSERT INTO v9.memberships (organization_id, person_id, status) VALUES ($1,$2,'active')", [org, orang]);

globalThis.__mmIdentity = { userId: user, organizationId: org, name: "Bu Rina", permissions: ["member:self"] };
const sessionModule = moduleUrl(`export const getIdentity = async () => globalThis.__mmIdentity;export const can = (identity, permission) => identity.permissions.includes("*") || identity.permissions.includes(permission);`);
const checkinModule = moduleUrl(read("../src/lib/checkin.ts"));
const replace = (s) => s
  .replace(quote("next/server"), JSON.stringify(nextServer))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionModule))
  .replace(quote("@/lib/checkin"), JSON.stringify(checkinModule));

const { GET: getCheckins, POST: postCheckin } = await import(moduleUrl(replace(read("../src/app/api/mobile/checkins/route.ts"))));
const { GET: getMaterials } = await import(moduleUrl(replace(read("../src/app/api/mobile/materials/route.ts"))));

const TOKEN = "x".repeat(48);
const request = (path, method = "GET", body) => new Request(`https://mobile.test${path}`, {
  method,
  headers: { authorization: `Bearer ${TOKEN}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

/* ── 2. Absensi GPS (runtime) ── */
let res = await postCheckin(request("/api/mobile/checkins", "POST", { kind: "kegiatan", latitude: -6.9945, longitude: 110.4203, accuracyM: 25 }));
assert.equal(res.status, 201, "check-in valid diterima");
let body = await res.json();
assert.equal(body.ok, true);
assert.equal(body.checkin.kind, "kegiatan");
const tersimpan = (await db.query("SELECT latitude::float AS lat, longitude::float AS lng, accuracy_m::float AS acc FROM v9.member_checkins WHERE user_id=$1", [user])).rows[0];
assert.equal(tersimpan.lat, -6.9945, "koordinat disimpan apa adanya");
assert.equal(tersimpan.acc, 25);

res = await postCheckin(request("/api/mobile/checkins", "POST", { kind: "mandiri", latitude: -40.2, longitude: 20.1, accuracyM: 30 }));
assert.equal(res.status, 400);
assert.match((await res.json()).pesan, /di luar wilayah Indonesia/, "koordinat tidak masuk akal ditolak jujur");
res = await postCheckin(request("/api/mobile/checkins", "POST", { kind: "mandiri", latitude: -6.9, longitude: 110.4, accuracyM: 99999 }));
assert.equal(res.status, 400);
assert.match((await res.json()).pesan, /Akurasi GPS/);
res = await postCheckin(request("/api/mobile/checkins", "POST", { kind: "mabar", latitude: -6.9, longitude: 110.4, accuracyM: 30 }));
assert.equal(res.status, 400);
assert.match((await res.json()).pesan, /Jenis absensi/);
res = await postCheckin(new Request("https://mobile.test/api/mobile/checkins", { method: "POST" }));
assert.equal(res.status, 401, "tanpa sesi ditolak");

// Batas harian jujur
for (let i = 0; i < 19; i++) {
  await db.query("INSERT INTO v9.member_checkins (organization_id, user_id, kind, latitude, longitude, accuracy_m) VALUES ($1,$2,'mandiri',-6.9,110.4,30)", [org, user]);
}
res = await postCheckin(request("/api/mobile/checkins", "POST", { kind: "mandiri", latitude: -6.9, longitude: 110.4, accuracyM: 30 }));
assert.equal(res.status, 429);
assert.match((await res.json()).pesan, /Batas 20 check-in per hari/);
console.log("PASS 2/5 absensi GPS: koordinat apa adanya, validasi jujur, batas harian");

/* ── 3. Riwayat absensi (runtime) ── */
res = await getCheckins(request("/api/mobile/checkins?limit=5"));
assert.equal(res.status, 200);
body = await res.json();
assert.equal(body.ok, true);
assert.equal(body.checkins.length, 5, "riwayat terbatas sesuai limit");
assert.equal(body.summary.today, 20, "ringkasan hari ini jujur");
assert.equal(typeof body.checkins[0].latitude, "number");
res = await getCheckins(request("/api/mobile/checkins?limit=999"));
assert.equal(res.status, 400, "limit liar ditolak");
console.log("PASS 3/5 riwayat: batas limit, ringkasan hari ini, koordinat terbaca");

/* ── 4. Materi belajar (runtime) ── */
const tutorial = (slug, judul, status) => db.query(
  "INSERT INTO v9.training_tutorials (organization_id, slug, title, summary, body, status) VALUES ($1,$2,$3,'Ringkasan uji','Isi materi lengkap untuk anggota.',$4)",
  [org, slug, judul, status],
);
await tutorial("merawat-cabai", "Merawat Cabai", "published");
await tutorial("draf-rahasia", "Draf Belum Tayang", "draft");

res = await getMaterials(request("/api/mobile/materials"));
assert.equal(res.status, 200);
body = await res.json();
assert.equal(body.materials.length, 1, "hanya published yang dikirim ke anggota");
assert.equal(body.materials[0].slug, "merawat-cabai");
assert.equal(body.materials[0].body, undefined, "daftar tidak membawa isi penuh");

res = await getMaterials(request("/api/mobile/materials?slug=merawat-cabai"));
body = await res.json();
assert.equal(body.material.body, "Isi materi lengkap untuk anggota.");
res = await getMaterials(request("/api/mobile/materials?slug=draf-rahasia"));
assert.equal(res.status, 404, "draf tidak pernah bocor");
res = await getMaterials(request("/api/mobile/materials?slug=NOT_VALID"));
assert.equal(res.status, 400, "slug liar ditolak");
console.log("PASS 4/5 materi: published saja, detail terbuka, draf tertutup rapat");

/* ── 5. Kawat layar & navigasi ── */
const layarCheckin = read("../apps/mobile/app/checkin.tsx");
assert.match(layarCheckin, /expo-location/, "layar memakai GPS perangkat");
assert.match(layarCheckin, /accuracyM/, "akurasi ikut dilaporkan");
assert.match(layarCheckin, /apa adanya/, "layar menegaskan koordinat apa adanya");
assert.match(layarCheckin, /Izin lokasi ditolak/, "penolakan izin dilaporkan jujur");

const layarMateri = read("../apps/mobile/app/materials.tsx");
assert.match(layarMateri, /api\/mobile\/materials/, "layar memakai route materi");
assert.match(layarMateri, /published/, "hanya konten published");

const more = read("../apps/mobile/app/(tabs)/more.tsx");
assert.match(more, /router\.push\("\/checkin"\)/, "menu Absensi GPS terdaftar");
assert.match(more, /router\.push\("\/materials"\)/, "menu Materi belajar terdaftar");
assert.match(read("../apps/mobile/package.json"), /"expo-location": "~?58/, "dependensi expo-location terpasang");
const checkinsRoute = read("../src/app/api/mobile/checkins/route.ts");
assert.match(checkinsRoute, /set_config\('v9\.session_token_hash'/, "konteks sesi tervalidasi server");
assert.match(checkinsRoute, /member:self/, "guard member:self");
assert.match(read("../src/app/api/mobile/materials/route.ts"), /status = 'published'/, "filter published di server");
console.log("PASS 5/5 kawat: layar GPS & materi, menu, dependensi, guard server");
