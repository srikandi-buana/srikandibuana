import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/mobile/secretariat/documents/route.ts");
const fileRoute = read("../src/app/api/secretariat/documents/[id]/file/route.ts");
const actionRoute = read("../src/app/api/mobile/secretariat/documents/[id]/route.ts");
const screen = read("../apps/mobile/app/secretariat.tsx");
const workspace = read("../apps/mobile/app/workspace.tsx");
const layout = read("../apps/mobile/app/_layout.tsx");

// Guard the mobile route contract and its tenant/visibility boundaries.
assert.match(route, /authorization/);
assert.match(route, /createHash\("sha256"\)/);
assert.match(route, /can\(identity, "secretariat:read"\)/);
assert.match(route, /document\.organization_id = \$\{identity\.organizationId\}/);
assert.match(route, /document\.visibility <> 'terbatas'/);
assert.match(route, /status > 100|limit > 100/);
assert.match(route, /LIMIT \$\{limit\} OFFSET \$\{offset\}/);
assert.match(route, /params\.get\("q"\)/);
assert.match(route, /document\.reference_no ILIKE/);
assert.match(route, /COALESCE\(document\.number, ''\) ILIKE/);
assert.match(route, /document\.category ILIKE/);
assert.match(route, /document\.category = \$\{rawCategory\}/);
assert.match(route, /document\.document_date >= NULLIF\(\$\{dateFrom\}, ''\)::date/);
assert.match(route, /document\.document_date <= NULLIF\(\$\{dateTo\}, ''\)::date/);
assert.match(screen, /Muat dokumen berikutnya/);
assert.match(screen, /query\.set\("q", searchQuery\)/);
assert.match(screen, /Cari judul, nomor, kategori/);
assert.match(screen, /Hapus pencarian/);
assert.match(screen, /Dokumen tidak ditemukan/);
assert.match(screen, /Terapkan tanggal/);
assert.match(screen, /CalendarDatePicker/);
assert.match(screen, /Bulan sebelumnya/);
assert.match(screen, /activeFilterSummary/);
assert.match(screen, /Semua kategori/);
assert.match(screen, /category: categoryFilter/);
assert.match(screen, /query\.set\("dateFrom", dateFrom\)/);
assert.match(screen, /query\.set\("dateTo", dateTo\)/);
assert.match(route, /Cache-Control.*no-store/);
assert.match(fileRoute, /getIdentityFromBearer/);
assert.match(actionRoute, /secretariat:documents:write/);
assert.match(actionRoute, /metadata_updated/);
assert.match(actionRoute, /secretariat_document\.finalized/);
assert.match(actionRoute, /secretariat_document\.archived/);
assert.match(actionRoute, /file_revision_uploaded/);
assert.match(actionRoute, /status = 'draft'/);
assert.match(screen, /action: "revision"/);
assert.match(screen, /hasGeneratedContent/);
assert.match(screen, /Revisi \{document\.file\.revisionNo\}/);
assert.match(fileRoute, /identity\.organizationId !== metadata\.organization_id/);
assert.match(fileRoute, /can\(identity, "secretariat:read"\)/);
assert.match(fileRoute, /metadata\.visibility === "terbatas"/);
assert.match(fileRoute, /private, no-store/);
assert.match(fileRoute, /X-Content-Type-Options/);
assert.match(screen, /\/api\/mobile\/secretariat\/documents/);
assert.match(screen, /downloadFileAsync/);
assert.match(screen, /Authorization: `Bearer \$\{token\}`/);
assert.match(screen, /X-SB-Context/);
assert.match(screen, /secretariat:documents:write/);
assert.match(screen, /registerDraft/);
assert.match(screen, /Edit metadata draf/);
assert.match(screen, /Simpan perubahan/);
assert.match(screen, /\/api\/files/);
assert.match(screen, /Tugas/);
assert.match(workspace, /href: "\/secretariat"/);
assert.match(workspace, /status: "Fondasi"/);
assert.match(layout, /Stack\.Screen name="secretariat"/);

