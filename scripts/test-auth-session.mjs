// Executes actual server functions with mocked Next, password and SQL boundaries.
// This is not a live Neon RLS policy test; each protected SQL statement must
// carry its own transaction-local context, including pooled HTTP queries.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import ts from 'typescript';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const moduleUrl=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const fixture={mode:'ok',queries:[],cookie:null,options:null,deleted:0,queriesFail:false,token:null};
globalThis.__authFixture=fixture;
const account={id:'20000000-0000-4000-8000-000000000001',password_hash:'fixture-modern-hash',status:'active',email_verified_at:'2026-01-01',legacy_auth_eligible:false,community_only:false};
fixture.account=account;
const db=moduleUrl(`export const rowsFromResult=x=>x;export const withConnectRetry=fn=>fn();export const getV9Sql=()=>async(strings,...params)=>{
 const f=globalThis.__authFixture;const text=strings.join('?');f.queries.push({text,params});
 if(f.queriesFail)throw new Error('fixture-database-error');
 if(!text.includes('set_config('))throw new Error('Missing transaction-local RLS context');
 if(/set_config\\([^)]*,\\s*(false|\\x27false\\x27)/.test(text))throw new Error('Session-global context forbidden');
 if(text.includes('SELECT limits.locked_until'))return f.mode==='locked'?[{locked_until:new Date(Date.now()+900000).toISOString()}]:[];
 if(text.includes('account.password_hash'))return f.mode==='unknown'?[]:[{...f.account,status:f.mode==='inactive'?'suspended':f.account.status}];
 if(text.includes('SELECT assignment.role_key'))return f.mode==='no-role'?[]:[{role_key:'member',field_key:null,has_active_membership:f.mode!=='community'}];
 if(text.includes('created_session AS'))return f.mode==='no-session'?[]:[{id:f.account.id}];
 if(text.includes('AS user_id'))return f.mode==='expired'?[]:[{user_id:f.account.id,organization_id:'10000000-0000-4000-8000-000000000001',name:'Fixture Member',role_key:'member',scope_kind:'self',member_number:f.mode==='community'?null:'TEST',active_membership_id:f.mode==='community'?null:'30000000-0000-4000-8000-000000000001',field_key:null,unit_name:null}];
 return [];
};`);
const headers=moduleUrl(`export const headers=async()=>new Headers({'x-forwarded-for':'192.0.2.1','user-agent':'test'});export const cookies=async()=>({get:()=>globalThis.__authFixture.cookie?{value:globalThis.__authFixture.cookie}:undefined,set:(name,value,options)=>{const f=globalThis.__authFixture;f.cookie=value;f.options=options;},delete:()=>{globalThis.__authFixture.cookie=null;globalThis.__authFixture.deleted++;}});`);
const navigation=moduleUrl(`export function redirect(url){throw Object.assign(new Error('test-redirect'),{url});}`);
const reactCache=moduleUrl('export const cache=fn=>fn;');
const password=moduleUrl(`export async function verifyPasswordOrDummy(password,hash){return password==='fixture-password'&&!!hash;}export function isLegacyPasswordHash(){return false;}export async function hashPassword(){throw Error('Unexpected legacy upgrade');}`);
const identity=moduleUrl(read('../src/lib/identity.ts'));
function prepare(source){return source.replace('import "server-only";','').replaceAll('"@/lib/db"',JSON.stringify(db)).replaceAll('"react"',JSON.stringify(reactCache)).replaceAll('"next/headers"',JSON.stringify(headers)).replaceAll('"next/navigation"',JSON.stringify(navigation)).replaceAll('"@/lib/identity"',JSON.stringify(identity));}
const sessionUrl=moduleUrl(prepare(read('../src/lib/session.ts')));
const session=await import(sessionUrl);
const auth=await import(moduleUrl(prepare(read('../src/app/actions/auth.ts')).replace('"@/lib/password"',JSON.stringify(password)).replace('"@/lib/session"',JSON.stringify(sessionUrl))));
const oldPepper=process.env.V9_HASH_PEPPER,oldNode=process.env.NODE_ENV;
process.env.V9_HASH_PEPPER='test-pepper-not-real-'.repeat(3);process.env.NODE_ENV='production';
function reset(mode='ok'){Object.assign(fixture,{mode,queries:[],cookie:null,options:null,deleted:0,queriesFail:false});}
function form(email='member@example.invalid',password='fixture-password'){const data=new FormData();data.set('email',email);data.set('password',password);return data;}
async function redirected(fn,url){await assert.rejects(fn,error=>error.url===url);}
try {
 reset();assert.match((await auth.login({},form('bad'))).error,/valid/);assert.equal(fixture.queries.length,0);
 reset('locked');assert.match((await auth.login({},form())).error,/15 menit/);assert.equal(fixture.queries.length,1);
 for(const mode of ['unknown','inactive','wrong-password']){
  reset(mode);const result=await auth.login({},form('member@example.invalid',mode==='wrong-password'?'incorrect':'fixture-password'));
  assert.match(result.error,/belum tepat/);assert.equal(fixture.cookie,null);assert.ok(fixture.queries.some(q=>q.text.includes('INSERT INTO v9.login_rate_limits')));
 }
 reset('no-role');assert.match((await auth.login({},form())).error,/akses aktif/);assert.equal(fixture.cookie,null);
 reset('no-session');assert.match((await auth.login({},form())).error,/tidak tersedia/);assert.equal(fixture.cookie,null);
 reset();await redirected(()=>auth.login({},form(' Member@Example.invalid ')),'/app/anggota');
 // Community-only accounts may sign in without claiming their email is verified.
 reset('community');fixture.account.email_verified_at=null;fixture.account.legacy_auth_eligible=false;fixture.account.community_only=true;
 await redirected(()=>auth.login({},form()),'/app/anggota/komunitas');
 assert.ok(fixture.cookie.length>=40,'Community participant receives a scoped session');
 assert.ok(fixture.queries.some(q=>q.text.includes('community_only')),'Login resolves community-only context from DB state');
 // An unverified non-community account must still be denied.
 reset();fixture.account.email_verified_at=null;fixture.account.legacy_auth_eligible=false;fixture.account.community_only=false;
 assert.match((await auth.login({},form())).error,/belum tepat/);
 fixture.account.email_verified_at='2026-01-01';fixture.account.community_only=false;
 reset();await redirected(()=>auth.login({},form(' Member@Example.invalid ')),'/app/anggota');
 assert.ok(fixture.cookie.length>=40);assert.deepEqual(fixture.options,{httpOnly:true,sameSite:'lax',secure:true,path:'/',maxAge:28800});
 const token=fixture.cookie,hash=createHash('sha256').update(token).digest('hex');
 assert.ok(fixture.queries.find(q=>q.text.includes('created_session AS')).params.includes(hash));
 assert.ok(!fixture.queries.some(q=>q.params.includes(token)),'Never store raw session token in SQL');
 const identityResult=await session.getIdentity();assert.equal(identityResult.userId,account.id);
 const identityQuery=fixture.queries.at(-1);assert.match(identityQuery.text,/v9.session_token_hash/);assert.ok(identityQuery.params.includes(hash));
 fixture.mode='expired';assert.equal(await session.getIdentity(),null);fixture.mode='ok';
 await session.revokeCurrentSession();assert.equal(fixture.cookie,null);assert.equal(fixture.deleted,2);assert.match(fixture.queries.at(-1).text,/UPDATE v9.sessions/);
 const count=fixture.queries.length;assert.equal(await session.getIdentity(),null);assert.equal(fixture.queries.length,count);
 fixture.cookie=token;fixture.queriesFail=true;await session.revokeCurrentSession();assert.equal(fixture.cookie,null,'Clear browser cookie even if DB unavailable');
 reset();fixture.queriesFail=true;assert.match((await auth.login({},form())).error,/tidak tersedia/);assert.equal(fixture.cookie,null);
 // Each query's context is local to its own statement, never a prior HTTP call.
 for(const file of ['../src/app/actions/auth.ts','../src/lib/session.ts']){
  const source=read(file);for(const match of source.matchAll(/set_config\([^\n]+/g))assert.match(match[0],/, true\)/);
 }
 console.log('Authentication/session boundary PASS: validation, lockout, failed attempts, inactive/unknown accounts, role denial, session failure, separate official-member and community-participant redirects, unverified community login, verified-email guard for non-community accounts, secure cookie, hashed SQL token, identity context, expiry, revocation and DB failures. SQL/password/Next boundaries mocked; no live RLS or credential test.');
} finally {
 if(oldPepper===undefined)delete process.env.V9_HASH_PEPPER;else process.env.V9_HASH_PEPPER=oldPepper;
 if(oldNode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldNode;
 delete globalThis.__authFixture;
}
