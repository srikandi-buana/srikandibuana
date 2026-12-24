import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const compiled = ts.transpileModule(read('../src/lib/document-endorsement-policy.ts'), {
  compilerOptions: { module: ts.ModuleKind.ESNext },
}).outputText;
const policy = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
for (const roles of [[], ['organization_admin'], ['platform_admin'], ['member'], ['treasurer']]) {
  assert.equal(policy.canSignDocument('penyusun', roles), false);
  assert.equal(policy.canSignDocument('penanggung_jawab', roles), false);
}
assert.equal(policy.canSignDocument('penyusun', ['secretary']), true);
assert.equal(policy.canSignDocument('penanggung_jawab', ['chair']), true);
assert.equal(policy.canSignDocument('penyusun', ['chair']), false);
assert.equal(policy.canSignDocument('penanggung_jawab', ['secretary']), false);

const db = new PGlite();
const org = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const secretary = '20000000-0000-4000-8000-000000000001';
const chair = '20000000-0000-4000-8000-000000000002';
const admin = '20000000-0000-4000-8000-000000000003';
const actionSource = read('../src/app/actions/document-endorsements.ts');
const actionBody = actionSource.slice(actionSource.indexOf('export async function endorseSecretariatDocument('));
const sqlStages = [...actionBody.matchAll(/await sql`([\s\S]*?)`/g)].map(match => match[1]);
assert.equal(sqlStages.length, 2, 'both signing stages must have guarded database writes');