// Execute the real mobile endpoint with isolated Next/session/database adapters.
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = { identity: null, db: new PGlite(), queries: [] };
const organizationId = "10000000-0000-4000-8000-000000000001";
const otherOrganizationId = "10000000-0000-4000-8000-000000000002";
const documentId = "30000000-0000-4000-8000-000000000001";
globalThis.__mobileSecretariatFixture = fixture;
await fixture.db.exec(`
  CREATE SCHEMA v9;
  CREATE SEQUENCE v9.document_reference_seq;
  CREATE TABLE v9.secretariat_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL,
    reference_no text NOT NULL UNIQUE DEFAULT ('DOC-TEST-' || nextval('v9.document_reference_seq')),
    number text, title text NOT NULL, category text NOT NULL, document_date date NOT NULL,
    owner_label text NOT NULL, visibility text NOT NULL, status text NOT NULL, description text,
    created_by uuid, updated_by uuid, updated_at timestamptz DEFAULT now(),
    finalized_by uuid, finalized_at timestamptz, archived_by uuid, archived_at timestamptz
  );
  CREATE TABLE v9.secretariat_document_files (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL, revision_no integer NOT NULL, file_name text NOT NULL,
    mime_type text NOT NULL, size_bytes integer NOT NULL, sha256 char(64), file_data bytea,
    asset_id uuid, uploaded_by uuid
  );
  CREATE TABLE v9.file_assets (
    id uuid PRIMARY KEY, organization_id uuid, uploaded_by uuid, category text, scope_kind text,
    file_name text, mime_type text, size_bytes integer, sha256 char(64), status text,
    cloudinary_asset_id text, cloudinary_public_id text, cloudinary_resource_type text,
    cloudinary_delivery_type text, cloudinary_version bigint, cloudinary_format text
  );
  CREATE TABLE v9.secretariat_document_generations (document_id uuid NOT NULL);
  CREATE TABLE v9.audit_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, actor_user_id uuid,
    action text NOT NULL, entity_type text NOT NULL, entity_id text NOT NULL, after_state jsonb
  );
`);
await fixture.db.query(`
  INSERT INTO v9.secretariat_documents(id, organization_id, reference_no, title, category, document_date, owner_label, visibility, status)
  VALUES
    ($1, $2, 'DOC-2026-000001', 'Notulen rapat', 'Notulen', '2026-12-01', 'Sekretariat', 'internal', 'final'),
    ('30000000-0000-4000-8000-000000000002', $2, 'DOC-2026-000002', 'Kontrak terbatas', 'Surat', '2026-12-02', 'Sekretariat', 'terbatas', 'final'),
    ('30000000-0000-4000-8000-000000000003', $3, 'DOC-2026-000003', 'Dokumen organisasi lain', 'Surat', '2026-12-03', 'Sekretariat', 'internal', 'final')
`, [documentId, organizationId, otherOrganizationId]);
await fixture.db.query(`INSERT INTO v9.secretariat_document_files(document_id, revision_no, file_name, mime_type, size_bytes, file_data) VALUES ($1, 1, 'notulen.pdf', 'application/pdf', 23, convert_to('%PDF-1.7 mobile fixture', 'UTF8'))`, [documentId]);
const nextServer = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new NextResponse(JSON.stringify(body), init); } }`);
const sessionModule = moduleUrl(`export const getIdentity = async () => globalThis.__mobileSecretariatFixture.identity; export const getIdentityFromBearer = async (token) => token === "b".repeat(48) ? globalThis.__mobileSecretariatFixture.identity : null; export const can = (identity, permission) => !!identity && (identity.permissions.includes("*") || identity.permissions.includes(permission));`);
const dbModule = moduleUrl(`export const rowsFromResult = (result) => result; export const getV9Sql = () => async (strings, ...params) => { const f = globalThis.__mobileSecretariatFixture; f.queries.push({ strings: [...strings], params }); const query = strings.reduce((text, part, index) => text + (index ? "$" + index : "") + part, ""); return (await f.db.query(query, params)).rows; };`);
const executableRoute = moduleUrl(route
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`));
const { GET, POST } = await import(executableRoute);
const token = "b".repeat(48);
const request = (query = "", auth = `Bearer ${token}`) => new Request(`https://mobile.test/api/mobile/secretariat/documents${query}`, { headers: auth ? { authorization: auth } : {} });

