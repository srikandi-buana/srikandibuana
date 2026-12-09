import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('./check-preview-auth.mjs',import.meta.url),'utf8').replace("import {neon} from '@neondatabase/serverless';",'');
const secretUrl='postgresql://fixture:do-not-log@fixture.invalid/uat';
const pepper='fixture-pepper-never-print-'.repeat(2);
async function check(env,mode='ok') {
 const logs=[],queries=[];let connects=0;
 await runInNewContext(`(async()=>{${source}})()`,{
  process:{env},URL,console:{log:(...args)=>logs.push(args.join(' '))},
  neon:()=>{connects++;return async(strings,...params)=>{
   const query=strings.join('?'); queries.push(query);
   assert.match(query.trim(),/^SELECT\b/i,'Diagnostics must only execute SELECT');
   assert.doesNotMatch(query.replace(/'[^']*'/g,"''"),/\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|set_config)\b/i);
   if(mode==='error')throw Object.assign(new Error(secretUrl+pepper),{code:'42501'});
   return [];
  };},
 });
 const text=logs.join('\n');assert.ok(!text.includes(secretUrl));assert.ok(!text.includes(pepper));
 return {text,connects,queries};
}
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'arena/63969216-srikandi-buana',V9_DATABASE_URL:secretUrl,V9_HASH_PEPPER:pepper};
for(const overrides of [{VERCEL_ENV:'production'},{VERCEL_ENV:'development'},{VERCEL_GIT_COMMIT_REF:'other'}]){
 const r=await check({...env,...overrides});assert.equal(r.connects,0);assert.match(r.text,/SKIPPED/);
}
for(const overrides of [{V9_DATABASE_URL:''},{V9_DATABASE_URL:'not-a-url'},{V9_DATABASE_URL:'https://fixture.invalid'},{V9_HASH_PEPPER:'short'}])assert.equal((await check({...env,...overrides})).connects,0);
const healthy=await check(env);assert.equal(healthy.connects,1);assert.equal(healthy.queries.length,4);assert.match(healthy.text,/FEATURE_SCHEMA/);
const denied=await check(env,'error');assert.match(denied.text,/42501/);assert.doesNotMatch(denied.text,/Error:|fixture.invalid/);
console.log('Preview diagnostic safety PASS: production/branch guard, invalid configuration, SELECT-only queries, safe errors, feature metadata and credential non-disclosure. No remote connections.');
