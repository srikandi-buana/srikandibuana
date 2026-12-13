import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/api/mobile/tasks/[id]/comments/route.ts", import.meta.url), "utf8");
const moduleUrl = (text) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(text, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = {
  identity: { userId: "20000000-0000-4000-8000-000000000001", organizationId: "10000000-0000-4000-8000-000000000001", name: "Anggota", permissions: ["member:self"] },
  rows: [], queries: [], fail: false,
};
globalThis.__taskCommentFixture = fixture;
const nextServer = moduleUrl(`export const NextResponse = { json(body, init = {}) { return new Response(JSON.stringify(body), init); } };`);
const nextCache = moduleUrl(`export const revalidatePath = () => {};`);
const session = moduleUrl(`export const getIdentity = async () => globalThis.__taskCommentFixture.identity; export const can = (identity, permission) => !!identity && (identity.permissions.includes("*") || identity.permissions.includes(permission));`);
const db = moduleUrl(`export const rowsFromResult = (result) => Array.isArray(result) ? result : []; export const getV9Sql = () => async (strings, ...params) => { const f = globalThis.__taskCommentFixture; f.queries.push({ text: strings.join("$PARAM$"), params }); if (f.fail) throw new Error("fixture-db-error"); return f.rows; };`);
const fields = moduleUrl(`export const FIELDS_BY_SLUG = { pelatihan: {}, sekretariat: {} };`);
const executable = moduleUrl(source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { revalidatePath } from "next/cache";', `import { revalidatePath } from ${JSON.stringify(nextCache)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(db)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(session)};`)
  .replace('import { FIELDS_BY_SLUG } from "@/config/fields";', `import { FIELDS_BY_SLUG } from ${JSON.stringify(fields)};`));
const { GET, POST } = await import(executable);
const token = "b".repeat(48);
const context = { params: Promise.resolve({ id: "30000000-0000-4000-8000-000000000001" }) };
const request = (method = "GET", body, authorization = `Bearer ${token}`) => new Request("https://mobile.test/api/mobile/tasks/30000000-0000-4000-8000-000000000001/comments", {
  method,
  headers: { ...(authorization ? { authorization } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

let response = await GET(request("GET", undefined, ""), context);
assert.equal(response.status, 401);
response = await POST(request("POST", { body: "ok" }, ""), context);
assert.equal(response.status, 401);

fixture.queries = [];
response = await POST(request("POST", { body: "  \n " }), context);
assert.equal(response.status, 400);
response = await POST(request("POST", { body: "x".repeat(3001) }), context);
assert.equal(response.status, 400);
assert.equal(fixture.queries.length, 0, "Invalid comments must not reach SQL");

fixture.rows = [{
  id: "40000000-0000-4000-8000-000000000001", task_id: "30000000-0000-4000-8000-000000000001",
  body: "Update pertama\nBaris kedua", author: "Anggota", author_user_id: fixture.identity.userId, created_at: "2026-12-10 10:30:00+00",
}];
response = await POST(request("POST", { body: "  Update pertama\r\nBaris kedua  " }), context);
assert.equal(response.status, 201);
assert.equal(response.headers.get("cache-control"), "no-store");
const created = await response.json();
assert.equal(created.comment.body, "Update pertama\nBaris kedua");
assert.equal(fixture.queries.length, 1);
assert.ok(fixture.queries[0].text.includes("INSERT INTO v9.field_task_comments"));
assert.ok(fixture.queries[0].text.includes("member_task.comment.added"));
assert.ok(fixture.queries[0].params.includes(createHash("sha256").update(token).digest("hex")));
assert.ok(!fixture.queries[0].params.includes(token), "Raw session tokens must not be sent to SQL");

fixture.queries = [];
fixture.rows = [{ task_id: "30000000-0000-4000-8000-000000000001", id: created.comment.id, body: created.comment.body, author: created.comment.author, author_user_id: fixture.identity.userId, created_at: created.comment.createdAt }];
response = await GET(request(), context);
assert.equal(response.status, 200);
assert.deepEqual((await response.json()).comments.map((item) => item.body), ["Update pertama\nBaris kedua"]);
assert.ok(fixture.queries[0].text.includes("LIMIT 100"));
assert.ok(fixture.queries[0].text.includes("set_config('v9.session_token_hash'"));

fixture.rows = [];
response = await POST(request("POST", { body: "A valid update" }), context);
assert.equal(response.status, 404, "A task outside the caller's allowed scope is not writable");
fixture.fail = true;
response = await GET(request(), context);
assert.equal(response.status, 500);
assert.equal((await response.json()).pesan, "Komentar tugas belum dapat dimuat.");
delete globalThis.__taskCommentFixture;
console.log("Mobile task comment route behavior: OK");