let response = await GET(request("", ""));
assert.equal(response.status, 401, "missing bearer must be unauthorized");
fixture.identity = { organizationId, userId: "20000000-0000-4000-8000-000000000001", name: "Petugas Uji", roleKey: "treasurer", permissions: [] };
response = await GET(request());
assert.equal(response.status, 403, "non-privileged session must be forbidden");
fixture.identity.permissions = ["secretariat:read"];
for (const query of ["?status=other", "?category=TidakAda", "?dateFrom=2026-02-30", "?dateFrom=2026-12-03&dateTo=2026-12-02", "?limit=101", "?limit=0", "?offset=-1"]) {
  response = await GET(request(query));
  assert.equal(response.status, 400, `invalid filter should be rejected: ${query}`);
}
assert.equal(fixture.queries.length, 0, "invalid requests must not query documents");
response = await GET(request("?status=final&limit=25"));
assert.equal(response.status, 200);
const payload = await response.json();
assert.equal(payload.documents.length, 1, "a role without restricted-document access sees only in-scope regular documents");
assert.equal(payload.documents[0].file.name, "notulen.pdf");
assert.equal(payload.documents[0].file.downloadPath, `/api/secretariat/documents/${documentId}/file?disposition=inline`);
assert.equal(payload.total, 1);
fixture.identity.roleKey = "organization_admin";
fixture.identity.permissions = ["secretariat:read", "secretariat:documents:write"];
response = await GET(request("?status=final&limit=1&offset=0"));
assert.equal(response.status, 200);
const firstPage = await response.json();
assert.equal(firstPage.documents.length, 1);
assert.equal(firstPage.total, 2, "authorized organization administrator can see limited documents");
assert.deepEqual(firstPage.capabilities, { read: true, register: true, edit: true, finalize: true, archive: true });
assert.equal(firstPage.page.hasMore, true);
response = await GET(request("?status=final&limit=1&offset=1"));
assert.equal(response.status, 200);
const secondPage = await response.json();
assert.equal(secondPage.documents.length, 1);
assert.equal(secondPage.page.hasMore, false);
fixture.identity.organizationId = organizationId;
fixture.identity.roleKey = "secretary";
response = await GET(request("?status=final&limit=25"));
assert.equal(response.status, 200);
assert.equal((await response.json()).documents.some((document) => document.title === "Dokumen organisasi lain"), false, "tenant scoping excludes unrelated organization data");
response = await GET(request("?status=final&q=notulen&limit=25"));
assert.equal(response.status, 200);
assert.equal((await response.json()).documents.length, 1, "search matches the real register rows");
const query = fixture.queries.at(-1);
assert.ok(query.strings.join(" ").includes("document.organization_id"));
assert.ok(query.params.includes(organizationId), "query is scoped to authenticated organization");
assert.ok(query.params.includes("final"), "selected status is parameterized");
assert.ok(query.params.includes(createHash("sha256").update(token).digest("hex")), "session token is hashed before SQL context");
assert.equal(response.headers.get("cache-control"), "no-store");
assert.deepEqual(payload.capabilities, { read: true, register: false, edit: false, finalize: false, archive: false });
response = await GET(request("?status=final&category=Notulen&dateFrom=2026-12-01&dateTo=2026-12-01&limit=25"));
assert.equal(response.status, 200);
const filteredPayload = await response.json();
assert.equal(filteredPayload.documents.length, 1, "category and inclusive date range filter the register rows");
assert.equal(filteredPayload.documents[0].id, documentId);
assert.deepEqual(filteredPayload.filter, { status: "final", query: "", category: "Notulen", dateFrom: "2026-12-01", dateTo: "2026-12-01", limit: 25 });

