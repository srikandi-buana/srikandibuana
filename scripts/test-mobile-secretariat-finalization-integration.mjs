import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const fixture = { db: new PGlite(), identity: null };
globalThis.__mobileSecretariatFinalizationFixture = fixture;
const nextModule = moduleUrl(`export class NextResponse extends Response { static json(body, init = {}) { return new NextResponse(JSON.stringify(body), init); } }`);
const sessionModule = moduleUrl(`
  export const getIdentityFromBearer = async (token) => token === globalThis.__mobileSecretariatFinalizationFixture.token ? globalThis.__mobileSecretariatFinalizationFixture.identity : null;
  export const can = (identity, permission) => !!identity && (identity.permissions.includes("*") || identity.permissions.includes(permission));
`);
const dbModule = moduleUrl(`
  export const rowsFromResult = (result) => Array.isArray(result) ? result : result.rows;
  export const getV9Sql = () => async (strings, ...params) => {
    const text = strings.reduce((query, part, index) => query + (index ? "$" + index : "") + part, "");
    return await globalThis.__mobileSecretariatFinalizationFixture.db.query(text, params);
  };
`);
const policyModule = moduleUrl(`
  export const SIGN_STAGE_ROLE = { penyusun: "secretary", penanggung_jawab: "chair" };
  export const canSignDocument = (stage, roles) => roles.includes(SIGN_STAGE_ROLE[stage]);
`);
const sanitizeModule = moduleUrl(`export default (html) => html;`);
const qrModule = moduleUrl(`export default { toDataURL: async () => "data:image/png;base64,dGVzdA==" };`);
const authPrefix = 'import { can, getIdentityFromBearer } from "@/lib/session";';
const dbImport = 'import { getV9Sql, rowsFromResult } from "@/lib/db";';
const policyImport = 'import { canSignDocument, SIGN_STAGE_ROLE, type DocumentSignStage } from "@/lib/document-endorsement-policy";';
const inject = (source) => source
  .replace('import { NextResponse } from "next/server";', `import { NextResponse } from ${JSON.stringify(nextModule)};`)
  .replace(authPrefix, `import { can, getIdentityFromBearer } from ${JSON.stringify(sessionModule)};`)
  .replace(dbImport, `import { getV9Sql, rowsFromResult } from ${JSON.stringify(dbModule)};`)
  .replace(policyImport, `import { canSignDocument, SIGN_STAGE_ROLE } from ${JSON.stringify(policyModule)};`);
const finalization = await import(moduleUrl(inject(read("../src/app/api/mobile/secretariat/documents/[id]/finalization/route.ts"))));
const handover = await import(moduleUrl(inject(read("../src/app/api/mobile/secretariat/documents/[id]/handover/route.ts"))));
const printSource = read("../src/app/api/mobile/secretariat/documents/[id]/print/route.ts")
  .replace('import sanitizeHtml from "sanitize-html";', `import sanitizeHtml from ${JSON.stringify(sanitizeModule)};`)
  .replace('import QRCode from "qrcode";', `import QRCode from ${JSON.stringify(qrModule)};`);
const printRoute = await import(moduleUrl(inject(printSource)));

