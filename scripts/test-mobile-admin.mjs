/**
 * test-mobile-admin.mjs — Mobile Super Admin (langkah 47): manajemen pengguna
 * & log audit. Menguji route daftar pengguna, ubah status akun (dengan audit +
 * pencabutan sesi), dan log audit — plus kawat layar & navigasi aplikasi.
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
globalThis.__maDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__maDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const nextServer = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new Response(JSON.stringify(body), { status: init.status ?? 200, headers: new Headers(init.headers) }); } }`);

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0055_super_user_role.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='audit_events'")).rows[0].n, 1, "tabel audit_events siap");
console.log("PASS 1/5 skema identitas + audit siap (0001+0055)");

/* ── Fixture ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const buat = async (nama, email, peran) => {
  const orang = (await db.query("INSERT INTO v9.people (full_name) VALUES ($1) RETURNING id", [nama])).rows[0].id;
  const user = (await db.query("INSERT INTO v9.user_accounts (person_id, email, password_hash, status) VALUES ($1,$2,'x','active') RETURNING id", [orang, email])).rows[0].id;
  await db.query("INSERT INTO v9.memberships (organization_id, person_id, status) VALUES ($1,$2,'active')", [org, orang]);
  if (peran) await db.query("INSERT INTO v9.role_assignments (organization_id, user_id, role_key, scope_kind) VALUES ($1,$2,$3,'organization')", [org, user, peran]);
  return user;
};
const adminId = await buat("Bu Admin", "admin@test.id", "organization_admin");
const targetId = await buat("Pak Target", "target@test.id", "member");
const founderId = await buat("Pendiri", "founder@test.id", "super_admin");
// Sesi aktif target — harus dicabut saat ditangguhkan.
await db.query("INSERT INTO v9.sessions (user_id, token_hash, expires_at) VALUES ($1, repeat('a',64), now() + interval '1 day')", [targetId]);

globalThis.__maIdentity = { userId: adminId, organizationId: org, name: "Bu Admin", permissions: ["membership:activate"] };
const sessionModule = moduleUrl(`export const getIdentity = async () => globalThis.__maIdentity;export const can = (identity, permission) => identity.permissions.includes("*") || identity.permissions.includes(permission);`);

const replace = (s) => s
  .replace(quote("next/server"), JSON.stringify(nextServer))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionModule));

const { GET: getUsers } = await import(moduleUrl(replace(read("../src/app/api/mobile/admin/users/route.ts"))));
const { POST: postStatus } = await import(moduleUrl(replace(read("../src/app/api/mobile/admin/users/status/route.ts"))));
const { GET: getAudit } = await import(moduleUrl(replace(read("../src/app/api/mobile/admin/audit/route.ts"))));

const TOKEN = "x".repeat(48);
const request = (path, method = "GET", body) => new Request(`https://mobile.test${path}`, {
  method,
  headers: { authorization: `Bearer ${TOKEN}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

/* ── 2. Daftar pengguna (runtime) ── */
let res = await getUsers(new Request("https://mobile.test/api/mobile/admin/users"));
assert.equal(res.status, 401, "tanpa sesi ditolak");
globalThis.__maIdentity = { userId: adminId, organizationId: org, name: "Bu Admin", permissions: ["member:self"] };
res = await getUsers(request("/api/mobile/admin/users"));
assert.equal(res.status, 403);
assert.match((await res.json()).pesan, /tidak tersedia/, "akun tanpa kewenangan ditolak jujur");
globalThis.__maIdentity = { userId: adminId, organizationId: org, name: "Bu Admin", permissions: ["membership:activate"] };

res = await getUsers(request("/api/mobile/admin/users?limit=10"));
assert.equal(res.status, 200);
let body = await res.json();
assert.equal(body.ok, true);
const target = body.users.find((row) => row.userId === targetId);
assert.ok(target, "target muncul di daftar");
assert.equal(target.status, "active");
assert.equal(body.users.find((row) => row.userId === adminId).isSelf, true, "akun sendiri ditandai");
assert.equal(body.users.find((row) => row.userId === founderId).isSuperAdmin, true, "pendiri ditandai");
assert.ok(body.summary.active >= 3, "ringkasan status jujur");

res = await getUsers(request(`/api/mobile/admin/users?q=${encodeURIComponent("target@test")}`));
body = await res.json();
assert.equal(body.users.length, 1, "pencarian email bekerja");
res = await getUsers(request("/api/mobile/admin/users?q=' OR 1=1--"));
assert.equal(res.status, 400, "pencarian liar ditolak");
res = await getUsers(request("/api/mobile/admin/users?limit=999"));
assert.equal(res.status, 400, "limit liar ditolak");
console.log("PASS 2/5 daftar pengguna: guard, pencarian, ringkasan, batas");

