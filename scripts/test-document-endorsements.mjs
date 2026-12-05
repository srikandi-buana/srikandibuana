import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString('base64');

const policyUrl = moduleUrl(read('../src/lib/document-endorsement-policy.ts'));
const { canSignDocument, isDocumentSignStage, SIGN_STAGE_ROLE } = await import(policyUrl);
for (const role of ['organization_admin', 'platform_admin', 'member', 'treasurer']) {
  assert.equal(canSignDocument('penyusun', [role]), false, role + ' cannot compile');
  assert.equal(canSignDocument('penanggung_jawab', [role]), false, role + ' cannot approve');
}
assert.equal(canSignDocument('penyusun', ['secretary']), true);
assert.equal(canSignDocument('penanggung_jawab', ['chair']), true);
assert.equal(canSignDocument('penyusun', ['chair']), false);
assert.equal(canSignDocument('penanggung_jawab', ['secretary']), false);
assert.equal(SIGN_STAGE_ROLE.penyusun, 'secretary');
assert.equal(SIGN_STAGE_ROLE.penanggung_jawab, 'chair');
assert.equal(isDocumentSignStage('penyusun'), true);
assert.equal(isDocumentSignStage('penanggung_jawab'), true);
assert.equal(isDocumentSignStage('routine'), false);

const db = new PGlite();
const org = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const secretaryUser = '20000000-0000-4000-8000-000000000001';
const chairUser = '20000000-0000-4000-8000-000000000002';
const adminUser = '20000000-0000-4000-8000-000000000003';
globalThis.__documentEndorsementFixture = { db };

const dbMockUrl = moduleUrl("export const rowsFromResult = result => result?.rows ?? []; export const getV9Sql = () => async (strings, ...values) => { const text = strings.reduce((sql, part, index) => sql + (index ? '$' + index : '') + part, ''); return globalThis.__documentEndorsementFixture.db.query(text, values); };");
const qrMockUrl = moduleUrl("export default { async toDataURL() { return 'data:image/png;base64,'; } };");
const endorsementLibUrl = moduleUrl(read('../src/lib/document-endorsements.ts')
  .replace("import 'server-only';", '')
  .replace("'qrcode'", JSON.stringify(qrMockUrl))
  .replace("'@/lib/db'", JSON.stringify(dbMockUrl))
  .replace("'@/lib/document-endorsement-policy'", JSON.stringify(policyUrl)));
const endorsementLib = await import(endorsementLibUrl);

const base = { 'identity.organizationId': org };
function runTemplate(template, context) {
  const params = [];
  const sql = template.replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert.ok(Object.hasOwn(context, key), 'Missing SQL parameter ' + key);
    params.push(context[key]);
    return '$' + params.length;
  });
  return db.query(sql, params);
}
const actionSource = read('../src/app/actions/document-endorsements.ts');
const actionStart = actionSource.indexOf('export async function endorseSecretariatDocument(');
assert.notEqual(actionStart, -1);
const actionBody = actionSource.slice(actionStart);
const endorsementTemplates = [...actionBody.matchAll(/await sql`([\s§S]*?)`/g)].map(match => match[1]);
assert.equal(endorsementTemplates.length, 2, 'Compiler and approver SQL statements must both exist');

function sign(document, stage, overrides = {}) {
  const isCompiler = stage === 'penyusun';
  const context = {
    ...base,
    ...document,
    'identity.userId': isCompiler ? secretaryUser : chairUser,
    'identity.name': isCompiler ? 'Sekretaris Akun Uji' : 'Ketua Akun Uji',
    token: randomBytes(32).toString('hex'),
    kind: 'routine',
    ...overrides,
  };
  return runTemplate(endorsementTemplates[isCompiler ? 0 : 1], context);
}

let index = 0;
async function draft(code = 'TPL-UND', visibility = 'internal') {
  const content = { templateCode: code, groups: [], title: 'Contoh uji pengesahan' };
  const raw = JSON.stringify(content);
  const document = (await db.query(
    "INSERT INTO v9.secretariat_documents(organization_id,number,title,category,document_date,owner_label,visibility) VALUES($1,$2,'Contoh uji pengesahan','Surat','2026-11-29','Sekretariat',$3) RETURNING id::text",
    [org, 'TEST-' + (++index), visibility],
  )).rows[0];
  const generation = (await db.query(
    'INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256) VALUES($1,1,$2,$3,$4) RETURNING id::text',
    [document.id, code, raw, createHash('sha256').update(raw).digest('hex')],
  )).rows[0];
  const version = (await db.query('SELECT updated_at::text AS version FROM v9.secretariat_documents WHERE id=$1', [document.id])).rows[0].version;
  return { id: document.id, generationId: generation.id, version };
}

