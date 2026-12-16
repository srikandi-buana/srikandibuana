import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const source = read("../src/app/api/mobile/secretariat/letters/[id]/draft/route.ts");
const screen = read("../apps/mobile/app/secretariat-letter-draft.tsx");
const registerScreen = read("../apps/mobile/app/secretariat-letters.tsx");
const workspace = read("../apps/mobile/app/workspace.tsx");
const layout = read("../apps/mobile/app/_layout.tsx");
assert.match(source, /secretariat:documents:write/);
assert.match(source, /letter\.direction = 'keluar'/);
assert.match(source, /source_letter_id/);
assert.match(source, /secretariat_document\.generated/);
assert.match(screen, /tidak difinalkan/);
assert.match(registerScreen, /Susun draf naskah/);
assert.match(workspace, /susun draf template surat keluar/);
assert.match(layout, /Stack\.Screen name="secretariat-letter-draft"/);

const moduleUrl = (sourceText) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(sourceText, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = { identity: null, db: new PGlite() };
globalThis.__mobileSecretariatLetterDraftFixture = fixture;
const nextModule = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new NextResponse(JSON.stringify(body), init); } }`);
const sessionModule = moduleUrl(`export const getIdentity = async () => globalThis.__mobileSecretariatLetterDraftFixture.identity; export const can = (identity, permission) => !!identity && (identity.permissions.includes("*") || identity.permissions.includes(permission));`);
const dbModule = moduleUrl(`export const rowsFromResult = (result) => Array.isArray(result) ? result : result.rows; export const getV9Sql = () => async (strings, ...params) => { const text = strings.reduce((query, part, index) => query + (index ? "$" + index : "") + part, ""); return await globalThis.__mobileSecretariatLetterDraftFixture.db.query(text, params); };`);
const templatesModule = moduleUrl(read("../src/lib/secretariat-templates.ts"));
const routeUrl = moduleUrl(source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextModule)};`)
  .replace('import { can, getIdentity } from "@/lib/session";', `import { can, getIdentity } from ${JSON.stringify(sessionModule)};`)
  .replace('import { getV9Sql, rowsFromResult } from "@/lib/db";', `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`)
  .replace('import { getSecretariatTemplate, type GeneratedDocumentContent } from "@/lib/secretariat-templates";', `import { getSecretariatTemplate } from ${JSON.stringify(templatesModule)};`));