/* ── 3. Ubah status akun (runtime) ── */
res = await postStatus(request("/api/mobile/admin/users/status", "POST", { userId: adminId, status: "disabled", reason: "uji" }));
assert.equal(res.status, 400);
assert.match((await res.json()).pesan, /akun sendiri/, "self-change dicegah");
res = await postStatus(request("/api/mobile/admin/users/status", "POST", { userId: founderId, status: "suspended", reason: "uji" }));
assert.equal(res.status, 403);
assert.match((await res.json()).pesan, /Pendiri/, "akun pendiri dilindungi");
res = await postStatus(request("/api/mobile/admin/users/status", "POST", { userId: "00000000-0000-0000-0000-000000000000", status: "suspended", reason: "uji" }));
assert.equal(res.status, 404);
res = await postStatus(request("/api/mobile/admin/users/status", "POST", { userId: targetId, status: "aktif", reason: "uji" }));
assert.equal(res.status, 400, "status tak dikenal ditolak");
res = await postStatus(request("/api/mobile/admin/users/status", "POST", { userId: targetId, status: "suspended", reason: "x" }));
assert.equal(res.status, 400, "alasan terlalu pendek ditolak");

res = await postStatus(request("/api/mobile/admin/users/status", "POST", { userId: targetId, status: "suspended", reason: "Melanggar tata tertib uji." }));
assert.equal(res.status, 200);
body = await res.json();
assert.equal(body.status, "suspended");
assert.ok(body.revokedSessions >= 1, "sesi perangkat target dicabut");
const auditRow = (await db.query("SELECT before_state, after_state FROM v9.audit_events WHERE action='user.account.status.changed' AND entity_id=$1", [targetId])).rows[0];
assert.equal(auditRow.before_state.status, "active", "status sebelumnya direkam");
assert.equal(auditRow.after_state.status, "suspended");
assert.equal(auditRow.after_state.reason, "Melanggar tata tertib uji.", "alasan masuk audit");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.sessions WHERE user_id=$1 AND revoked_at IS NULL", [targetId])).rows[0].n, 0, "tidak ada sesi hidup tersisa");
res = await postStatus(request("/api/mobile/admin/users/status", "POST", { userId: targetId, status: "suspended", reason: "Lagi." }));
assert.equal(res.status, 409, "status sama ditolak terbuka-terangan");
console.log("PASS 3/5 ubah status: guard lengkap, audit sebelum-sesudah, sesi dicabut");

/* ── 4. Log audit (runtime) ── */
globalThis.__maIdentity = { userId: adminId, organizationId: org, name: "Bu Admin", permissions: ["member:self"] };
res = await getAudit(request("/api/mobile/admin/audit"));
assert.equal(res.status, 403);
globalThis.__maIdentity = { userId: adminId, organizationId: org, name: "Bu Admin", permissions: ["membership:activate"] };
res = await getAudit(request("/api/mobile/admin/audit?limit=10"));
assert.equal(res.status, 200);
body = await res.json();
const peristiwa = body.events.find((row) => row.action === "user.account.status.changed");
assert.ok(peristiwa, "peristiwa perubahan status terbaca");
assert.equal(peristiwa.actorName, "Bu Admin", "pelaku tampil sebagai nama");
res = await getAudit(request("/api/mobile/admin/audit?action=user.account.status.changed&limit=10"));
body = await res.json();
assert.ok(body.events.every((row) => row.action === "user.account.status.changed"), "filter aksi bekerja");
res = await getAudit(request("/api/mobile/admin/audit?action=DROP TABLE"));
assert.equal(res.status, 400, "filter aksi liar ditolak");
res = await getAudit(request("/api/mobile/admin/audit?limit=999"));
assert.equal(res.status, 400);
console.log("PASS 4/5 log audit: guard, pelaku bernama, filter, batas");

/* ── 5. Kawat layar & navigasi ── */
for (const file of ["src/app/api/mobile/admin/users/route.ts", "src/app/api/mobile/admin/users/status/route.ts", "src/app/api/mobile/admin/audit/route.ts"]) {
  const sumber = read(`../${file}`);
  assert.match(sumber, /set_config\('v9\.session_token_hash'/, `${file}: konteks sesi tervalidasi`);
  assert.match(sumber, /membership:activate/, `${file}: guard membership:activate`);
}
const usersRoute = read("../src/app/api/mobile/admin/users/status/route.ts");
assert.match(usersRoute, /audit_events/, "mutasi menulis audit");
assert.match(usersRoute, /revoked_at/, "sesi dicabut saat dinonaktifkan");
const layarUsers = read("../apps/mobile/app/admin-users.tsx");
assert.match(layarUsers, /api\/mobile\/admin\/users\/status/, "layar memakai route ubah status");
assert.match(layarUsers, /Alasan perubahan/, "alasan wajib tampil di layar");
assert.match(layarUsers, /Pendiri/, "perlindungan akun pendiri tampil jujur");
const layarAudit = read("../apps/mobile/app/admin-audit.tsx");
assert.match(layarAudit, /api\/mobile\/admin\/audit/, "layar memakai route log audit");
assert.match(layarAudit, /tidak dapat dihapus/, "sifat permanen dijelaskan");
const more = read("../apps/mobile/app/(tabs)/more.tsx");
assert.match(more, /router\.push\("\/admin-users"\)/, "menu Manajemen pengguna terdaftar");
assert.match(more, /router\.push\("\/admin-audit"\)/, "menu Log audit terdaftar");
assert.match(more, /membership:activate/, "menu hanya tampil untuk kewenangan");
console.log("PASS 5/5 kawat: guard server, audit+sesi, layar, menu");