const org = "10000000-0000-4000-8000-000000000001";
const secretary = "20000000-0000-4000-8000-000000000001";
const chair = "20000000-0000-4000-8000-000000000002";
const letter = "30000000-0000-4000-8000-000000000001";
const document = "40000000-0000-4000-8000-000000000001";
const generation = "50000000-0000-4000-8000-000000000001";
const sessionToken = "mobile-secretariat-finalization-token-00000000000000000000000000000000";
fixture.token = sessionToken;
const fileSha = "a".repeat(64);
const date = "2026-12-10";
const content = {
  templateCode: "TPL-KEL",
  organization: { legalName: "Organisasi Uji", shortName: "OU", address: "Jalan Uji" },
  source: { kind: "letter", id: letter, reference: "REG-OUT-000001" },
  groups: [],
};
const contentSha = "b".repeat(64);
const request = (path, { method = "GET", body, token = sessionToken, context } = {}) => new Request(`https://mobile.test${path}`, {
  method,
  headers: {
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(context ? { "x-sb-context": context } : {}),
    ...(body === undefined ? {} : { "content-type": "application/json" }),
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const invoke = (route, method, body, { id = document, token = sessionToken, context } = {}) =>
  route[method](request(`/api/mobile/secretariat/documents/${id}/${route === finalization ? "finalization" : "handover"}`, { method, body, token, context }), { params: Promise.resolve({ id }) });
const identityFor = (userId, roleKey) => ({
  userId, organizationId: org, name: roleKey === "secretary" ? "Sekretaris Uji" : "Ketua Uji",
  roleKey, permissions: ["secretariat:documents:write"],
});
const issueAndOpenPrint = async () => {
  const grantResponse = await invoke(finalization, "POST", { action: "print" });
  assert.equal(grantResponse.status, 200, "authorized user can issue a one-use print grant");
  const grant = await grantResponse.json();
  assert.equal(grant.expiresInSeconds, 300);
  const url = new URL(grant.url);
  return { url, response: await printRoute.GET(new Request(url.toString()), { params: Promise.resolve({ id: document }) }) };
};

try {
  await fixture.db.exec(`
    CREATE SCHEMA v9;
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.organizations(
      id uuid PRIMARY KEY, legal_name text NOT NULL, short_name text NOT NULL,
      address text, timezone text NOT NULL DEFAULT 'Asia/Jakarta', status text NOT NULL
    );
    CREATE TABLE v9.people(id uuid PRIMARY KEY, full_name text NOT NULL);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY, person_id uuid, email text NOT NULL);
    CREATE TABLE v9.audit_events(
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, organization_id uuid, actor_user_id uuid,
      action text, entity_type text, entity_id text, before_state jsonb, after_state jsonb
    );
    CREATE TABLE v9.role_assignments(
      organization_id uuid NOT NULL, user_id uuid NOT NULL, role_key text NOT NULL, is_active boolean NOT NULL
    );
  `);
  await fixture.db.query("INSERT INTO v9.organizations VALUES ($1,'Organisasi Uji','OU','Jalan Uji','Asia/Jakarta','active')", [org]);
  await fixture.db.query("INSERT INTO v9.people VALUES ($1,'Sekretaris Uji'),($2,'Ketua Uji')", [secretary, chair]);
  await fixture.db.query("INSERT INTO v9.user_accounts VALUES ($1,$1,'sekretaris@example.test'),($2,$2,'ketua@example.test')", [secretary, chair]);
  await fixture.db.query("INSERT INTO v9.role_assignments VALUES ($1,$2,'secretary',true),($1,$3,'chair',true)", [org, secretary, chair]);
  await fixture.db.exec(read("../db/migrations/0005_secretariat_letters.sql"));
  await fixture.db.exec(read("../db/migrations/0008_secretariat_document_register_and_files.sql"));
  await fixture.db.exec("ALTER TABLE v9.secretariat_documents ADD COLUMN source_letter_id uuid REFERENCES v9.secretariat_letters(id)");
  await fixture.db.exec(read("../db/migrations/0040_secretariat_document_generator.sql"));
  await fixture.db.exec(read("../db/migrations/0043_shared_cloudinary_file_service.sql"));
  await fixture.db.exec(read("../db/migrations/0045_secretariat_document_endorsements.sql"));
  await fixture.db.exec(read("../db/migrations/0093_secretariat_document_mobile_print_grants.sql"));
  await fixture.db.exec(read("../db/migrations/0094_secretariat_document_handover_logs.sql"));
  await fixture.db.query(`INSERT INTO v9.secretariat_letters
    (id, organization_id, reference_no, direction, subject, counterpart, letter_date, status, assignee_label, created_by, updated_by)
    VALUES ($1,$2,'REG-OUT-000001','keluar','Surat uji','Tujuan uji',$3,'diproses','Sekretariat',$4,$4)`, [letter, org, date, secretary]);
  await fixture.db.query(`INSERT INTO v9.secretariat_documents
    (id, organization_id, reference_no, number, title, category, document_date, owner_label,
      visibility, status, source_letter_id, created_by, updated_by)
    VALUES ($1,$2,'DOC-OUT-000001','010/OU/XII/2026','Surat uji','Surat',$3,'Sekretariat',
      'internal','draft',$4,$5,$5)`, [document, org, date, letter, secretary]);
  await fixture.db.query(`INSERT INTO v9.secretariat_document_generations
    (id, document_id, revision_no, template_code, content_json, content_sha256, created_by)
    VALUES ($1,$2,1,'TPL-KEL',$3,$4,$5)`, [generation, document, JSON.stringify(content), contentSha, secretary]);
  await fixture.db.query(`INSERT INTO v9.secretariat_document_files
    (document_id, revision_no, file_name, mime_type, size_bytes, sha256, file_data, uploaded_by)
    VALUES ($1,1,'surat-uji.pdf','application/pdf',120,$2,decode('255044462d31','hex'),$3)`, [document, fileSha, secretary]);

  const unauthorized = await invoke(finalization, "GET", undefined, { token: null });
  assert.equal(unauthorized.status, 401, "missing mobile bearer must be rejected");
  fixture.identity = identityFor(secretary, "secretary");
  let response = await invoke(finalization, "GET");
  assert.equal(response.status, 200, "active Secretary can inspect the draft");
  let payload = await response.json();
  assert.equal(payload.capabilities.signCompiler, true);
  assert.equal(payload.capabilities.signApprover, false);
  let printed = await issueAndOpenPrint();
  response = printed.response;
  assert.equal(response.status, 200, "draft print grant opens a preview");
  const draftHtml = await response.text();
  assert.equal((await printRoute.GET(new Request(printed.url.toString()), { params: Promise.resolve({ id: document }) })).status, 404, "print grant is consumed exactly once");
  assert.match(draftHtml, /DRAF — BELUM DISAHKAN/);
  const version = payload.document.version;
  response = await invoke(finalization, "POST", {
    action: "sign", stage: "penanggung_jawab", confirm: true, version,
    generationId: generation,
  });
  assert.equal(response.status, 403, "Secretary cannot sign as Chair despite write permission");
  response = await invoke(finalization, "POST", {
    action: "sign", stage: "penyusun", confirm: true, version,
    generationId: generation,
  });
  assert.equal(response.status, 200, "Secretary can sign as compiler");
  payload = await response.json();
  assert.equal(payload.stage, "penyusun");
  assert.equal(payload.verificationUrl, null);
  assert.equal((await fixture.db.query("SELECT status FROM v9.secretariat_documents WHERE id=$1", [document])).rows[0].status, "draft");
  const changedFileSha = "c".repeat(64);
  await fixture.db.query(`INSERT INTO v9.secretariat_document_files
    (document_id, revision_no, file_name, mime_type, size_bytes, sha256, file_data, uploaded_by)
    VALUES ($1,2,'surat-uji-revisi.pdf','application/pdf',128,$2,decode('255044462d32','hex'),$3)`, [document, changedFileSha, secretary]);
  await fixture.db.query("UPDATE v9.secretariat_documents SET updated_at=clock_timestamp() WHERE id=$1", [document]);

  fixture.identity = identityFor(chair, "chair");
  response = await invoke(finalization, "GET");
  assert.equal(response.status, 200);
  payload = await response.json();
  assert.equal(payload.capabilities.signCompiler, false);
  assert.equal(payload.capabilities.signApprover, false, "changed PDF invalidates prior compiler receipt");
  response = await invoke(finalization, "POST", {
    action: "sign", stage: "penanggung_jawab", confirm: true,
    version: payload.document.version, generationId: generation,
  });
  assert.equal(response.status, 409, "Chair cannot finalize a different or stale PDF");

  fixture.identity = identityFor(secretary, "secretary");
  response = await invoke(finalization, "GET");
  payload = await response.json();
  assert.equal(payload.capabilities.signCompiler, true, "Secretary must re-sign the changed PDF");
  response = await invoke(finalization, "POST", {
    action: "sign", stage: "penyusun", confirm: true,
    version: payload.document.version, generationId: generation,
  });
  assert.equal(response.status, 200);
  fixture.identity = identityFor(chair, "chair");
  response = await invoke(finalization, "GET");
  assert.equal(response.status, 200);
  payload = await response.json();
  assert.equal(payload.capabilities.signCompiler, false);
  assert.equal(payload.capabilities.signApprover, true, "Chair signing is enabled only after Secretary signs the same current PDF");
  response = await invoke(finalization, "POST", {
    action: "sign", stage: "penanggung_jawab", confirm: true,
    version: payload.document.version, generationId: generation,
  });
  assert.equal(response.status, 200, "active Chair can approve and finalize");
  payload = await response.json();
  assert.match(payload.verificationUrl, /^https:\/\/srikandibuana\.vercel\.app\/verifikasi-surat\/[a-f0-9]{64}$/);
  const finalRow = (await fixture.db.query("SELECT status, finalized_by::text, finalized_at::text FROM v9.secretariat_documents WHERE id=$1", [document])).rows[0];
  assert.equal(finalRow.status, "final");
  assert.equal(finalRow.finalized_by, chair);
  const receipts = (await fixture.db.query(`SELECT signer_role, document_snapshot->>'file_sha256' AS file_sha256
    FROM v9.secretariat_document_endorsements WHERE document_id=$1 ORDER BY signed_at`, [document])).rows;
  assert.deepEqual(receipts.map((row) => row.signer_role), ["secretary", "secretary", "chair"]);
  assert.deepEqual(receipts.map((row) => row.file_sha256), [fileSha, changedFileSha, changedFileSha]);
  response = await invoke(finalization, "GET");
  payload = await response.json();
  assert.equal(payload.capabilities.final, true);
  assert.ok(payload.capabilities.verificationUrl);
  printed = await issueAndOpenPrint();
  assert.equal(printed.response.status, 200, "final document print grant opens after signatures");
  const finalHtml = await printed.response.text();
  assert.match(finalHtml, /Dokumen disahkan melalui alur organisasi/);
  assert.match(finalHtml, /data:image\/png;base64,dGVzdA==/);
  assert.match(finalHtml, /Bukan tanda tangan elektronik tersertifikasi atau bukti surat telah diterima tujuan/);

  response = await invoke(handover, "POST", {
    action: "planned", recipient: "Unit penerima", method: "manual", date, note: "Koordinasi internal",
  });
  assert.equal(response.status, 201, "final signed outgoing letters may receive an internal plan");
  assert.match((await response.json()).pesan, /bukan bukti/i);
  response = await invoke(handover, "GET");
  assert.equal(response.status, 200);
  payload = await response.json();
  assert.equal(payload.logs.length, 1);
  assert.equal(payload.logs[0].actorName, "Ketua Uji");
  assert.equal(payload.logs[0].action, "planned");

  console.log("Mobile Secretariat finalization integration: bearer access, active-role separation, serial sign-offs, final QR binding, and non-delivery handover record PASS");
} finally {
  await fixture.db.close();
}
