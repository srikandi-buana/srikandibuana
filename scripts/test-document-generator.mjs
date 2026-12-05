import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { PGlite } from '@electric-sql/pglite';
const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText.replaceAll('"react/jsx-runtime"', JSON.stringify(pathToFileURL(require.resolve('react/jsx-runtime')).href))).toString('base64');
const presentationUrl = moduleUrl(read('../src/lib/document-presentation.ts'));
const presentation = await import(presentationUrl);
const templates = (await import(moduleUrl(read('../src/lib/secretariat-templates.ts')))).SECRETARIAT_TEMPLATES;
const formatUrl = moduleUrl(read('../src/lib/format.ts'));
const { SecretariatDocumentSheet } = await import(moduleUrl(read('../src/components/secretariat-document-sheet.tsx')
  .replace('"@/lib/document-presentation"', JSON.stringify(presentationUrl)).replace('"@/lib/format"', JSON.stringify(formatUrl))));
const legacyOrganization = { legal_name: 'Kelompok Wanita Tani Srikandi Buana', short_name: 'Srikandi Buana', address: 'Desa Ngadimulyo' };
assert.equal(presentation.documentOrganization(legacyOrganization).shortName, 'Srikandi Buana');
const form = new FormData();
assert.equal(presentation.parseDocumentDistribution(form), null);
form.set('distribution_recipients', 'Sekretaris organisasi'); form.set('distribution_channel', 'manual');
assert.equal(presentation.parseDocumentDistribution(form).channel, 'manual');
form.set('distribution_channel', 'automatic-email');
assert.equal(presentation.parseDocumentDistribution(form), null);
form.set('distribution_channel', 'manual'); form.set('distribution_recipients', 'x'.repeat(1501));
assert.equal(presentation.parseDocumentDistribution(form), null);

