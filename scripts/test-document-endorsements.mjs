import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const compiled = ts.transpileModule(read('../src/lib/document-endorsement-policy.ts'), {compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const {canSignDocument,stageForSignerRole} = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
for (const role of ['organization_admin','platform_admin','member','treasurer']) {
  assert.equal(canSignDocument('penyusun',[role]),false,role+' cannot act as secretary');
  assert.equal(canSignDocument('penanggung_jawab',[role]),false,role+' cannot act as chair');
}
assert.equal(canSignDocument('penyusun',['secretary']),true,'secretary can compile');
assert.equal(canSignDocument('penanggung_jawab',['secretary']),false,'secretary cannot approve');
assert.equal(canSignDocument('penyusun',['chair']),false,'chair cannot compile');
assert.equal(canSignDocument('penanggung_jawab',['chair']),true,'chair can approve');
assert.equal(canSignDocument('penanggung_jawab',['secretary','chair']),true,'role assignments are evaluated per stage');
assert.equal(stageForSignerRole('secretary'),'penyusun');
assert.equal(stageForSignerRole('chair'),'penanggung_jawab');
const db = new PGlite();
const org = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const user = '20000000-0000-4000-8000-000000000001';
const chairUser = '20000000-0000-4000-8000-000000000002';
const adminUser = '20000000-0000-4000-8000-000000000003';
const base = {'identity.organizationId':org,'identity.userId':user,'identity.roleKey':'secretary','identity.name':'Sekretaris Akun Uji',kind:'routine',stage:'penyusun'};
async function query(path, context, fn, index=0) {
  let text = read(path);
  if (fn) {
    const start = text.indexOf(`export async function ${fn}(`);
    assert.ok(start >= 0, fn);
    text = text.slice(start);
  }
  const matches=[...text.matchAll(/await sql`([\s\S]*?)`/g)];
  assert.ok(matches[index],path + ' SQL #' + index);
  const params=[];
  const statement=matches[index][1].replace(/\$\{([^}]+)\}/g,(_,key)=>{assert.ok(Object.hasOwn(context,key),key);params.push(context[key]);return "$" + params.length;});
  try {
    return await db.query(statement,params);
  } catch (error) {
    console.error('[document-endorsement-fixture] SQL failed', { path, fn: fn ?? 'first-export', index, message: error instanceof Error ? error.message : 'UnknownError' });
    throw error;
  }
}
const sign = (doc, overrides={}) => {
  const context={...base,...doc,token:randomBytes(32).toString('hex'),...overrides};
  return query('../src/app/actions/document-endorsements.ts',context,undefined,context.stage==='penanggung_jawab' ? 1 : 0);
};
const verify = token => query('../src/lib/document-endorsements.ts',{token});
const endorsementChain = documentId => query('../src/lib/document-endorsements.ts',{documentId},'getDocumentEndorsementChain');
let index=0;
async function draft(code='TPL-UND', visibility='internal') {
  const content={templateCode:code,groups:[],title:'Contoh uji pengesahan'};
  const raw=JSON.stringify(content);
  const document=(await db.query("INSERT INTO v9.secretariat_documents(organization_id,number,title,category,document_date,owner_label,visibility) VALUES($1,$2,'Contoh uji pengesahan','Surat','2026-11-29','Sekretariat',$3) RETURNING id::text",[org,`TEST-${++index}`,visibility])).rows[0];
  const generation=(await db.query('INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256) VALUES($1,1,$2,$3,$4) RETURNING id::text',[document.id,code,raw,createHash('sha256').update(raw).digest('hex')])).rows[0];
  const version=(await db.query('SELECT updated_at::text AS version FROM v9.secretariat_documents WHERE id=$1',[document.id])).rows[0].version;
  return {id:document.id,generationId:generation.id,version};
}
try {
  await db.exec(`CREATE SCHEMA v9;
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY,status text,legal_name text,address text);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.role_assignments(organization_id uuid,user_id uuid,role_key text,is_active boolean DEFAULT true);
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY,checksum text);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY,organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,before_state jsonb,after_state jsonb);`);
  await db.query("INSERT INTO v9.organizations(id,status,legal_name,address) VALUES($1,'active','Organisasi Uji','Jl. Uji 1'),($2,'active','Organisasi Lain','Jl. Uji 2')",[org,other]);
  await db.query('INSERT INTO v9.user_accounts VALUES($1),($2),($3)',[user,chairUser,adminUser]);
  await db.query("INSERT INTO v9.role_assignments(organization_id,user_id,role_key,is_active) VALUES($1,$2,'secretary',true),($1,$3,'chair',true)",[org,user,chairUser]);
  for(const migration of ['0008_secretariat_document_register_and_files.sql','0040_secretariat_document_generator.sql','0045_secretariat_document_endorsements.sql']) await db.exec(read('../db/migrations/'+migration));
  const doc=await draft();
  assert.equal((await sign(doc,{'identity.userId':adminUser})).rows.length,0,'Account without an active signing-role assignment cannot sign');
  assert.equal((await sign(doc,{'identity.organizationId':other})).rows.length,0,'Cross tenant blocked');
  assert.equal((await sign(doc,{version:'2000-01-01T00:00:00Z'})).rows.length,0,'Stale version blocked');
  assert.equal((await sign(doc,{generationId:randomBytes(16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5')})).rows.length,0,'Wrong revision blocked');
  const token=randomBytes(32).toString('hex');
  assert.equal((await sign(doc,{token})).rows.length,1,'Secretary records compiler stage');
  assert.equal((await sign(doc)).rows.length,0,'Compiler stage cannot be recorded twice');
  const compilerReceipt=(await verify(token)).rows[0];
  assert.equal(compilerReceipt.signer_name,base['identity.name']);
  assert.equal(compilerReceipt.signer_role,'secretary');
  assert.equal(compilerReceipt.document_final,false,'Compilation alone does not finalize document');
  const approvalToken=randomBytes(32).toString('hex');
  assert.equal((await sign(doc,{stage:'penanggung_jawab','identity.userId':chairUser,'identity.name':'Ketua Akun Uji',kind:'routine',token:approvalToken})).rows.length,1,'Chair approves after secretary compilation');
  const receipt=(await verify(approvalToken)).rows[0];
  assert.equal(receipt.document_final,true);
  assert.equal(receipt.organization_active,true);
  assert.equal(receipt.signer_name,'Ketua Akun Uji');
  assert.equal(receipt.signer_role,'chair');
  for(const sensitive of ['title','number','content_json','recipients','document_snapshot']) assert.equal(Object.hasOwn(receipt,sensitive),false,'No sensitive '+sensitive+' returned publicly');
  await db.query("UPDATE v9.organizations SET status='inactive' WHERE id=$1",[org]);
  assert.equal((await verify(approvalToken)).rows[0].organization_active,false,'Inactive organization invalidates current approval');
  await db.query("UPDATE v9.organizations SET status='active' WHERE id=$1",[org]);
  const qr = await QRCode.toDataURL('https://srikandibuana.vercel.app/verifikasi-surat/'+token,{width:240,margin:4});
  assert.ok(qr.startsWith('data:image/png;base64,'));
  const pixels = PNG.sync.read(Buffer.from(qr.split(',')[1], 'base64'));
  assert.equal(jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)?.data, 'https://srikandibuana.vercel.app/verifikasi-surat/'+token);
  await assert.rejects(db.query("UPDATE v9.secretariat_document_endorsements SET signer_name='Fake' WHERE verification_token=$1",[token]),/immutable/);
  await assert.rejects(db.query('DELETE FROM v9.secretariat_document_endorsements WHERE verification_token=$1',[token]),/immutable/);
  await db.query("UPDATE v9.secretariat_documents SET title='Metadata changed' WHERE id=$1",[doc.id]);
  const changedSnapshot=await endorsementChain(doc.id);
  assert.equal(changedSnapshot.rows.some(row=>row.snapshot_matches===false),true,'Metadata mismatch invalidates approval chain');
  await db.query("UPDATE v9.secretariat_documents SET title='Contoh uji pengesahan' WHERE id=$1",[doc.id]);
  const nextContent=JSON.stringify({templateCode:'TPL-UND',groups:[],title:'Revisi berikutnya'});
  await db.query('INSERT INTO v9.secretariat_document_generations(document_id,revision_no,template_code,content_json,content_sha256) VALUES($1,2,$2,$3,$4)',[doc.id,'TPL-UND',nextContent,createHash('sha256').update(nextContent).digest('hex')]);
  const revisedChain=await endorsementChain(doc.id);
  const latestGeneration=(await query('../src/lib/document-endorsements.ts',{documentId:doc.id},'getDocumentEndorsementChain',1)).rows[0].generation_id;
  assert.notEqual(revisedChain.rows[0].generation_id,latestGeneration,'New revision invalidates old approval chain');
  assert.equal((await db.query('SELECT status FROM v9.secretariat_documents WHERE id=$1',[doc.id])).rows[0].status,'draft');
  for(const code of ['TPL-SK','TPL-SPR','TPL-LAP','TPL-NOT']) {
    const strategic=await draft(code);
    assert.equal((await sign(strategic,{kind:'routine'})).rows.length,1,code+' secretary compiles first stage');
    assert.equal((await sign(strategic,{stage:'penanggung_jawab','identity.userId':chairUser,'identity.name':'Ketua Akun Uji',kind:'strategic'})).rows.length,1,code+' chair completes strategic approval');
  }
  assert.equal((await sign(await draft('TPL-KEL'),{kind:'routine'})).rows.length,1,'Routine outgoing secretary compilation allowed');
  assert.equal((await sign(await draft('TPL-UND','publik'))).rows.length,0,'No accidental public file publication');
  const noNumber=await draft(); await db.query('UPDATE v9.secretariat_documents SET number=NULL WHERE id=$1',[noNumber.id]);
  assert.equal((await sign(noNumber)).rows.length,0,'Official number required');
  const rollback=await draft();
  assert.equal((await sign(rollback,{kind:'routine'})).rows.length,1,'Secretary compilation is recorded first');
  await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_approval CHECK(action <> 'secretariat_document.endorsed') NOT VALID");
  await assert.rejects(sign(rollback,{stage:'penanggung_jawab','identity.userId':chairUser,'identity.name':'Ketua Akun Uji',kind:'routine'}),/reject_approval/);
  assert.equal((await db.query('SELECT status FROM v9.secretariat_documents WHERE id=$1',[rollback.id])).rows[0].status,'draft','Audit failure rolls back final status');
  assert.equal((await db.query('SELECT count(*)::int AS count FROM v9.secretariat_document_endorsements WHERE document_id=$1',[rollback.id])).rows[0].count,1,'Audit failure preserves the secretary record and rolls back the chair receipt');
  await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_approval');
  const archiveToken=randomBytes(32).toString('hex');
  assert.equal((await sign(rollback,{stage:'penanggung_jawab','identity.userId':chairUser,'identity.name':'Ketua Akun Uji',kind:'routine',token:archiveToken})).rows.length,1);
  await db.query("UPDATE v9.secretariat_documents SET status='arsip',archived_by=$2,archived_at=now() WHERE id=$1",[rollback.id,user]);
  assert.equal((await verify(archiveToken)).rows[0].document_final,false,'Archive invalidates QR');
  assert.equal((await verify('f'.repeat(64))).rows.length,0);
  const legacy=read('../src/app/actions/secretariat-documents.ts').split('export async function finalizeSecretariatDocument')[1].split('export async function archiveSecretariatDocument')[0];
  assert.ok(legacy.includes('AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_generations'));
  console.log('Document endorsements PASS: actual migrations/SQL, chair/secretary authority, admin denial, tenant and stale revision guards, mandatory number, immutable receipts, public metadata privacy, revision/archive invalidation, atomic audit rollback and QR PNG generation.');
} finally {await db.close();}