try {
  await db.exec("CREATE SCHEMA v9;\nCREATE TABLE v9.organizations(id uuid PRIMARY KEY,status text,legal_name text,address text);\nCREATE TABLE v9.user_accounts(id uuid PRIMARY KEY,email text);\nCREATE TABLE v9.schema_migrations(name text PRIMARY KEY,checksum text);\nCREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY,organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,before_state jsonb,after_state jsonb);");
  await db.query("INSERT INTO v9.organizations VALUES($1,'active','Organisasi Uji','Alamat Uji'),($2,'active','Organisasi Lain','Alamat Lain')", [org, other]);
  await db.query('INSERT INTO v9.user_accounts(id,email) VALUES($1,$2),($3,$4),($5,$6)', [
    secretaryUser, 'secretary@example.test', chairUser, 'chair@example.test', adminUser, 'admin@example.test',
  ]);
  for (const migration of [
    '0008_secretariat_document_register_and_files.sql',
    '0040_secretariat_document_generator.sql',
    '0045_secretariat_document_endorsements.sql',
    '0050_secretariat_document_dual_signatures.sql',
  ]) await db.exec(read('../db/migrations/' + migration));
  await db.exec("CREATE TABLE v9.role_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,user_id uuid NOT NULL,role_key text NOT NULL,is_active boolean NOT NULL DEFAULT true,assigned_at timestamptz NOT NULL DEFAULT now());");
  await db.query('INSERT INTO v9.role_assignments(organization_id,user_id,role_key) VALUES($1,$2,$3),($1,$4,$5)', [
    org, secretaryUser, 'secretary', chairUser, 'chair',
  ]);
  assert.deepEqual(await endorsementLib.getActiveSigningRoles(org, secretaryUser), ['secretary']);
  assert.deepEqual(await endorsementLib.getActiveSigningRoles(org, chairUser), ['chair']);
  assert.deepEqual(await endorsementLib.getActiveSigningRoles(org, adminUser), []);

  const unauthorized = await draft();
  assert.equal((await sign(unauthorized, 'penyusun', { 'identity.userId': adminUser })).rows.length, 0, 'Admin cannot compile');
  assert.equal((await sign(unauthorized, 'penanggung_jawab', { 'identity.userId': secretaryUser })).rows.length, 0, 'Secretary cannot approve');
  assert.equal((await sign(unauthorized, 'penyusun', { 'identity.userId': chairUser })).rows.length, 0, 'Chair cannot compile');
  assert.equal((await sign(unauthorized, 'penyusun', { 'identity.organizationId': other })).rows.length, 0, 'Cross tenant blocked');
  assert.equal((await sign(unauthorized, 'penyusun', { version: '2000-01-01T00:00:00Z' })).rows.length, 0, 'Stale version blocked');
  assert.equal((await sign(unauthorized, 'penyusun', {
    generationId: randomBytes(16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5'),
  })).rows.length, 0, 'Wrong revision blocked');
  assert.equal((await sign(unauthorized, 'penanggung_jawab')).rows.length, 0, 'Chair cannot approve before secretary compiles');

  const document = await draft();
  const secretaryToken = randomBytes(32).toString('hex');
  assert.equal((await sign(document, 'penyusun', { token: secretaryToken })).rows.length, 1, 'Secretary compiles');
  assert.equal((await sign(document, 'penyusun')).rows.length, 0, 'Secretary cannot compile same revision twice');
  const pending = await endorsementLib.getDocumentEndorsement(secretaryToken);
  assert.ok(pending);
  assert.equal(pending.is_current, false, 'Secretary receipt is not final before chair approval');
  assert.equal(pending.chain_complete, false);

  const chairToken = randomBytes(32).toString('hex');
  assert.equal((await sign(document, 'penanggung_jawab', { token: chairToken })).rows.length, 1, 'Chair approves and finalizes');
  assert.equal((await sign(document, 'penanggung_jawab')).rows.length, 0, 'Chair cannot approve twice');
  const verifiedChair = await endorsementLib.getDocumentEndorsement(chairToken);
  const verifiedSecretary = await endorsementLib.getDocumentEndorsement(secretaryToken);
  assert.ok(verifiedChair && verifiedSecretary);
  assert.equal(verifiedChair.is_current, true);
  assert.equal(verifiedSecretary.is_current, true);
  assert.equal(verifiedChair.chain_complete, true);
  assert.equal(verifiedChair.signer_name, 'Ketua Akun Uji');
  assert.equal(verifiedSecretary.signer_name, 'Sekretaris Akun Uji');
  for (const sensitive of ['title', 'number', 'content_json', 'recipients', 'document_snapshot']) {
    assert.equal(Object.hasOwn(verifiedChair, sensitive), false, 'No sensitive ' + sensitive + ' returned publicly');
  }

  await db.query("UPDATE v9.organizations SET status='inactive' WHERE id=$1", [org]);
  assert.equal((await endorsementLib.getDocumentEndorsement(chairToken)).is_current, false, 'Inactive organization invalidates approval');
  await db.query("UPDATE v9.organizations SET status='active' WHERE id=$1", [org]);

  const qr = await QRCode.toDataURL('https://srikandibuana.vercel.app/verifikasi-surat/' + chairToken, { width: 240, margin: 4 });
  assert.ok(qr.startsWith('data:image/png;base64,'));
  const pixels = PNG.sync.read(Buffer.from(qr.split(',')[1], 'base64'));
  assert.equal(jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)?.data,
    'https://srikandibuana.vercel.app/verifikasi-surat/' + chairToken);

  await assert.rejects(db.query("UPDATE v9.secretariat_document_endorsements SET signer_name='Fake' WHERE verification_token=$1", [chairToken]), /immutable/);
  await assert.rejects(db.query('DELETE FROM v9.secretariat_document_endorsements WHERE verification_token=$1', [chairToken]), /immutable/);

  await db.query("UPDATE v9.secretariat_documents SET title='Metadata changed' WHERE id=$1", [document.id]);
  assert.equal((await endorsementLib.getDocumentEndorsement(chairToken)).is_current, false, 'Metadata mismatch invalidates receipt');
  await db.query("UPDATE v9.secretariat_documents SET title='Contoh uji pengesahan' WHERE id=$1", [document.id]);
  const nextContent = JSON.stringify({ templateCode: 'TPL-UND', groups: [], title: 'Revisi berikutnya' });
  await db.query('INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256) VALUES($1,2,$2,$3,$4)',
    [document.id, 'TPL-UND', nextContent, createHash('sha256').update(nextContent).digest('hex')]);
  assert.equal((await endorsementLib.getDocumentEndorsement(chairToken)).is_current, false, 'New revision invalidates old QR');
  assert.equal((await db.query('SELECT status FROM v9.secretariat_documents WHERE id=$1', [document.id])).rows[0].status, 'draft');

  for (const code of ['TPL-SK', 'TPL-SPR', 'TPL-LAP', 'TPL-NOT', 'TPL-KEL']) {
    const item = await draft(code);
    const compilerToken = randomBytes(32).toString('hex');
    const approverToken = randomBytes(32).toString('hex');
    assert.equal((await sign(item, 'penyusun', { token: compilerToken, kind: 'strategic' })).rows.length, 1, code + ' secretary stage');
    assert.equal((await sign(item, 'penanggung_jawab', { token: approverToken, kind: 'strategic' })).rows.length, 1, code + ' chair stage');
    assert.equal((await endorsementLib.getDocumentEndorsement(approverToken)).chain_complete, true, code + ' complete chain');
  }
  const publicDoc = await draft('TPL-UND', 'publik');
  assert.equal((await sign(publicDoc, 'penyusun')).rows.length, 0, 'Public document cannot be endorsed');
  assert.equal((await sign(publicDoc, 'penanggung_jawab')).rows.length, 0, 'Public document cannot be finalized');
  const noNumber = await draft();
  await db.query('UPDATE v9.secretariat_documents SET number=NULL WHERE id=$1', [noNumber.id]);
  assert.equal((await sign(noNumber, 'penyusun')).rows.length, 0, 'Official number required');

  const rollback = await draft();
  assert.equal((await sign(rollback, 'penyusun')).rows.length, 1);
  await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_approval CHECK(action <> 'secretariat_document.endorsed') NOT VALID");
  await assert.rejects(sign(rollback, 'penanggung_jawab'), /reject_approval/);
  assert.equal((await db.query('SELECT status FROM v9.secretariat_documents WHERE id=$1', [rollback.id])).rows[0].status, 'draft');
  assert.equal((await db.query('SELECT count(*)::int AS count FROM v9.secretariat_document_endorsements WHERE document_id=$1', [rollback.id])).rows[0].count, 1);
  await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_approval');
  const archiveToken = randomBytes(32).toString('hex');
  assert.equal((await sign(rollback, 'penanggung_jawab', { token: archiveToken })).rows.length, 1);
  await db.query("UPDATE v9.secretariat_documents SET status='arsip',archived_by=$2,archived_at=now() WHERE id=$1", [rollback.id, chairUser]);
  assert.equal((await endorsementLib.getDocumentEndorsement(archiveToken)).is_current, false, 'Archive invalidates QR');
  assert.equal(await endorsementLib.getDocumentEndorsement('f'.repeat(64)), null);

  const legacy = read('../src/app/actions/secretariat-documents.ts')
    .split('export async function finalizeSecretariatDocument')[1]
    .split('export async function archiveSecretariatDocument')[0];
  assert.ok(legacy.includes('AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_generations'));
  console.log('Document endorsements PASS: dual-stage SQL, active secretary/chair roles, admin/tenant/stale-version denial, immutable receipts, privacy-safe QR, complete same-generation chain, audit rollback and revision/archive invalidation.');
} finally {
  delete globalThis.__documentEndorsementFixture;
  await db.close();
}
