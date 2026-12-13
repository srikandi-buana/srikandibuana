import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/api/mobile/tasks/[id]/attachments/route.ts", import.meta.url), "utf8");
const moduleUrl = (text) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(text, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = {
  identity: { userId: "20000000-0000-4000-8000-000000000001", organizationId: "10000000-0000-4000-8000-000000000001", name: "Anggota", permissions: ["member:self", "files:upload", "files:read"] },
  rows: [], queries: [], fail: false,
};
globalThis.__taskAttachmentFixture = fixture;
const nextServer = moduleUrl(`export const NextResponse = { json(body, init = {}) { return new Response(JSON.stringify(body), init); } };`);
const nextCache = moduleUrl(`export const revalidatePath = () => {};`);
const session = moduleUrl(`export const getIdentity = async () => globalThis.__taskAttachmentFixture.identity; export const can = (identity, permission) => !!identity && (identity.permissions.includes("*") || identity.permissions.includes(permission));`);
const db = moduleUrl(`export const rowsFromResult = (result) => Array.isArray(result) ? result : []; export const getV9Sql = () => async (strings, ...params) => { const f = globalThis.__taskAttachmentFixture; f.queries.push({ text: strings.join("$PARAM$"), params }); if (f.fail) throw new Error("fixture-db-error"); return f.rows; };`);
const fields = moduleUrl(`export const FIELDS_BY_SLUG = { pelatihan: {}, sekretariat: {} };`);
const executable = moduleUrl(source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { revalidatePath } from "next/cache";', `import { revalidatePath } from ${JSON.stringify(nextCache)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(db)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(session)};`)
  .replace('import { FIELDS_BY_SLUG } from "@/config/fields";', `import { FIELDS_BY_SLUG } from ${JSON.stringify(fields)};`));
const { GET, POST } = await import(executable);
const token = "c".repeat(48);
const taskId = "30000000-0000-4000-8000-000000000001";
const assetId = "40000000-0000-4000-8000-000000000001";
const context = { params: Promise.resolve({ id: taskId }) };
const request = (method = "GET", body, authorization = `Bearer ${token}`) => new Request(`https://mobile.test/api/mobile/tasks/${taskId}/attachments`, {
  method,
  headers: { ...(authorization ? { authorization } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

let response = await GET(request("GET", undefined, ""), context);
assert.equal(response.status, 401);
response = await POST(request("POST", { assetId: "bad" }), context);
assert.equal(response.status, 400);
assert.equal(fixture.queries.length, 0);

fixture.rows = [{ id: "50000000-0000-4000-8000-000000000001", task_id: taskId, asset_id: assetId, file_name: "rencana.pdf", mime_type: "application/pdf", size_bytes: 1024, created_at: "2026-12-10 10:00:00+00" }];
response = await POST(request("POST", { assetId }), context);
assert.equal(response.status, 201);
assert.equal(response.headers.get("cache-control"), "no-store");
const created = await response.json();
assert.equal(created.attachment.downloadPath, `/api/files/${assetId}`);
assert.ok(fixture.queries[0].text.includes("category = 'task_attachment'"));
assert.ok(fixture.queries[0].text.includes("INSERT INTO v9.field_task_attachments"));
assert.ok(fixture.queries[0].text.includes("member_task.attachment.added"));
assert.ok(fixture.queries[0].params.includes(createHash("sha256").update(token).digest("hex")));
assert.ok(!fixture.queries[0].params.includes(token));
assert.ok(fixture.queries[0].text.includes("WHERE NOT EXISTS (SELECT 1 FROM inserted)"));

fixture.rows = [{ ...fixture.rows[0], created: false }];
response = await POST(request("POST", { assetId }), context);
assert.equal(response.status, 200, "retrying a committed link is idempotent");
assert.equal((await response.json()).pesan, "Lampiran ini sudah tertaut pada tugas.");

fixture.queries = [];
fixture.rows = [{ task_id: taskId, link_id: "50000000-0000-4000-8000-000000000001", asset_id: assetId, file_name: "rencana.pdf", mime_type: "application/pdf", size_bytes: 1024, created_at: "2026-12-10 10:00:00+00" }];
response = await GET(request(), context);
assert.equal(response.status, 200);
assert.equal((await response.json()).attachments[0].fileName, "rencana.pdf");
assert.ok(fixture.queries[0].text.includes("LIMIT 50"));

fixture.rows = [];
response = await POST(request("POST", { assetId }), context);
assert.equal(response.status, 409, "Unowned files or inaccessible tasks cannot be linked");
fixture.fail = true;
response = await GET(request(), context);
assert.equal(response.status, 500);
assert.equal((await response.json()).pesan, "Lampiran tugas belum dapat dimuat.");
delete globalThis.__taskAttachmentFixture;
console.log("Mobile task attachment route behavior: OK");