const organizationId = '10000000-0000-4000-8000-000000000001';
const otherOrganization = '10000000-0000-4000-8000-000000000002';
const user = '20000000-0000-4000-8000-000000000001';
const db = new PGlite();
const source = read('../src/app/actions/secretariat-documents.ts');
// Each audit JSON object must close exactly once before the next SQL clause.
for (let cursor = 0; (cursor = source.indexOf('jsonb_build_object(', cursor)) >= 0;) {
  const open = cursor + 'jsonb_build_object'.length;
  let depth = 0;
  let inSqlString = false;
  let end = -1;
  for (let index = open; index < source.length; index++) {
    const character = source[index];
    if (character === "'") {
      if (inSqlString && source[index + 1] === "'") { index++; continue; }
      inSqlString = !inSqlString;
      continue;
    }
    if (inSqlString) continue;
    if (character === '(') depth++;
    else if (character === ')') {
      depth--;
      if (depth === 0) { end = index; break; }
    }
  }
  assert.ok(end >= 0, 'jsonb_build_object must be balanced');
  assert.notEqual(source[end + 1], ')', 'jsonb_build_object must not have an extra closing parenthesis');
  cursor = end + 1;
}
const query = source.match(/await sql`\s*(WITH organization AS \([\s\S]*?)`/)[1];
const save = (content, overrides = {}) => {
  const context = {
    'identity.organizationId': organizationId, 'identity.userId': user,
    number: '', title: content.title, 'template.category': templates.find(t => t.code === content.templateCode).category,
    documentDate: content.documentDate, owner: content.ownerLabel, visibility: 'internal',
    '"Dibuat melalui Generator " + template.name + ". Periksa isi dan hak penandatangan sebelum difinalkan."': 'Generated document test',
    sourceMeetingId: '', sourceMinutesId: '', sourceLetterId: '', sourceFieldActivityId: '', sourceFieldProgramId: '',
    resolvedSourceFieldKey: null, documentId: '', 'template.code': content.templateCode,
    'template.name': content.templateName, contentJson: JSON.stringify(content),
    contentSha256: createHash('sha256').update(JSON.stringify(content)).digest('hex'), sourceReference: null,
    ...overrides,
  };
  const parameters = [];
  const sql = query.replace(/\$\{([^}]+)\}/g, (_, expression) => {
    assert.ok(Object.hasOwn(context, expression), `Unmapped query parameter ${expression}`);
    parameters.push(context[expression]); return '$' + parameters.length;
  });
  return db.query(sql, parameters);
};
try {
  await db.exec(`CREATE SCHEMA v9;
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY, status text);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      organization_id uuid, actor_user_id uuid, action text, entity_type text, entity_id text,
      before_state jsonb, after_state jsonb);
  `);
  await db.query("INSERT INTO v9.organizations VALUES ($1,'active'),($2,'active')", [organizationId, otherOrganization]);
  await db.query('INSERT INTO v9.user_accounts VALUES ($1)', [user]);
  await db.exec(read('../db/migrations/0008_secretariat_document_register_and_files.sql'));
  await db.exec(`ALTER TABLE v9.secretariat_documents ADD COLUMN source_meeting_id uuid,
    ADD COLUMN source_minutes_id uuid, ADD COLUMN source_letter_id uuid,
    ADD COLUMN source_field_activity_id uuid, ADD COLUMN source_field_program_id uuid,
    ADD COLUMN source_field_key text;`);
  await db.exec(read('../db/migrations/0040_secretariat_document_generator.sql'));
  for (const template of templates) {
    const content = {
      version: 1, templateCode: template.code, templateName: template.name,
      documentHeading: template.documentHeading, title: 'Dokumen uji ' + template.name,
      documentNumber: null, documentDate: '2026-11-29', ownerLabel: 'Sekretariat',
      organization: presentation.documentOrganization(legacyOrganization),
      distribution: {recipients:'Pengurus organisasi', channel:'internal_review', note:'Periksa terlebih dahulu'},
      groups: template.sections.map(section => ({title:section.title, fields:section.fields.map(key => {
        const field=template.fields.find(item=>item.key===key);
        return {key, label:field.label, type:field.type, value:field.type==='date' ? '2026-12-01' : 'Isi terverifikasi ' + key};
      })})),
    };
    const html=renderToStaticMarkup(createElement(SecretariatDocumentSheet,{
      content,number:null,date:content.documentDate,reference:'DOC-TEST',revision:1,draft:true,
      signatories:{compiler:'Sekretaris Resmi Uji',approver:'Ketua Resmi Uji'},
    }));
    assert.ok(html.includes('Srikandi Buana') && html.includes('DRAF — BELUM DISAHKAN'));
    const bodyField={ 'TPL-SK':'menetapkan','TPL-UND':'agenda_pembahasan','TPL-KEL':'isi_surat','TPL-NOT':'notulis','TPL-LAP':'pelaksanaan','TPL-SPR':'materi' }[template.code];
    assert.ok(html.includes('Isi terverifikasi '+bodyField),template.code+' visible body content');
    assert.ok(html.includes('Sekretaris Resmi Uji') && html.includes('Ketua Resmi Uji'),'official signer names come from role-linked accounts');
    assert.ok(!html.includes('Isi terverifikasi penandatangan') && !html.includes('Isi terverifikasi penyusun'),'free-text signer names cannot replace official account signatories');
    assert.ok(!html.includes('undefined'));
    const escaped = renderToStaticMarkup(createElement(SecretariatDocumentSheet,{content:{...content,title:'<script>alert(1)</script>'},number:null,date:content.documentDate,reference:'DOC-TEST',revision:1,draft:true}));
    assert.ok(!escaped.includes('<script>'));
    const legacyHtml=renderToStaticMarkup(createElement(SecretariatDocumentSheet,{content:{...content,organization:legacyOrganization},number:null,date:content.documentDate,reference:'DOC-TEST',revision:1,draft:false}));
    assert.ok(legacyHtml.includes('Srikandi Buana'));
    const created=(await save(content)).rows[0];
    assert.ok(created?.id, `${template.code}: generation must persist`);
    assert.equal(created.revision_no, 1);
    const stored=(await db.query('SELECT content_json FROM v9.secretariat_document_generations WHERE document_id=$1', [created.id])).rows[0].content_json;
    assert.equal(stored.organization.legalName, legacyOrganization.legal_name);
    assert.equal(stored.distribution.recipients, 'Pengurus organisasi');
    assert.equal((await save(content, {documentId:created.id,'identity.organizationId':otherOrganization})).rows.length,0);
    const revised=(await save(content,{documentId:created.id})).rows[0];
    assert.equal(revised.revision_no,2);
    await assert.rejects(db.query("UPDATE v9.secretariat_document_generations SET content_json='{}' WHERE document_id=$1",[created.id]), /immutable/);
    const audits=(await db.query('SELECT * FROM v9.audit_events WHERE entity_id=$1',[created.id])).rows;
    assert.equal(audits.length,2);
  }
  await db.exec("ALTER TABLE v9.audit_events ADD CHECK (action <> 'secretariat_document.generated') NOT VALID");
  const before=(await db.query('SELECT count(*)::int AS count FROM v9.secretariat_documents')).rows[0].count;
  const template=templates[0];
  const content={version:1,templateCode:template.code,templateName:template.name,title:'Rollback test',documentDate:'2026-11-29',ownerLabel:'Sekretariat',groups:[]};
  await assert.rejects(save(content));
  assert.equal((await db.query('SELECT count(*)::int AS count FROM v9.secretariat_documents')).rows[0].count,before);
  console.log('Document generator: PASS (six templates, legacy letterhead, recipient validation, actual save SQL, revisions, tenant rejection, immutable history, atomic audit rollback)');
} finally { await db.close(); }
