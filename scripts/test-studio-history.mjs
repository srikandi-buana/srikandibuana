import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const url=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const schemaUrl=url(read('../src/lib/studio-history-schema.ts'));
const {parseHistoryFilter,historyHref}=await import(schemaUrl);
const csvUrl=url(read('../src/lib/studio-history-csv.ts').replace("'@/lib/studio-history-schema'",JSON.stringify(schemaUrl)));
const {configHistoryCsv,csvCell,defaultHistoryExportDates}=await import(csvUrl);
for(const value of ['=1+1',' +SUM(A1)','-2+3','@SUM(A1)','\tformula','\rformula','\nformula'])assert.ok(csvCell(value).startsWith('"\''));
assert.equal(csvCell('a,"b"'),'"a,""b"""');
assert.deepEqual(defaultHistoryExportDates({from:'',to:''},Date.parse('2026-11-28T17:01:00Z')),{from:'2026-11-23',to:'2026-11-29'});
for(const params of [{kind:'bad'},{from:'2026-02-30'},{from:'2026-12-01',to:'2026-11-01'},{cursor:'bad'},{kind:['site','theme']},{from:'1 OR 1=1'}])assert.ok(parseHistoryFilter(params).error);
assert.ok(!parseHistoryFilter({from:'2024-02-29',to:'2024-03-01'}).error);
const db=new PGlite(),org='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
const scope={db,identity:{organizationId:org,roleKey:'organization_admin'},queries:0,fail:false};globalThis.__historyFixture=scope;
const dbUrl=url(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(s,...v)=>{const f=globalThis.__historyFixture;f.queries++;if(f.fail)throw Error('fixture-sensitive-error');return(await f.db.query(s.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),v)).rows;};`);
const sessionUrl=url(`export async function requireRoles(roles){const f=globalThis.__historyFixture;if(!roles.includes(f.identity.roleKey))throw Error('Forbidden');return {...f.identity,userId:f.identity.userId??'20000000-0000-4000-8000-000000000001'};}`);
const source=read('../src/lib/studio-history.ts').replace("import 'server-only';",'').replace("'@/lib/db'",JSON.stringify(dbUrl)).replace("'@/lib/session'",JSON.stringify(sessionUrl)).replace("'@/lib/studio-history-schema'",JSON.stringify(schemaUrl)).replace("'@/lib/studio-history-csv'",JSON.stringify(csvUrl));
const loaderUrl=url(source);
const {getStudioConfigHistory,getStudioConfigHistoryExport}=await import(loaderUrl);
const {GET}=await import(url(read('../src/app/studio/rilis/ekspor/route.ts').replace("'@/lib/studio-history'",JSON.stringify(loaderUrl)).replace("'@/lib/studio-history-csv'",JSON.stringify(csvUrl))));
const exportParams={kind:'theme',from:'2026-11-29',to:'2026-11-29'};
const load=params=>getStudioConfigHistory(params||{});
async function insert(n,organization=org,action='design_theme.settings.updated',entity='design_theme',time='2026-11-29T10:00:00.123456Z'){
 await db.query('INSERT INTO v9.audit_events(id,organization_id,actor_user_id,action,entity_type,entity_id,occurred_at,before_state,after_state) VALUES($1,$2,$3,$4,\'system_setting\',$5,$6,$7::jsonb,$7::jsonb)',[`30000000-0000-4000-8000-${String(n).padStart(12,'0')}`,organization,'20000000-0000-4000-8000-000000000001',action,entity,time,JSON.stringify({secret:'never-expose-fixture',token:'do-not-show'})]);
}
try{
 await db.exec('CREATE SCHEMA v9;CREATE TABLE v9.audit_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,occurred_at timestamptz,before_state jsonb,after_state jsonb);');
 let result=await load();assert.equal(result.unavailable,false);assert.equal(result.events.length,0);
 for(let n=1;n<=56;n++)await insert(n);
 await insert(100,other);await insert(101,org,'auth.login','design_theme');await insert(102,org,'design_theme.settings.updated','fake-entity');
 let params={},ids=[];
 for(let page=0;page<3;page++){
  result=await load(params);ids.push(...result.events.map(e=>e.id));
  assert.equal(result.events.length,page<2?25:6);assert.ok(!JSON.stringify(result).includes('never-expose-fixture'));assert.ok(!JSON.stringify(result).includes('do-not-show'));
  assert.equal(result.events[0].actor_ref,'00000001');
  assert.equal(result.events[0].occurred_at,'2026-11-29T10:00:00.123456Z');
  if(page<2){assert.ok(result.nextCursor);params={cursor:result.nextCursor};}else assert.equal(result.nextCursor,null);
 }
 assert.equal(new Set(ids).size,56,'Same timestamp does not duplicate/skip UUID tie-break records');
 assert.ok(!ids.some(id=>id.endsWith('000000000100')),'Foreign organization excluded');
 result=await load({kind:'density'});assert.equal(result.events.length,0);
 await insert(103,org,'public_site.settings.updated','public_site','2026-11-28T16:59:59Z');
 await insert(104,org,'public_site.settings.updated','public_site','2026-11-28T17:00:00Z');
 await insert(105,org,'public_site.settings.updated','public_site','2026-11-29T16:59:59Z');
 await insert(106,org,'public_site.settings.updated','public_site','2026-11-29T17:00:00Z');
 result=await load({kind:'site',from:'2026-11-29',to:'2026-11-29'});assert.deepEqual(result.events.map(e=>e.id.slice(-3)),['105','104'],'Inclusive local WIB day, not UTC day');
 const href=historyHref({...result.filter,kind:'site'},'2026-11-29T10:00:00.123456Z|30000000-0000-4000-8000-000000000001');assert.ok(href.includes('kind=site')&&href.includes('from=2026-11-29')&&href.endsWith('#riwayat-konfigurasi'));
 const exported=await getStudioConfigHistoryExport(exportParams);assert.equal(exported.ok,true);assert.equal(exported.events.length,56);
 const jejak=await db.query("SELECT actor_user_id,entity_id FROM v9.audit_events WHERE action='studio.config_history.exported'");assert.equal(jejak.rows.length,1,'Ekspor meninggalkan tepat satu jejak audit');assert.equal(jejak.rows[0].actor_user_id,'20000000-0000-4000-8000-000000000001');assert.equal(jejak.rows[0].entity_id,'config_history');
 const csv=configHistoryCsv(exported.events);assert.equal(csv.split('\r\n').length,58);assert.ok(!csv.includes('never-expose-fixture')&&!csv.includes('do-not-show'));assert.ok(!csv.includes('000000000100'));
 const response=await GET(new Request('https://example.invalid/studio/rilis/ekspor?'+new URLSearchParams(exportParams)));assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/private, no-store/);assert.match(response.headers.get('content-disposition'),/attachment; filename="riwayat-konfigurasi-2026-11-29-2026-11-29.csv"/);assert.equal(response.headers.get('x-export-row-count'),'56');assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.deepEqual([...new Uint8Array(await response.arrayBuffer()).slice(0,3)],[239,187,191]);
 const prior=scope.queries;
 for(const bad of [{},{...exportParams,to:'2026-12-30'},{...exportParams,cursor:'2026-11-29T10:00:00.123456Z|30000000-0000-4000-8000-000000000001'}]){const r=await getStudioConfigHistoryExport(bad);assert.equal(r.ok,false);assert.equal(r.status,400);}
 assert.equal(scope.queries,prior,'Invalid export range never reads SQL');
 assert.equal((await GET(new Request('https://example.invalid/studio/rilis/ekspor?from=2026-11-29&from=2026-11-28&to=2026-11-29'))).status,400);
 const emptyExport=await getStudioConfigHistoryExport({...exportParams,kind:'density'});assert.equal(emptyExport.ok,true);assert.equal(emptyExport.events.length,0);assert.equal(configHistoryCsv(emptyExport.events).split('\r\n').length,2,'Empty CSV still contains its header');
 for(let n=1000;n<1444;n++)await insert(n);
 const exact=await getStudioConfigHistoryExport(exportParams);assert.equal(exact.ok,true);assert.equal(exact.events.length,500);
 await insert(1444);const excess=await getStudioConfigHistoryExport(exportParams);assert.equal(excess.ok,false);assert.equal(excess.status,422);
 assert.equal((await GET(new Request('https://example.invalid/studio/rilis/ekspor?'+new URLSearchParams(exportParams)))).status,422,'No partial CSV on overflow');
 const count=scope.queries;result=await load({cursor:'invalid'});assert.ok(result.error);assert.equal(scope.queries,count,'Invalid cursor never queries SQL');
 for(const role of ['secretary','member','chair']){scope.identity.roleKey=role;await assert.rejects(load(),/Forbidden/);await assert.rejects(getStudioConfigHistoryExport(exportParams),/Forbidden/);await assert.rejects(GET(new Request('https://example.invalid/studio/rilis/ekspor')),/Forbidden/);assert.equal(scope.queries,count);}
 scope.identity={organizationId:other,roleKey:'platform_admin'};result=await load();assert.equal(result.events.length,1);assert.ok(result.events[0].id.endsWith('100'),'Admin scoped to active organization');
 const otherExport=await getStudioConfigHistoryExport(exportParams);assert.equal(otherExport.ok,true);assert.equal(otherExport.events.length,1,'Export scoped to active organization');
 await insert(9000,org,'launcher_layout.settings.updated','launcher_layout');
 assert.equal((await load({kind:'launcher'})).events.length,0,'Launcher layout audit remains tenant-scoped');
 scope.identity.organizationId=org;assert.equal((await load({kind:'launcher'})).events.length,1,'New launcher layout setting included in allowlisted history');
 scope.fail=true;result=await load();assert.equal(result.unavailable,true);assert.equal(result.events.length,0);
 const unavailable=await GET(new Request('https://example.invalid/studio/rilis/ekspor?'+new URLSearchParams(exportParams)));assert.equal(unavailable.status,503);assert.match(unavailable.headers.get('cache-control'),/no-store/);assert.ok(!(await unavailable.text()).includes('fixture-sensitive-error'));
 assert.doesNotMatch(source,/SELECT[\s\S]*?(?:audit\.before_state|audit\.after_state|account\.email)/);
 console.log('Studio history PASS: actual SQL, admin/tenant guard, action+entity allowlist, 56 tied-timestamp records without pagination gaps/duplicates, WIB bounds, input validation, metadata-only and unavailable state. PGlite, not remote UAT.');
}finally{delete globalThis.__historyFixture;await db.close();}