const draftInput = { number: "SOP-UJI-01", title: "SOP Layanan Mobile", category: "SOP", documentDate: "2026-12-10", ownerLabel: "Sekretariat", visibility: "internal", description: "Draf operasional dari mobile." };
const postRequest = (body, auth = `Bearer ${token}`) => new Request("https://mobile.test/api/mobile/secretariat/documents", {
  method: "POST", headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body: JSON.stringify(body),
});
response = await POST(postRequest(draftInput, ""));
assert.equal(response.status, 401, "registration requires authenticated bearer session");
fixture.identity.permissions = ["secretariat:read"];
response = await POST(postRequest(draftInput));
assert.equal(response.status, 403, "read-only role cannot create documents");
fixture.identity.permissions = ["secretariat:read", "secretariat:documents:write"];
response = await POST(postRequest({ ...draftInput, description: "x".repeat(25_000) }));
assert.equal(response.status, 413, "oversized JSON request is rejected before writes");
response = await POST(postRequest({ ...draftInput, documentDate: "2026-02-30" }));
assert.equal(response.status, 400, "invalid dates are rejected before writes");
response = await POST(postRequest({ ...draftInput, visibility: "publik" }));
assert.equal(response.status, 403, "public registration requires the separate publish capability");
response = await POST(postRequest(draftInput));
assert.equal(response.status, 201, "authorized secretary creates a persisted draft");
const createdDraft = await response.json();
assert.equal(createdDraft.document.reference_no, "DOC-TEST-1");
const persistedDraft = (await fixture.db.query("SELECT status, organization_id, created_by FROM v9.secretariat_documents WHERE id = $1", [createdDraft.document.id])).rows[0];
assert.deepEqual(persistedDraft, { status: "draft", organization_id: organizationId, created_by: fixture.identity.userId });
assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action = 'secretariat_document.registered'")).rows[0].n), 1, "draft creation is audited");
const uploadedAssetId = "40000000-0000-4000-8000-000000000001";
await fixture.db.query(`INSERT INTO v9.file_assets(id, organization_id, uploaded_by, category, scope_kind, file_name, mime_type, size_bytes, sha256, status)
  VALUES ($1, $2, $3, 'document', 'organization', 'sop.pdf', 'application/pdf', 512, repeat('a', 64), 'active')`, [uploadedAssetId, organizationId, fixture.identity.userId]);
response = await POST(postRequest({ ...draftInput, number: "SOP-UJI-02", title: "SOP Dengan Lampiran", assetId: uploadedAssetId }));
assert.equal(response.status, 201, "valid owned organization asset attaches in the registration transaction");
const attachedDraft = await response.json();
assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_document_files WHERE document_id = $1 AND asset_id = $2", [attachedDraft.document.id, uploadedAssetId])).rows[0].n), 1);
const foreignAssetId = "40000000-0000-4000-8000-000000000002";
await fixture.db.query(`INSERT INTO v9.file_assets(id, organization_id, uploaded_by, category, scope_kind, file_name, mime_type, size_bytes, sha256, status)
  VALUES ($1, $2, '20000000-0000-4000-8000-000000000099', 'document', 'organization', 'asing.pdf', 'application/pdf', 512, repeat('b', 64), 'active')`, [foreignAssetId, organizationId]);
response = await POST(postRequest({ ...draftInput, number: "SOP-UJI-03", title: "SOP Dengan Aset Tak Milik", assetId: foreignAssetId }));
assert.equal(response.status, 409, "an organization asset uploaded by another account cannot be attached");
assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_documents WHERE number = 'SOP-UJI-03'")).rows[0].n), 0, "failed asset authorization leaves no orphan draft");
const docsBeforeAuditFailure = Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_documents")).rows[0].n);
await fixture.db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_mobile_document_audit CHECK (action <> 'secretariat_document.registered') NOT VALID");
response = await POST(postRequest({ ...draftInput, number: "SOP-UJI-04", title: "Draf Harus Rollback" }));
assert.equal(response.status, 500, "audit failure is surfaced as failed registration");
assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_documents")).rows[0].n), docsBeforeAuditFailure, "document creation rolls back atomically if audit fails");
await fixture.db.exec("ALTER TABLE v9.audit_events DROP CONSTRAINT reject_mobile_document_audit");

