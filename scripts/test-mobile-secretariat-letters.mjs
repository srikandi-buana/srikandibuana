import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const letterRoute = read("../src/app/api/mobile/secretariat/letters/route.ts");
const actionRoute = read("../src/app/api/mobile/secretariat/letters/[id]/route.ts");
const screen = read("../apps/mobile/app/secretariat-letters.tsx");
const workspace = read("../apps/mobile/app/workspace.tsx");
const layout = read("../apps/mobile/app/_layout.tsx");

assert.match(letterRoute, /secretariat:read/);
assert.match(letterRoute, /secretariat:letters:write/);
assert.match(letterRoute, /letter\.organization_id = \$\{identity\.organizationId\}/);
assert.match(letterRoute, /secretariat_letter\.registered/);
assert.match(actionRoute, /secretariat_letter\.status\./);
assert.match(actionRoute, /secretariat_letter\.corrected/);
assert.match(actionRoute, /letter\.organization_id = \$\{identity\.organizationId\}/);
assert.match(screen, /\/api\/mobile\/secretariat\/letters/);
assert.match(screen, /action: "correct"/);
assert.match(screen, /action: "advance"/);
assert.match(screen, /alasan dan masuk audit/);
assert.match(workspace, /susun draf template surat keluar/);
assert.match(layout, /Stack\.Screen name="secretariat-letters"/);
assert.match(layout, /Stack\.Screen name="secretariat-letter-draft"/);

const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = { identity: null, db: new PGlite() };
globalThis.__mobileSecretariatLettersFixture = fixture;
const nextModule = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new NextResponse(JSON.stringify(body), init); } }`);
const sessionModule = moduleUrl(`export const getIdentity = async () => globalThis.__mobileSecretariatLettersFixture.identity; export const can = (identity, permission) => !!identity && (identity.permissions.includes("*") || identity.permissions.includes(permission));`);
const dbModule = moduleUrl(`export const rowsFromResult = (result) => Array.isArray(result) ? result : result.rows; export const getV9Sql = () => async (strings, ...params) => { const text = strings.reduce((query, part, index) => query + (index ? "$" + index : "") + part, ""); return await globalThis.__mobileSecretariatLettersFixture.db.query(text, params); };`);
const dateInputModule = moduleUrl(read("../src/lib/secretariat-letter-input.ts"));
const replacement = (source) => source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextModule)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`)
  .replace('import { isLetterDate } from "@/lib/secretariat-letter-input";', `import { isLetterDate } from ${JSON.stringify(dateInputModule)};`);
