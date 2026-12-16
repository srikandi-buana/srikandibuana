import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { createHash } from "node:crypto";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/mobile/tasks/route.ts");
const detail = read("../src/app/api/mobile/tasks/[id]/route.ts");
const commentsRoute = read("../src/app/api/mobile/tasks/[id]/comments/route.ts");
const commentsMigration = read("../db/migrations/0085_field_task_discussion.sql");
const attachmentsRoute = read("../src/app/api/mobile/tasks/[id]/attachments/route.ts");
const fileUploadRoute = read("../src/app/api/files/route.ts");
const fileDownloadRoute = read("../src/app/api/files/[id]/route.ts");
const screen = read("../apps/mobile/app/tasks.tsx");

assert.match(route, /request\.headers\.get\("authorization"\)/);
assert.match(route, /can\(identity, "member:self"\)/);
assert.match(route, /assigned_to_user_id = \$\{identity\.userId\}/);
assert.match(route, /task\.organization_id = \$\{identity\.organizationId\}/);
assert.match(route, /membership\.status = 'active'/);
assert.match(route, /membership\.valid_from/);
assert.match(route, /membership\.valid_until/);
assert.match(route, /createHash\("sha256"\)/);
assert.match(route, /set_config\('v9\.session_token_hash', \$\{tokenHash\}, true\)/);
assert.match(route, /LIMIT \$\{limit\} OFFSET \$\{offset\}/);
assert.ok(route.includes("created_at DESC, id ASC"));
assert.match(route, /limit > 50/);
assert.match(route, /offset > 100_000/);
assert.match(route, /filtered_total/);
assert.match(route, /hasMore: offset \+ tasks\.length < filteredTotal/);
assert.ok(route.includes('"Cache-Control": "no-store"'));
assert.match(detail, /assigned_to_user_id = \$\{identity\.userId\}/);
assert.match(commentsRoute, /can\(identity, "member:self"\)/);
assert.match(commentsRoute, /assigned_to_user_id = \$\{identity\.userId\}/);
assert.match(commentsRoute, /membership\.status = 'active'/);
assert.match(commentsRoute, /set_config\('v9\.session_token_hash', \$\{tokenHash\}, true\)/);
assert.match(commentsRoute, /text\.length > 3000/);
assert.match(commentsRoute, /member_task\.comment\.added/);
assert.match(commentsRoute, /INSERT INTO v9\.field_task_comments/);
assert.match(commentsMigration, /GRANT SELECT, INSERT/);
assert.match(commentsMigration, /REVOKE UPDATE, DELETE/);
assert.match(commentsMigration, /field_task_attachments/);
assert.match(attachmentsRoute, /uploaded_by = \$\{identity\.userId\}/);
assert.match(attachmentsRoute, /can\(identity, "files:read"\)/);
assert.match(attachmentsRoute, /can\(identity, "files:upload"\)/);
assert.match(attachmentsRoute, /WHERE NOT EXISTS \(SELECT 1 FROM inserted\)/);
assert.match(attachmentsRoute, /created \? 201 : 200/);
assert.match(attachmentsRoute, /category = 'task_attachment'/);
assert.match(attachmentsRoute, /set_config\('v9\.session_token_hash', \$\{tokenHash\}, true\)/);
assert.match(fileUploadRoute, /bearerAuthenticated/);
assert.match(fileDownloadRoute, /asset\.category === "task_attachment"/);
assert.match(fileDownloadRoute, /v9\.field_task_attachments/);
assert.match(screen, /\/comments`/);
assert.match(screen, /maxLength=\{3000\}/);
assert.match(screen, /expo-document-picker/);
assert.match(screen, /Pilih dan unggah lampiran/);
assert.match(screen, /downloadFileAsync/);
assert.match(screen, /loadMore\(\)/);
assert.match(screen, /\/api\/mobile\/tasks\?/);
assert.match(screen, /setData\(\(current\) => current \?/);
assert.match(screen, /mobileApi<TaskDetailPayload>\(`/);

const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = { identity: { userId: "20000000-0000-4000-8000-000000000001", organizationId: "10000000-0000-4000-8000-000000000001", permissions: ["member:self"] }, rows: [], queries: [], failQuery: false };
globalThis.__mobileTaskFixture = fixture;
const nextServer = moduleUrl(`export const NextResponse = { json(body, init = {}) { return new Response(JSON.stringify(body), init); } };`);
const sessionModule = moduleUrl(`export const getIdentity = async () => globalThis.__mobileTaskFixture.identity; export const can = (identity, permission) => !!identity && identity.permissions.includes(permission);`);
const dbModule = moduleUrl(`export const rowsFromResult = (result) => Array.isArray(result) ? result : []; export const getV9Sql = () => async (strings, ...params) => { const f = globalThis.__mobileTaskFixture; f.queries.push({ text: strings.join("$PARAM$"), params }); if (f.failQuery) throw new Error("fixture-db-error"); return f.rows; };`);
const executableRoute = moduleUrl(route
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`));
const { GET } = await import(executableRoute);
const token = "a".repeat(48);
const request = (query = "", authorization = `Bearer ${token}`) => new Request(`https://mobile.test/api/mobile/tasks${query}`, { headers: authorization ? { authorization } : {} });

let response = await GET(request("", ""));
assert.equal(response.status, 401);
fixture.identity = null;
response = await GET(request());
assert.equal(response.status, 401);
fixture.identity = { ...fixture.identity, userId: "20000000-0000-4000-8000-000000000001", organizationId: "10000000-0000-4000-8000-000000000001", permissions: [] };
response = await GET(request());
assert.equal(response.status, 403);
fixture.identity.permissions = ["member:self"];
for (const query of ["?offset=-1", "?limit=51", "?filter=unknown", "?field=field%20OR%201%3D1"]) {
  response = await GET(request(query));
  assert.equal(response.status, 400, `Invalid query should be rejected: ${query}`);
}
assert.equal(fixture.queries.length, 0, "Invalid requests must not query task data");
fixture.rows = [{
  total: 31, active: 24, overdue: 2, completed: 7, filtered_total: 30,
  task_id: "30000000-0000-4000-8000-000000000001", reference_no: "TSK-2026-000001",
  title: "Tugas contoh", description: null, field_key: "pelatihan", due_date: "2026-12-20",
  priority: "sedang", status: "belum", is_overdue: false,
}];
response = await GET(request("?offset=0&limit=25&filter=aktif&field=pelatihan"));
assert.equal(response.status, 200);
assert.equal(response.headers.get("cache-control"), "no-store");
const payload = await response.json();
assert.equal(payload.tasks.length, 1);
assert.equal(payload.summary.total, 31);
assert.equal(payload.page.filteredTotal, 30);
assert.equal(payload.page.hasMore, true);
assert.equal(fixture.queries.length, 1);
assert.ok(fixture.queries[0].params.includes(createHash("sha256").update(token).digest("hex")));
assert.ok(!fixture.queries[0].params.includes(token), "Raw bearer tokens must never be sent to SQL");
fixture.failQuery = true;
response = await GET(request());
assert.equal(response.status, 500);
assert.deepEqual(await response.json(), { ok: false, pesan: "Daftar tugas belum dapat dimuat." });
delete globalThis.__mobileTaskFixture;

console.log("Mobile task authorization, pagination, and route behavior: OK");
