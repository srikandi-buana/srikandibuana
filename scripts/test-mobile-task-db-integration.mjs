import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const moduleUrl = (text) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(text, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const orgId = "10000000-0000-4000-8000-000000000001";
const memberId = "20000000-0000-4000-8000-000000000001";
const otherMemberId = "20000000-0000-4000-8000-000000000002";
const taskId = "30000000-0000-4000-8000-000000000001";
const inaccessibleTaskId = "30000000-0000-4000-8000-000000000002";
const assetId = "40000000-0000-4000-8000-000000000001";
const fixture = {
  db: new PGlite(),
  identity: { userId: memberId, organizationId: orgId, name: "Anggota Uji", permissions: ["member:self", "files:read", "files:upload"] },
  revalidated: [],
};
globalThis.__mobileTaskDbTest = fixture;

const dbModule = moduleUrl(`
  export const rowsFromResult = (value) => value;
  export const getV9Sql = () => async (strings, ...values) => {
    const query = strings.reduce((sql, part, index) => sql + (index ? "$" + index : "") + part, "");
    return (await globalThis.__mobileTaskDbTest.db.query(query, values)).rows;
  };
`);
const sessionModule = moduleUrl(`
  export const SESSION_COOKIE = "sb_v9_session";
  export const getIdentity = async () => globalThis.__mobileTaskDbTest.identity;
  export const getIdentityFromBearer = async (token) => token === "x".repeat(48) ? globalThis.__mobileTaskDbTest.identity : null;
  export const can = (identity, permission) => identity.permissions.includes("*") || identity.permissions.some((grant) =>
    grant === permission || (grant.endsWith(":*") && permission.startsWith(grant.slice(0, -1))) ||
    (grant.endsWith("*") && permission.startsWith(grant.slice(0, -1))) ||
    (grant === "field:read" && permission.startsWith("field:") && permission.endsWith(":read"))
  );
`);
const nextServer = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new Response(JSON.stringify(body), init); } };`);
const nextHeaders = moduleUrl(`export const cookies = async () => ({ get: () => undefined });`);
const nextCache = moduleUrl(`export const revalidatePath = (path) => globalThis.__mobileTaskDbTest.revalidated.push(path);`);
const cloudinaryModule = moduleUrl(`export const attachmentDisposition = (name, inline) => (inline ? 'inline' : 'attachment') + '; filename="' + name + '"'; export const fetchStoredAsset = async () => new Response('%PDF-1.7 fixture');`);
const fieldsModule = moduleUrl(`export const FIELDS_BY_SLUG = { pelatihan: {}, sekretariat: {} };`);
const replaceImports = (source) => source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { cookies } from "next/headers";', `import { cookies } from ${JSON.stringify(nextHeaders)};`)
  .replace('import { revalidatePath } from "next/cache";', `import { revalidatePath } from ${JSON.stringify(nextCache)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getIdentity, can, SESSION_COOKIE } from "@/lib/session";', `import { getIdentity, can, SESSION_COOKIE } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getIdentity, getIdentityFromBearer, can, SESSION_COOKIE } from "@/lib/session";', `import { getIdentity, getIdentityFromBearer, can, SESSION_COOKIE } from ${JSON.stringify(sessionModule)};`)
  .replace('import { FIELDS_BY_SLUG } from "@/config/fields";', `import { FIELDS_BY_SLUG } from ${JSON.stringify(fieldsModule)};`)
  .replace('import {\n  attachmentDisposition, fetchStoredAsset, type StoredAssetRow,\n} from "@/lib/cloudinary-files";', `import { attachmentDisposition, fetchStoredAsset } from ${JSON.stringify(cloudinaryModule)};`);