function executeStage(stage, context) {
  const sqlText = sqlStages[stage === 'penyusun' ? 0 : 1];
  const params = [];
  const query = sqlText.replace(/\$\{([^}]+)\}/g, (_, expression) => {
    assert.ok(Object.hasOwn(context, expression), `Missing SQL fixture value for ${expression}`);
    params.push(context[expression]);
    return `$${params.length}`;
  });
  return db.query(query, params);
}
let index = 0;
async function draft(code = 'TPL-UND', visibility = 'internal') {
  const content = { templateCode: code, groups: [], title: 'Contoh uji pengesahan' };
  const raw = JSON.stringify(content);
  const document = (await db.query(
    "INSERT INTO v9.secretariat_documents(organization_id,number,title,category,document_date,owner_label,visibility) VALUES($1,$2,'Contoh uji pengesahan','Surat','2026-11-29','Sekretariat',$3) RETURNING id::text",
    [org, `TEST-${++index}`, visibility],
  )).rows[0];
  const generation = (await db.query(
    'INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256) VALUES($1,1,$2,$3,$4) RETURNING id::text',
    [document.id, code, raw, createHash('sha256').update(raw).digest('hex')],
  )).rows[0];
  const version = (await db.query('SELECT updated_at::text AS version FROM v9.secretariat_documents WHERE id=$1', [document.id])).rows[0].version;
  return { id: document.id, generationId: generation.id, version };
}
function sign(doc, {
  stage = 'penyusun', userId = secretary, organizationId = org,
  generationId = doc.generationId, version = doc.version, kind = 'routine',
} = {}) {
  return executeStage(stage, {
    id: doc.id,
    generationId,
    version,
    'identity.organizationId': organizationId,
    'identity.userId': userId,
    'identity.name': userId === chair ? 'Ketua Akun Uji' : 'Sekretaris Akun Uji',
    kind,
    token: randomBytes(32).toString('hex'),
  });
}
try {
  await db.exec(`CREATE SCHEMA v9;
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY,status text,legal_name text,address text);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY,checksum text);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY,organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,before_state jsonb,after_state jsonb);
  `);
  await db.query("INSERT INTO v9.organizations VALUES($1,'active','Organisasi Uji',NULL),($2,'active','Organisasi Lain',NULL)", [org, other]);
  await db.query('INSERT INTO v9.user_accounts VALUES($1),($2),($3)', [secretary, chair, admin]);
  for (const migration of ['0008_secretariat_document_register_and_files.sql', '0040_secretariat_document_generator.sql', '0045_secretariat_document_endorsements.sql']) {
    await db.exec(read('../db/migrations/' + migration));
  }
  await db.exec(`CREATE TABLE v9.role_assignments (
    organization_id uuid NOT NULL, user_id uuid NOT NULL, role_key text NOT NULL, is_active boolean NOT NULL DEFAULT true,
    valid_from timestamptz NOT NULL DEFAULT now(), valid_until timestamptz
  );`);
  await db.query('INSERT INTO v9.role_assignments VALUES($1,$2,\'secretary\',true),($1,$3,\'chair\',true),($1,$4,\'organization_admin\',true)', [org, secretary, chair, admin]);

  const doc = await draft();
  assert.equal((await sign(doc, { userId: admin })).rows.length, 0, 'admin role cannot compile a document');
  assert.equal((await sign(doc, { organizationId: other })).rows.length, 0, 'cross-tenant signing blocked');
  assert.equal((await sign(doc, { version: '2000-01-01T00:00:00Z' })).rows.length, 0, 'stale document version blocked');
  assert.equal((await sign(doc, { generationId: randomBytes(16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5') })).rows.length, 0, 'wrong revision blocked');
  assert.equal((await sign(doc, { stage: 'penanggung_jawab', userId: chair })).rows.length, 0, 'chair cannot approve before secretary compiles');
  const publicDoc = await draft('TPL-UND', 'publik');
  assert.equal((await sign(publicDoc)).rows.length, 0, 'public visibility cannot be signed');

  assert.equal((await sign(doc)).rows.length, 1, 'secretary compiles');
  assert.equal((await sign(doc)).rows.length, 0, 'duplicate compiler receipt blocked');
  assert.equal((await sign(doc, { stage: 'penanggung_jawab', userId: secretary })).rows.length, 0, 'secretary cannot approve');
  const chairReceipt = (await sign(doc, { stage: 'penanggung_jawab', userId: chair })).rows;
  assert.equal(chairReceipt.length, 1, 'chair approves after secretary');
  assert.equal((await sign(doc, { stage: 'penanggung_jawab', userId: chair })).rows.length, 0, 'duplicate approval blocked');
  assert.equal((await db.query('SELECT status FROM v9.secretariat_documents WHERE id=$1', [doc.id])).rows[0].status, 'final');
  const chain = (await db.query('SELECT signer_role, generation_id::text FROM v9.secretariat_document_endorsements WHERE document_id=$1 ORDER BY signed_at', [doc.id])).rows;
  assert.deepEqual(chain.map(row => row.signer_role), ['secretary', 'chair']);
  assert.equal(chain[0].generation_id, chain[1].generation_id, 'both approvals bind to the same revision');

  const token = (await db.query("SELECT verification_token FROM v9.secretariat_document_endorsements WHERE document_id=$1 AND signer_role='chair'", [doc.id])).rows[0].verification_token;
  const qr = await QRCode.toDataURL('https://srikandibuana.vercel.app/verifikasi-surat/' + token, { width: 240, margin: 4 });
  assert.ok(qr.startsWith('data:image/png;base64,'));
  const pixels = PNG.sync.read(Buffer.from(qr.split(',')[1], 'base64'));
  assert.equal(jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)?.data, 'https://srikandibuana.vercel.app/verifikasi-surat/' + token);
  await assert.rejects(db.query("UPDATE v9.secretariat_document_endorsements SET signer_name='Fake' WHERE verification_token=$1", [token]), /immutable/);
  await assert.rejects(db.query('DELETE FROM v9.secretariat_document_endorsements WHERE verification_token=$1', [token]), /immutable/);

  const rollback = await draft();
  assert.equal((await sign(rollback)).rows.length, 1);
  await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_approval CHECK(action <> 'secretariat_document.endorsed') NOT VALID");
  await assert.rejects(sign(rollback, { stage: 'penanggung_jawab', userId: chair }), /reject_approval/);
  assert.equal((await db.query('SELECT status FROM v9.secretariat_documents WHERE id=$1', [rollback.id])).rows[0].status, 'draft', 'audit failure rolls back final status');
  assert.equal((await db.query("SELECT count(*)::int AS count FROM v9.secretariat_document_endorsements WHERE document_id=$1 AND signer_role='chair'", [rollback.id])).rows[0].count, 0, 'audit failure rolls back chair receipt');
  await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_approval');

  const revised = await draft();
  await sign(revised);
  await sign(revised, { stage: 'penanggung_jawab', userId: chair });
  const nextContent = JSON.stringify({ templateCode: 'TPL-UND', groups: [], title: 'Revisi berikutnya' });
  const nextGeneration = (await db.query(
    'INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256) VALUES($1,2,$2,$3,$4) RETURNING id::text',
    [revised.id, 'TPL-UND', nextContent, createHash('sha256').update(nextContent).digest('hex')],
  )).rows[0];
  assert.notEqual(nextGeneration.id, revised.generationId);
  const currentReceiptCount = (await db.query(
    'SELECT count(*)::int AS count FROM v9.secretariat_document_endorsements WHERE document_id=$1 AND generation_id=$2',
    [revised.id, nextGeneration.id],
  )).rows[0].count;
  assert.equal(currentReceiptCount, 0, 'old approval chain is no longer for the latest revision');

  const policySource = read('../src/lib/document-endorsements.ts');
  const publicVerifier = policySource.split('export async function getDocumentEndorsementChain')[0];
  assert.match(publicVerifier, /const chainComplete = Boolean/);
  assert.match(publicVerifier, /chainComplete\);/);
  assert.match(publicVerifier, /document_final && receipt\.organization_active/);
  assert.doesNotMatch(publicVerifier, /content_json|recipients|document\.title/i, 'public verifier must not return document contents or recipients');
  const legacy = read('../src/app/actions/secretariat-documents.ts').split('export async function finalizeSecretariatDocument')[1].split('export async function archiveSecretariatDocument')[0];
  assert.ok(legacy.includes('AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_generations'));
  console.log('Document endorsements PASS: dual-role policy, actual migrations and SQL, tenant/version/revision guards, secretary-to-chair chain, idempotency, immutable receipts, QR rendering, latest-revision invalidation and atomic audit rollback.');
} finally {
  await db.close();
}