const registerModule = await import(moduleUrl(replacement(letterRoute)));
const actionModule = await import(moduleUrl(replacement(actionRoute)));
const org = "10000000-0000-4000-8000-000000000001";
const otherOrg = "10000000-0000-4000-8000-000000000002";
const actor = "20000000-0000-4000-8000-000000000001";
const id = "30000000-0000-4000-8000-000000000001";
const otherId = "30000000-0000-4000-8000-000000000002";
const token = "b".repeat(48);
const request = (path = "", { method = "GET", body, auth = `Bearer ${token}` } = {}) => new Request(`https://mobile.test/api/mobile/secretariat/letters${path}`, {
  method,
  headers: { ...(auth ? { authorization: auth } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const patchLetter = (letterId, body, auth = `Bearer ${token}`) => actionModule.PATCH(
  request("", { method: "PATCH", body, auth }), { params: Promise.resolve({ id: letterId }) },
);

try {
  await fixture.db.exec(`
    CREATE SCHEMA v9;
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY, timezone text NOT NULL, status text NOT NULL);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY, organization_id uuid, actor_user_id uuid, action text, entity_type text, entity_id text, before_state jsonb, after_state jsonb);
    CREATE TABLE v9.secretariat_documents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, source_letter_id uuid, status text, created_at timestamptz DEFAULT now());
  `);
  await fixture.db.query("INSERT INTO v9.organizations VALUES ($1,'Asia/Jakarta','active'),($2,'Asia/Jakarta','active')", [org, otherOrg]);
  await fixture.db.query("INSERT INTO v9.user_accounts VALUES ($1)", [actor]);
  await fixture.db.exec(read("../db/migrations/0005_secretariat_letters.sql"));
  await fixture.db.query(`INSERT INTO v9.secretariat_letters(id, organization_id, reference_no, direction, number, subject, counterpart, letter_date, status, assignee_label, created_by, updated_by)
    VALUES ($1,$2,'REG-TEST-000001','masuk','001/TEST','Undangan koordinasi','Dinas Pertanian','2026-12-01','baru','Sekretariat',$3,$3),
           ($4,$5,'REG-OTHER-000001','keluar','001/OTHER','Dokumen tenant lain','Organisasi lain','2026-12-02','baru','Sekretariat',$3,$3)`, [id, org, actor, otherId, otherOrg]);

  let response = await registerModule.GET(request("", { auth: "" }));
  assert.equal(response.status, 401, "missing bearer rejected");
  fixture.identity = { organizationId: org, userId: actor, roleKey: "member", permissions: [] };
  response = await registerModule.GET(request());
  assert.equal(response.status, 403, "read permission required");
  fixture.identity.permissions = ["secretariat:read"];
  for (const query of ["?direction=invalid", "?status=invalid", "?limit=101", "?offset=-1"]) {
    response = await registerModule.GET(request(query));
    assert.equal(response.status, 400, `invalid filter rejected: ${query}`);
  }
  response = await registerModule.GET(request("?direction=masuk&status=baru&q=koordinasi&limit=25"));
  assert.equal(response.status, 200);
  let result = await response.json();
  assert.equal(result.letters.length, 1, "tenant-scoped search returns matching letter");
  assert.equal(result.letters[0].id, id);
  assert.equal(result.total, 1);
  assert.equal(result.letters[0].referenceNo, "REG-TEST-000001");
  assert.equal(result.letters[0].direction, "masuk");
  assert.equal(result.letters.some((letter) => letter.id === otherId), false, "foreign-tenant letters are hidden");
  assert.equal(response.headers.get("cache-control"), "no-store");

  const valid = { direction: "keluar", subject: "Surat pemberitahuan", counterpart: "Dinas Kabupaten", number: "002/SB/2026", assignee: "Sekretaris", letterDate: "2026-12-10" };
  response = await registerModule.POST(request("", { method: "POST", body: valid }));
  assert.equal(response.status, 403, "letter write permission required");
  fixture.identity.permissions = ["secretariat:read", "secretariat:letters:write"];
  response = await registerModule.POST(request("", { method: "POST", body: { ...valid, letterDate: "2026-02-30" } }));
  assert.equal(response.status, 400, "invalid dates are rejected before SQL");
  response = await registerModule.POST(request("", { method: "POST", body: valid }));
  assert.equal(response.status, 200);
  result = await response.json();
  const createdId = result.letter.id;
  assert.ok(createdId);
  assert.equal(result.letter.reference_no.startsWith("REG-"), true);
  assert.equal(result.letter.number, valid.number, "official number is preserved, not synthesized");
  assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='secretariat_letter.registered'")).rows[0].n), 1, "registration audit committed");
  response = await registerModule.POST(request("", { method: "POST", body: valid }));
  assert.equal(response.status, 409, "duplicate official number within direction is rejected");

  response = await patchLetter(createdId, { action: "advance", next: "selesai" });
  assert.equal(response.status, 409, "cannot skip the processing state");
  response = await patchLetter(createdId, { action: "advance", next: "diproses" });
  assert.equal(response.status, 200);
  const updatedAt = (await fixture.db.query("SELECT updated_at::text AS version FROM v9.secretariat_letters WHERE id=$1", [createdId])).rows[0].version;
  response = await patchLetter(createdId, {
    action: "correct", version: updatedAt, ...valid, subject: "Surat pemberitahuan dikoreksi", reason: "Koreksi sesuai dokumen sumber",
  });
  assert.equal(response.status, 200, "versioned correction accepted");
  assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='secretariat_letter.corrected'")).rows[0].n), 1, "correction audit committed");
  const staleVersion = updatedAt;
  response = await patchLetter(createdId, {
    action: "correct", version: staleVersion, ...valid, subject: "Koreksi versi lama", reason: "Stale correction must be blocked",
  });
  assert.equal(response.status, 409, "stale correction is blocked");
  response = await patchLetter(createdId, { action: "advance", next: "selesai" });
  assert.equal(response.status, 200);
  response = await patchLetter(createdId, {
    action: "correct", version: (await fixture.db.query("SELECT updated_at::text AS version FROM v9.secretariat_letters WHERE id=$1", [createdId])).rows[0].version,
    ...valid, subject: "Tidak boleh diubah", reason: "Dokumen sudah selesai di proses",
  });
  assert.equal(response.status, 409, "completed letter cannot be corrected");
  response = await patchLetter(otherId, { action: "advance", next: "diproses" });
  assert.equal(response.status, 409, "foreign tenant cannot change letter status");

  console.log("Mobile Secretariat letters API: tenant/read/write authorization, filters, registration/audit, duplicate number, status lifecycle, versioned correction and completion guard PASS");
} finally {
  await fixture.db.close();
}
