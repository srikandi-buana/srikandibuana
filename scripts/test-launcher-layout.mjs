import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const tempDir=mkdtempSync(join(dirname(fileURLToPath(import.meta.url)),'.launcher-layout-test-'));
let moduleSequence=0;
const url=source=>{
 const path=join(tempDir,`${moduleSequence++}.mjs`);
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 writeFileSync(path,output,{encoding:'utf8',flag:'wx'});
 return pathToFileURL(path).href;
};
const schemaUrl=url(read('../src/lib/launcher-layout-schema.ts'));
const {LAUNCHER_WIDGETS,normalizeLauncherLayout,validLauncherOrder}=await import(schemaUrl);
const order=LAUNCHER_WIDGETS.map(([key])=>key),reverse=[...order].reverse();
assert.equal(validLauncherOrder(order),true);assert.equal(validLauncherOrder([...order,'unknown']),false);assert.equal(validLauncherOrder(order.map(()=>order[0])),false);assert.equal(validLauncherOrder([]),false);
assert.deepEqual(normalizeLauncherLayout({columns:999,order:['unknown'],revision:-2}),normalizeLauncherLayout(null));
assert.deepEqual(normalizeLauncherLayout({columns:1,order:reverse}).order,reverse);
const db=new PGlite(),org='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002',user='20000000-0000-4000-8000-000000000001';
const scope={db,identity:{organizationId:org,userId:user,roleKey:'organization_admin'},queries:0,fail:false,paths:[]};globalThis.__launcherFixture=scope;
const dbUrl=url(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(s,...v)=>{const f=globalThis.__launcherFixture;f.queries++;if(f.fail)throw Error('Fixture unavailable');return(await f.db.query(s.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),v)).rows;};`);
const sessionUrl=url(`export async function requireRoles(roles){const f=globalThis.__launcherFixture;if(!roles.includes(f.identity.roleKey))throw Error('Forbidden');return f.identity;}`);
const cacheUrl=url(`export function revalidatePath(path){globalThis.__launcherFixture.paths.push(path);}`);
const ttlCacheUrl=url(read('../src/lib/ttl-cache.ts'));
const actionSource=read('../src/app/actions/launcher-layout.ts').replace("'next/cache'",JSON.stringify(cacheUrl)).replace("'@/lib/db'",JSON.stringify(dbUrl)).replace("'@/lib/session'",JSON.stringify(sessionUrl)).replace("'@/lib/launcher-layout-schema'",JSON.stringify(schemaUrl)).replace("'@/lib/ttl-cache'",JSON.stringify(ttlCacheUrl));
const {saveLauncherLayout}=await import(url(actionSource));
const {getLauncherLayout}=await import(url(read('../src/lib/launcher-layout.ts').replace("import 'server-only';",'').replace("'@/lib/db'",JSON.stringify(dbUrl)).replace("'@/lib/launcher-layout-schema'",JSON.stringify(schemaUrl)).replace("'@/lib/ttl-cache'",JSON.stringify(ttlCacheUrl))));
function form(revision=0,keys=order,columns=2){const f=new FormData();f.set('revision',String(revision));f.set('layout_json',JSON.stringify({order:keys,columns}));return f;}
const save=f=>saveLauncherLayout({ok:false,message:''},f);
const row=async()=>((await db.query("SELECT setting_value FROM v9.system_settings WHERE organization_id=$1 AND setting_key='launcher_layout'",[org])).rows[0]?.setting_value);
try{
 await db.exec('CREATE SCHEMA v9;CREATE TABLE v9.system_settings(organization_id uuid,setting_key text,setting_value jsonb,visibility text,updated_by uuid,updated_at timestamptz,PRIMARY KEY(organization_id,setting_key));CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY,organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,before_state jsonb,after_state jsonb);');
 await db.query("INSERT INTO v9.system_settings VALUES($1,'launcher_layout',$2::jsonb,'internal',$3,now())",[other,JSON.stringify({revision:7,columns:1,order:reverse}),user]);
 assert.equal((await getLauncherLayout(org)).settings.revision,0);
 for(const role of ['member','secretary','chair']){scope.identity.roleKey=role;const n=scope.queries;await assert.rejects(save(form()),/Forbidden/);assert.equal(scope.queries,n);}
 scope.identity.roleKey='organization_admin';
 for(const f of [form(0,['unknown']),form(0,order,3),form(0,order.map(()=>order[0]))])assert.equal((await save(f)).ok,false);
 assert.equal((await save(form(4))).ok,false,'Stale nonzero revision cannot create missing row');
 const f=form(0,reverse,1);f.set('organizationId',other);assert.equal((await save(f)).ok,true);assert.deepEqual((await row()).order,reverse);assert.equal((await row()).columns,1);
 assert.equal((await getLauncherLayout(other)).settings.revision,7,'Other tenant unchanged');
 assert.equal((await save(form(0))).ok,false,'Concurrent first insert rejected');assert.equal((await save(form(1))).ok,true);assert.equal((await row()).revision,2);
 assert.equal((await save(form(1,reverse))).ok,false,'Stale update rejected');
 await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_layout CHECK(action<>'launcher_layout.settings.updated') NOT VALID");assert.equal((await save(form(2,reverse))).ok,false);assert.equal((await row()).revision,2,'Audit failure rolls back settings');
 await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_layout');assert.equal((await save(form(2))).ok,true);
 const audit=(await db.query('SELECT * FROM v9.audit_events ORDER BY id DESC LIMIT 1')).rows[0];assert.equal(audit.organization_id,org);assert.equal(audit.actor_user_id,user);assert.equal(audit.after_state.revision,3);
 scope.fail=true;assert.equal((await save(form(3))).ok,false);assert.equal((await getLauncherLayout(org)).available,false);
 const page=read('../src/app/app/(launcher)/page.tsx');assert.match(page,/getLauncherLayout\(identity.organizationId\)/);assert.match(page,/fields: \(canReadAnyField \?/);assert.match(page,/approvals: \(canReadAnyApprovals \?/);assert.match(page,/app\.comingSoon \?/);
 console.log('Launcher layout PASS: allowlisted complete widget permutation, columns, role/tenant guards, real SQL CAS/update/reset, audit rollback, safe fallback and unchanged server permission guards. PGlite, not remote UAT.');
}finally{delete globalThis.__launcherFixture;await db.close();rmSync(tempDir,{recursive:true,force:true});}
