import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const tempDir=mkdtempSync(join(dirname(fileURLToPath(import.meta.url)),'.design-theme-test-'));
let moduleSequence=0;
const url=s=>{
 const path=join(tempDir,`${moduleSequence++}.mjs`);
 const output=ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 writeFileSync(path,output,{encoding:'utf8',flag:'wx'});
 return pathToFileURL(path).href;
};
const schema=url(read('../src/lib/design-theme-schema.ts'));
const {DEFAULT_DESIGN_THEME}=await import(schema);
const db=new PGlite(),org='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002',user='20000000-0000-4000-8000-000000000001';
const fixture={db,identity:{organizationId:org,userId:user,roleKey:'organization_admin'},queries:0,paths:[]};globalThis.__themeTest=fixture;
const dbUrl=url(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(s,...v)=>{const f=globalThis.__themeTest;f.queries++;return(await f.db.query(s.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),v)).rows;};`);
const session=url(`export async function requireRoles(r){const f=globalThis.__themeTest;if(!r.includes(f.identity.roleKey))throw Error('Forbidden');return f.identity;}`);
const cache=url(`export function revalidatePath(p){globalThis.__themeTest.paths.push(p)};export const revalidateTag=revalidatePath;export const unstable_cache=f=>f;`);
const replace=s=>s.replaceAll('"@/lib/design-theme-schema"',JSON.stringify(schema)).replaceAll('"@/lib/db"',JSON.stringify(dbUrl)).replaceAll('"@/lib/session"',JSON.stringify(session)).replaceAll('"next/cache"',JSON.stringify(cache)).replace('import "server-only";','');
const {saveDesignTheme}=await import(url(replace(read('../src/app/actions/design-theme.ts'))));
const {getDesignThemeEditorSettings}=await import(url(replace(read('../src/lib/design-theme.ts'))));
const form=(version='new')=>{const f=new FormData();f.set('version',version);f.set('settings_json',JSON.stringify(DEFAULT_DESIGN_THEME));return f};
const save=f=>saveDesignTheme({ok:false,message:''},f);
const snapshot=async()=>JSON.stringify((await db.query('SELECT * FROM v9.system_settings ORDER BY organization_id')).rows);
try{
 await db.exec('CREATE SCHEMA v9;CREATE TABLE v9.system_settings(organization_id uuid,setting_key text,setting_value jsonb,visibility text,updated_by uuid,updated_at timestamptz,PRIMARY KEY(organization_id,setting_key));CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY,organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,before_state jsonb,after_state jsonb);');
 assert.equal((await getDesignThemeEditorSettings(org)).version,'new');
 for(const role of ['member','secretary','chair']){fixture.identity.roleKey=role;const n=fixture.queries;await assert.rejects(save(form()),/Forbidden/);assert.equal(fixture.queries,n)}
 fixture.identity.roleKey='organization_admin';
 for(const value of ['', 'garbage','2026-11-29T00:00:00Z'])assert.equal((await save(form(value))).ok,false);
 const duplicate=form();duplicate.append('version','new');assert.equal((await save(duplicate)).ok,false);
 assert.equal((await save(form('2026-11-29T00:00:00.000001Z'))).ok,false,'Deleted row cannot be recreated with old version');
 const f=form();f.set('organizationId',other);const first=await save(f);assert.equal(first.ok,true);assert.match(first.version,/\.\d{6}Z$/);
 const loaded=await getDesignThemeEditorSettings(org);assert.equal(loaded.version,first.version);assert.equal((await getDesignThemeEditorSettings(other)).version,'new');
 let before=await snapshot();const paths=fixture.paths.length;assert.equal((await save(form())).ok,false);assert.equal(await snapshot(),before);assert.equal(fixture.paths.length,paths);
 const second=await save(form(first.version));assert.equal(second.ok,true);assert.notEqual(second.version,first.version);
 before=await snapshot();assert.equal((await save(form(first.version))).ok,false);assert.equal(await snapshot(),before);
 await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_theme CHECK(action<>'design_theme.settings.updated') NOT VALID");assert.equal((await save(form(second.version))).ok,false);assert.equal(await snapshot(),before,'Audit failure rolls back update');
 await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_theme');assert.equal((await save(form(second.version))).ok,true);
 const audit=(await db.query('SELECT * FROM v9.audit_events ORDER BY id DESC LIMIT 1')).rows[0];assert.equal(audit.organization_id,org);assert.equal(audit.actor_user_id,user);assert.deepEqual(audit.before_state,audit.after_state);
 await db.query("DELETE FROM v9.system_settings WHERE organization_id=$1",[org]);assert.equal((await save(form(second.version))).ok,false);
 console.log('Design theme save PASS: real SQL version CAS, first insert, deleted/stale rejection, tenant/role guards, microsecond round trip, audit rollback. Local PGlite, not remote UAT.');
}finally{delete globalThis.__themeTest;await db.close();rmSync(tempDir,{recursive:true,force:true});}