const commentsModule = moduleUrl(replaceImports(read("../src/app/api/mobile/tasks/[id]/comments/route.ts")));
const attachmentsModule = moduleUrl(replaceImports(read("../src/app/api/mobile/tasks/[id]/attachments/route.ts")));
const fileDownloadModule = moduleUrl(replaceImports(read("../src/app/api/files/[id]/route.ts")));
const { GET: getComments, POST: postComment } = await import(commentsModule);
const { GET: getAttachments, POST: postAttachment } = await import(attachmentsModule);
const { GET: downloadFile } = await import(fileDownloadModule);
const token = "x".repeat(48);
const request = (path, method = "GET", body) => new Request(`https://mobile.test${path}`, {
  method,
  headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const context = (id) => ({ params: Promise.resolve({ id }) });
const count = async (table) => Number((await fixture.db.query(`SELECT count(*)::int AS n FROM v9.${table}`)).rows[0].n);

try {
  await fixture.db.exec(`
    CREATE SCHEMA v9;
    CREATE ROLE v9_app;
    CREATE TABLE v9.organizations (id uuid PRIMARY KEY);
    CREATE TABLE v9.user_accounts (id uuid PRIMARY KEY, person_id uuid, email text, status text NOT NULL DEFAULT 'active');
    CREATE TABLE v9.people (id uuid PRIMARY KEY, preferred_name text, full_name text NOT NULL, status text NOT NULL DEFAULT 'active');
    CREATE TABLE v9.memberships (person_id uuid NOT NULL, organization_id uuid NOT NULL, status text NOT NULL DEFAULT 'active', valid_from date, valid_until date);
    CREATE TABLE v9.field_tasks (id uuid PRIMARY KEY, organization_id uuid NOT NULL, field_key text NOT NULL DEFAULT 'pelatihan', assigned_to_user_id uuid, created_by uuid);
    CREATE TABLE v9.file_assets (id uuid PRIMARY KEY, organization_id uuid NOT NULL, uploaded_by uuid, category text NOT NULL, scope_kind text NOT NULL, scope_ref text, status text NOT NULL DEFAULT 'active', file_name text NOT NULL, mime_type text NOT NULL, size_bytes bigint NOT NULL, sha256 char(64) NOT NULL DEFAULT repeat('0',64), cloudinary_asset_id text, cloudinary_public_id text, cloudinary_resource_type text, cloudinary_delivery_type text, cloudinary_version bigint, cloudinary_format text, created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz);
    CREATE TABLE v9.secretariat_document_files (asset_id uuid, document_id uuid, revision_no integer);
    CREATE TABLE v9.secretariat_documents (id uuid, status text, visibility text);
    CREATE TABLE v9.audit_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, actor_user_id uuid, action text NOT NULL, entity_type text NOT NULL, entity_id text NOT NULL, after_state jsonb);
    CREATE TABLE v9.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL);
  `);
  await fixture.db.exec(read("../db/migrations/0085_field_task_discussion.sql"));
  await fixture.db.query("INSERT INTO v9.organizations(id) VALUES ($1)", [orgId]);
  await fixture.db.query("INSERT INTO v9.people(id,full_name) VALUES ($1,'Anggota Uji'),($2,'Anggota Lain')", ["50000000-0000-4000-8000-000000000001", "50000000-0000-4000-8000-000000000002"]);
  await fixture.db.query("INSERT INTO v9.user_accounts(id,person_id,email) VALUES ($1,$2,'member@example.test'),($3,$4,'other@example.test')", [memberId, "50000000-0000-4000-8000-000000000001", otherMemberId, "50000000-0000-4000-8000-000000000002"]);
  await fixture.db.query("INSERT INTO v9.memberships(person_id,organization_id) VALUES ($1,$3),($2,$3)", ["50000000-0000-4000-8000-000000000001", "50000000-0000-4000-8000-000000000002", orgId]);
  await fixture.db.query("INSERT INTO v9.field_tasks(id,organization_id,assigned_to_user_id) VALUES ($1,$3,$2),($4,$3,$5)", [taskId, memberId, orgId, inaccessibleTaskId, otherMemberId]);
  await fixture.db.query("INSERT INTO v9.file_assets(id,organization_id,uploaded_by,category,scope_kind,file_name,mime_type,size_bytes) VALUES ($1,$2,$3,'task_attachment','self','rencana.pdf','application/pdf',1024)", [assetId, orgId, memberId]);

  let response = await getComments(request(`/api/mobile/tasks/${taskId}/comments`), context(taskId));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).comments, []);

  response = await postComment(request(`/api/mobile/tasks/${taskId}/comments`, "POST", { body: "Catatan tersimpan di basis data." }), context(taskId));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).comment.author, "Anggota Uji");
  assert.equal(await count("field_task_comments"), 1);
  assert.equal(await count("audit_events"), 1);
  response = await getComments(request(`/api/mobile/tasks/${taskId}/comments`), context(taskId));
  assert.equal((await response.json()).comments[0].body, "Catatan tersimpan di basis data.");

  response = await getComments(request(`/api/mobile/tasks/${inaccessibleTaskId}/comments`), context(inaccessibleTaskId));
  assert.equal(response.status, 404, "a member cannot read another member's task discussion");
  response = await postComment(request(`/api/mobile/tasks/${inaccessibleTaskId}/comments`, "POST", { body: "Tidak boleh." }), context(inaccessibleTaskId));
  assert.equal(response.status, 404);
  assert.equal(await count("field_task_comments"), 1);

  response = await postAttachment(request(`/api/mobile/tasks/${taskId}/attachments`, "POST", { assetId }), context(taskId));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).attachment.assetId, assetId);
  assert.equal(await count("field_task_attachments"), 1);
  assert.equal(await count("audit_events"), 2);
  response = await postAttachment(request(`/api/mobile/tasks/${taskId}/attachments`, "POST", { assetId }), context(taskId));
  assert.equal(response.status, 200, "retry after a committed link returns the existing attachment");
  assert.equal((await response.json()).pesan, "Lampiran ini sudah tertaut pada tugas.");
  assert.equal(await count("field_task_attachments"), 1);
  assert.equal(await count("audit_events"), 2, "idempotent retry does not duplicate audit events");
  response = await getAttachments(request(`/api/mobile/tasks/${taskId}/attachments`), context(taskId));
  assert.equal((await response.json()).attachments[0].fileName, "rencana.pdf");
  response = await getAttachments(request(`/api/mobile/tasks/${inaccessibleTaskId}/attachments`), context(inaccessibleTaskId));
  assert.equal(response.status, 404, "a member cannot list another member's task attachments");

  const fileRequest = (authorization = `Bearer ${token}`) => new Request(`https://mobile.test/api/files/${assetId}?disposition=inline`, {
    headers: authorization ? { authorization } : {},
  });
  response = await downloadFile(fileRequest(), { params: Promise.resolve({ id: assetId }) });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.match(response.headers.get("content-disposition"), /^inline;/);
  assert.equal(await response.text(), "%PDF-1.7 fixture");
  fixture.identity = { userId: otherMemberId, organizationId: orgId, name: "Anggota Lain", permissions: ["member:self", "files:read"] };
  response = await downloadFile(fileRequest(), { params: Promise.resolve({ id: assetId }) });
  assert.equal(response.status, 404, "an unrelated member cannot download an unassigned task attachment");
  fixture.identity = { userId: memberId, organizationId: orgId, name: "Anggota Uji", permissions: ["member:self", "files:read", "files:upload"] };
  response = await downloadFile(fileRequest("Bearer not-a-valid-session-token"), { params: Promise.resolve({ id: assetId }) });
  assert.equal(response.status, 404, "a malformed bearer token cannot fall back to cookies or bypass task access");

  await fixture.db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_task_comment CHECK (action <> 'member_task.comment.added') NOT VALID");
  response = await postComment(request(`/api/mobile/tasks/${taskId}/comments`, "POST", { body: "Harus rollback." }), context(taskId));
  assert.equal(response.status, 500);
  assert.equal(await count("field_task_comments"), 1, "comment insert rolls back with audit failure");
  await fixture.db.exec("ALTER TABLE v9.audit_events DROP CONSTRAINT reject_task_comment");
  await fixture.db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_task_attachment CHECK (action <> 'member_task.attachment.added') NOT VALID");
  const secondAsset = "40000000-0000-4000-8000-000000000002";
  await fixture.db.query("INSERT INTO v9.file_assets(id,organization_id,uploaded_by,category,scope_kind,file_name,mime_type,size_bytes) VALUES ($1,$2,$3,'task_attachment','self','bukti.pdf','application/pdf',512)", [secondAsset, orgId, memberId]);
  response = await postAttachment(request(`/api/mobile/tasks/${taskId}/attachments`, "POST", { assetId: secondAsset }), context(taskId));
  assert.equal(response.status, 500);
  assert.equal(await count("field_task_attachments"), 1, "attachment link rolls back with audit failure");

  const grants = (await fixture.db.query(`SELECT has_table_privilege('v9_app','v9.field_task_comments','SELECT') AS can_read, has_table_privilege('v9_app','v9.field_task_comments','INSERT') AS can_insert, has_table_privilege('v9_app','v9.field_task_comments','UPDATE') AS can_update`)).rows[0];
  assert.deepEqual(grants, { can_read: true, can_insert: true, can_update: false });
  console.log("Mobile task DB integration PASS: migration/grants, real route SQL, assigned-task access, persisted discussion, idempotent links, private authenticated download, and audit atomicity. Local PGlite only; no live-account/device QA.");
} finally {
  delete globalThis.__mobileTaskDbTest;
  await fixture.db.close();
}