const executableActionRoute = moduleUrl(actionRoute
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`));
const { PATCH } = await import(executableActionRoute);
const actionRequest = (id, body, auth = `Bearer ${token}`) => new Request(`https://mobile.test/api/mobile/secretariat/documents/${id}`, {
  method: "PATCH", headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body: JSON.stringify(body),
});
const contextFor = (id) => ({ params: Promise.resolve({ id }) });
response = await PATCH(actionRequest(createdDraft.document.id, { action: "archive" }, ""), contextFor(createdDraft.document.id));
assert.equal(response.status, 401, "document actions require the native bearer session");
fixture.identity.permissions = ["secretariat:read"];
response = await PATCH(actionRequest(createdDraft.document.id, { action: "archive" }), contextFor(createdDraft.document.id));
assert.equal(response.status, 403, "read-only users cannot mutate the register");
fixture.identity.permissions = ["secretariat:read", "secretariat:documents:write"];
response = await PATCH(actionRequest(createdDraft.document.id, { action: "update", ...draftInput, title: "SOP Mobile Diperbarui" }), contextFor(createdDraft.document.id));
assert.equal(response.status, 200, "draft metadata can be updated by an authorized writer");
assert.equal((await fixture.db.query("SELECT title FROM v9.secretariat_documents WHERE id = $1", [createdDraft.document.id])).rows[0].title, "SOP Mobile Diperbarui");
response = await PATCH(actionRequest(createdDraft.document.id, { action: "finalize" }), contextFor(createdDraft.document.id));
assert.equal(response.status, 409, "draft cannot be finalized without a live file revision");
await fixture.db.query("INSERT INTO v9.secretariat_document_generations(document_id) VALUES ($1)", [attachedDraft.document.id]);
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "update", ...draftInput, title: "Edit generator ditolak" }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 409, "generated document metadata is routed through its dedicated content workflow");
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "finalize" }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 409, "generated documents must use the dedicated endorsement workflow");
response = await GET(request("?status=draft&limit=50"));
assert.equal((await response.json()).documents.find((item) => item.id === attachedDraft.document.id).hasGeneratedContent, true, "register identifies generated documents for appropriate workflow handling");
await fixture.db.query("DELETE FROM v9.secretariat_document_generations WHERE document_id = $1", [attachedDraft.document.id]);
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "finalize" }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 200, "draft with a current active file can be finalized");
assert.equal((await fixture.db.query("SELECT status, finalized_by FROM v9.secretariat_documents WHERE id = $1", [attachedDraft.document.id])).rows[0].status, "final");
const revisionAssetId = "40000000-0000-4000-8000-000000000003";
const failedRevisionAssetId = "40000000-0000-4000-8000-000000000004";
await fixture.db.query(`INSERT INTO v9.file_assets(id, organization_id, uploaded_by, category, scope_kind, file_name, mime_type, size_bytes, sha256, status)
  VALUES ($1, $2, $3, 'document', 'organization', 'sop-revisi.pdf', 'application/pdf', 768, repeat('c', 64), 'active'),
         ($4, $2, $3, 'document', 'organization', 'sop-revisi-gagal.pdf', 'application/pdf', 768, repeat('d', 64), 'active')`, [revisionAssetId, organizationId, fixture.identity.userId, failedRevisionAssetId]);