const route = await import(routeUrl);
const org = "10000000-0000-4000-8000-000000000001";
const otherOrg = "10000000-0000-4000-8000-000000000002";
const actor = "20000000-0000-4000-8000-000000000001";
const letterId = "30000000-0000-4000-8000-000000000001";
const incomingId = "30000000-0000-4000-8000-000000000002";
const foreignId = "30000000-0000-4000-8000-000000000003";
const token = "c".repeat(48);
const request = ({ id = letterId, method = "GET", body, auth = `Bearer ${token}` } = {}) => new Request(`https://mobile.test/api/mobile/secretariat/letters/${id}/draft`, {
  method,
  headers: { ...(auth ? { authorization: auth } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const call = (method, body, options = {}) => route[method](request({ ...options, method, body }), { params: Promise.resolve({ id: options.id ?? letterId }) });

try {
  await fixture.db.exec(`
    CREATE SCHEMA v9;
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.organizations(
      id uuid PRIMARY KEY, legal_name text NOT NULL, short_name text NOT NULL,
      address text, timezone text NOT NULL, status text NOT NULL
    );
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.audit_events(
      id bigint GENERATED ALWAYS AS IDENTITY, organization_id uuid, actor_user_id uuid,
      action text, entity_type text, entity_id text, before_state jsonb, after_state jsonb
    );
  `);
  await fixture.db.query(`INSERT INTO v9.organizations VALUES
    ($1,'Organisasi Uji','OU','Jalan Merdeka 1','Asia/Jakarta','active'),
    ($2,'Organisasi Lain','OL',NULL,'Asia/Jakarta','active')`, [org, otherOrg]);
  await fixture.db.query("INSERT INTO v9.user_accounts VALUES ($1)", [actor]);
  await fixture.db.exec(read("../db/migrations/0005_secretariat_letters.sql"));
  await fixture.db.exec(`
    CREATE SEQUENCE v9.secretariat_document_reference_seq;
    CREATE TABLE v9.secretariat_documents (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id uuid NOT NULL REFERENCES v9.organizations(id),
      reference_no text NOT NULL UNIQUE DEFAULT ('DOC-' || lpad(nextval('v9.secretariat_document_reference_seq')::text, 6, '0')),
      number text, title text NOT NULL, category text NOT NULL,
      document_date date NOT NULL, owner_label text NOT NULL,
      visibility text NOT NULL DEFAULT 'internal', status text NOT NULL DEFAULT 'draft',
      description text, source_letter_id uuid REFERENCES v9.secretariat_letters(id),
      created_by uuid REFERENCES v9.user_accounts(id), updated_by uuid REFERENCES v9.user_accounts(id),
      finalized_by uuid REFERENCES v9.user_accounts(id), finalized_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX secretariat_documents_active_source_letter_uq
      ON v9.secretariat_documents(source_letter_id)
      WHERE source_letter_id IS NOT NULL AND status <> 'arsip';
  `);
  await fixture.db.exec(read("../db/migrations/0040_secretariat_document_generator.sql"));
  await fixture.db.query(`INSERT INTO v9.secretariat_letters
    (id, organization_id, reference_no, direction, number, subject, counterpart, letter_date, status, assignee_label, created_by, updated_by)
    VALUES ($1,$2,'REG-OUT-000001','keluar','010/OU/XII/2026','Undangan koordinasi','Dinas Kesehatan','2026-12-10','diproses','Sekretariat',$4,$4),
           ($3,$2,'REG-IN-000001','masuk','011/DK/XII/2026','Surat masuk','Organisasi Uji','2026-12-10','baru','Sekretariat',$4,$4)`, [letterId, org, incomingId, actor]);
  await fixture.db.query(`INSERT INTO v9.secretariat_letters
    (id, organization_id, reference_no, direction, number, subject, counterpart, letter_date, status, assignee_label, created_by, updated_by)
    VALUES ($1,$2,'REG-OUT-OTHER-000001','keluar','012/OL/XII/2026','Surat tenant lain','Dinas Luar','2026-12-10','baru','Sekretariat',$3,$3)`, [foreignId, otherOrg, actor]);

  let response = await call("GET", undefined, { auth: "" });
  assert.equal(response.status, 401, "missing bearer rejected");
  fixture.identity = { organizationId: org, userId: actor, roleKey: "member", permissions: [] };
  response = await call("GET");
  assert.equal(response.status, 403, "document-write permission required");
  fixture.identity.permissions = ["secretariat:documents:write"];
  response = await call("GET", undefined, { id: incomingId });
  assert.equal(response.status, 404, "incoming letters cannot be used as outgoing drafts");
  response = await call("GET", undefined, { id: foreignId });
  assert.equal(response.status, 404, "foreign tenant source is hidden");
  response = await call("GET");
  assert.equal(response.status, 200, "authorized outgoing source loads");
  let data = await response.json();
  assert.equal(data.source.referenceNo, "REG-OUT-000001");
  assert.equal(data.initialValues.tujuan, "Dinas Kesehatan");
  assert.equal(data.initialValues.perihal, "Undangan koordinasi");
  assert.equal(data.organization.legalName, "Organisasi Uji");
  const sourceVersion = data.source.version;
  const body = {
    sourceVersion, documentId: null, expectedRevision: null,
    title: "Surat Undangan Koordinasi", number: "", documentDate: "2026-12-10",
    ownerLabel: "Sekretariat", visibility: "internal",
    distribution: { recipients: "Dinas Kesehatan", channel: "internal_review", note: "Periksa sebelum ditandatangani" },
    fields: {
      tujuan: "Dinas Kesehatan", alamat_tujuan: "", perihal: "Undangan koordinasi",
      salam_pembuka: "Dengan hormat,", isi_surat: "Kami mengundang koordinasi.",
      lampiran: "", penandatangan: "Nama Ketua", jabatan_penandatangan: "Ketua",
    },
  };
  response = await call("POST", { ...body, fields: { ...body.fields, unknownField: "x" } });
  assert.equal(response.status, 400, "unknown template fields rejected");
  response = await call("POST", { ...body, fields: { ...body.fields, isi_surat: "" } });
  assert.equal(response.status, 400, "required template content enforced");
  response = await call("POST", body);
  assert.equal(response.status, 200, "outgoing letter draft generated");
  let saved = await response.json();
  assert.equal(saved.document.operation, "created");
  assert.equal(saved.document.status, "draft");
  assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.secretariat_document_generations")).rows[0].n), 1);
  assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='secretariat_document.generated'")).rows[0].n), 1);
  const documentId = saved.document.id;
  let generated = (await fixture.db.query("SELECT content_json, content_sha256 FROM v9.secretariat_document_generations WHERE document_id=$1", [documentId])).rows[0];
  assert.equal(generated.content_json.source.reference, "REG-OUT-000001");
  assert.equal(generated.content_json.distribution.recipients, "Dinas Kesehatan");
  assert.match(generated.content_sha256, /^[a-f0-9]{64}$/);
  response = await call("POST", body);
  assert.equal(response.status, 409, "a linked draft cannot be duplicated");
  response = await call("GET");
  data = await response.json();
  assert.equal(data.document.id, documentId);
  assert.equal(data.document.revisionNo, 1);
  assert.equal(data.initialValues.isi_surat, "Kami mengundang koordinasi.");
  const revision = { ...body, documentId, expectedRevision: 1, title: "Surat Undangan Koordinasi Revisi", fields: { ...body.fields, isi_surat: "Kami mengundang koordinasi dan tindak lanjut." } };
  response = await call("POST", revision);
  assert.equal(response.status, 200, "versioned draft revision accepted");
  saved = await response.json();
  assert.equal(saved.document.operation, "revised");
  assert.equal(Number(saved.document.revision_no), 2);
  assert.equal(saved.document.status, "draft");
  assert.equal(Number((await fixture.db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='secretariat_document.content_revision_created'")).rows[0].n), 1);
  response = await call("POST", revision);
  assert.equal(response.status, 409, "stale generated revision is blocked");
  response = await call("POST", { ...revision, expectedRevision: 2, sourceVersion: "2026-12-10T00:00:00.000Z" });
  assert.equal(response.status, 409, "stale source version is blocked");
  await fixture.db.query("UPDATE v9.secretariat_documents SET visibility='terbatas' WHERE id=$1", [documentId]);
  response = await call("GET");
  assert.equal(response.status, 404, "restricted generated content is hidden from unauthorized role");
  response = await call("POST", { ...revision, expectedRevision: 2, visibility: "internal" });
  assert.equal(response.status, 409, "unauthorized user cannot downgrade restricted content via stale form");
  response = await call("GET", undefined, { auth: "" });
  assert.equal(response.status, 401);

  console.log("Mobile outgoing letter drafting: permission/tenant/source checks, TPL-KEL validation, draft generation, audit, duplicate guard, immutable revision and stale-write protection PASS");
} finally {
  await fixture.db.close();
}