await fixture.db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_mobile_revision_audit CHECK (action <> 'secretariat_document.file_revision_uploaded') NOT VALID");
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "revision", assetId: failedRevisionAssetId }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 500, "revision audit failure is surfaced instead of claiming success");
assert.equal((await fixture.db.query("SELECT status FROM v9.secretariat_documents WHERE id = $1", [attachedDraft.document.id])).rows[0].status, "final", "audit failure rolls back the final-to-draft transition");
assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_document_files WHERE document_id = $1", [attachedDraft.document.id])).rows[0].n), 1, "audit failure does not persist the revision file");
await fixture.db.exec("ALTER TABLE v9.audit_events DROP CONSTRAINT reject_mobile_revision_audit");
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "revision", assetId: revisionAssetId }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 200, "authorized uploader can add an owned active file revision");
assert.equal((await response.json()).revisionNo, 2);
const afterRevision = (await fixture.db.query("SELECT status, finalized_by, finalized_at FROM v9.secretariat_documents WHERE id = $1", [attachedDraft.document.id])).rows[0];
assert.equal(afterRevision.status, "draft", "a file revision returns finalized documents to draft");
assert.equal(afterRevision.finalized_by, null);
assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_document_files WHERE document_id = $1", [attachedDraft.document.id])).rows[0].n), 2);
response = await GET(request("?status=draft&limit=50"));
assert.equal(response.status, 200);
const revisedRegister = await response.json();
const revisedItem = revisedRegister.documents.find((item) => item.id === attachedDraft.document.id);
assert.equal(revisedItem.file.revisionNo, 2, "register exposes the latest file revision after the upload completes");
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "revision", assetId: revisionAssetId }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 409, "a linked upload cannot be reused as a second revision");
assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_document_files WHERE document_id = $1", [attachedDraft.document.id])).rows[0].n), 2);
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "finalize" }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 200, "reviewed current revision can be finalized again");
response = await PATCH(actionRequest(attachedDraft.document.id, { action: "update", ...draftInput }), contextFor(attachedDraft.document.id));
assert.equal(response.status, 409, "final metadata is locked unless a revision is submitted");
response = await PATCH(actionRequest(createdDraft.document.id, { action: "archive" }), contextFor(createdDraft.document.id));
assert.equal(response.status, 200, "authorized writer can archive a document");
assert.equal((await fixture.db.query("SELECT status, archived_by FROM v9.secretariat_documents WHERE id = $1", [createdDraft.document.id])).rows[0].status, "arsip");
response = await PATCH(actionRequest("30000000-0000-4000-8000-000000000003", { action: "archive" }), contextFor("30000000-0000-4000-8000-000000000003"));
assert.equal(response.status, 409, "document actions cannot cross organization boundaries");
fixture.identity.permissions = ["secretariat:read", "secretariat:documents:write"];

const cloudinaryModule = moduleUrl(`export const attachmentDisposition = (name, inline) => (inline ? "inline" : "attachment") + "; filename=\\\"" + name + "\\\""; export const fetchStoredAsset = async () => { throw new Error("not used for database-backed fixture"); };`);
const executableFileRoute = moduleUrl(fileRoute
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextServer)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`)
  .replace('import { can, getIdentity, getIdentityFromBearer } from "@/lib/session";', `import { can, getIdentity, getIdentityFromBearer } from ${JSON.stringify(sessionModule)};`)
  .replace('import {\n  attachmentDisposition, fetchStoredAsset, type StoredAssetRow,\n} from "@/lib/cloudinary-files";', `import { attachmentDisposition, fetchStoredAsset } from ${JSON.stringify(cloudinaryModule)};`));
const { GET: downloadDocument } = await import(executableFileRoute);
const fileRequest = (authorization = `Bearer ${token}`) => new Request(`https://mobile.test/api/secretariat/documents/${documentId}/file?disposition=inline`, { headers: authorization ? { authorization } : {} });
response = await downloadDocument(fileRequest(), { params: Promise.resolve({ id: documentId }) });
assert.equal(response.status, 200, "authorized mobile bearer can fetch the organization document file");
assert.equal(response.headers.get("cache-control"), "private, no-store");
assert.match(response.headers.get("content-disposition"), /^inline;/);
assert.equal(await response.text(), "%PDF-1.7 mobile fixture");
response = await downloadDocument(fileRequest("Bearer malformed"), { params: Promise.resolve({ id: documentId }) });
assert.equal(response.status, 404, "malformed mobile bearer cannot fall back to an anonymous/public request");
fixture.identity.organizationId = otherOrganizationId;
response = await downloadDocument(fileRequest(), { params: Promise.resolve({ id: documentId }) });
assert.equal(response.status, 404, "cross-organization document download is hidden");
fixture.identity.organizationId = organizationId;
fixture.identity.permissions = [];
response = await downloadDocument(fileRequest(), { params: Promise.resolve({ id: documentId }) });
assert.equal(response.status, 404, "missing Secretariat permission hides private document files");
await fixture.db.close();

console.log("Mobile Secretariat Workspace contract: PASS");
