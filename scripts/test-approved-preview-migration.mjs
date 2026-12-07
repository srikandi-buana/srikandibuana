import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {assertScope,approvedFiles,migrationBlock,runApprovedMigration} from './migrate-approved-preview.mjs';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'arena/63969216-srikandi-buana',VERCEL_PROJECT_ID:'prj_MfuJUUQQo4nlDtgOnUimyulsoPgN',V9_DATABASE_URL:'postgresql://fixture:never-print@fixture.invalid/uat'};
const args=['--apply-approved-0044-0049'];
let connections=0;
for(const changes of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{VERCEL_PROJECT_ID:'other'},{V9_DATABASE_URL:''}]){
 await assert.rejects(runApprovedMigration({env:{...env,...changes},args,connect:()=>{connections++;}}));
}
assert.equal(connections,0);assert.throws(()=>assertScope(env,[]));assert.throws(()=>assertScope(env,[...args,'extra']));
const migrationUrl='postgresql://migration:never-print@fixture.invalid/uat';
assert.equal(assertScope({...env,V9_MIGRATION_DATABASE_URL:migrationUrl},args),migrationUrl);
for(const url of ['postgresql://migration:never-print@other.invalid/uat','postgresql://migration:never-print@fixture.invalid/production','postgresql://migration:never-print@fixture.invalid/uat?options=endpoint%3Dother','not-a-url'])assert.throws(()=>assertScope({...env,V9_MIGRATION_DATABASE_URL:url},args));
assert.equal(assertScope({...env,V9_DATABASE_URL:'postgresql://app:pw@ep-fixture-pooler.neon.tech/uat',V9_MIGRATION_DATABASE_URL:'postgresql://migrate:pw@ep-fixture.neon.tech/uat'},args),'postgresql://migrate:pw@ep-fixture.neon.tech/uat');
const db=new PGlite();
const files=approvedFiles.map(name=>({name,sql:readFileSync(new URL('../db/migrations/'+name,import.meta.url),'utf8')}));
try{
 await db.exec(`CREATE SCHEMA v9;CREATE ROLE v9_app;
 CREATE TABLE v9.schema_migrations(name text PRIMARY KEY,checksum text);
 CREATE TABLE v9.organizations(id uuid PRIMARY KEY);
 CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
 CREATE TABLE v9.memberships(id uuid PRIMARY KEY);
 CREATE TABLE v9.field_tasks(id uuid PRIMARY KEY,organization_id uuid,assigned_to_user_id uuid,status text);
 CREATE TABLE v9.secretariat_documents(id uuid PRIMARY KEY);
 CREATE TABLE v9.secretariat_document_generations(id uuid PRIMARY KEY);
 CREATE TABLE v9.secretariat_meetings(id uuid PRIMARY KEY,organization_id uuid,status text,meeting_date date,time_label text,location text,title text);`);
 // Failure in final migration must roll back every prior table, function,
 // trigger and ledger write created by this batch.
 const broken=files.map((file,i)=>i===5?{...file,sql:file.sql+'\nSELECT 1/0;'}:file);
 await assert.rejects(db.exec(migrationBlock(broken)),/division by zero/);
 assert.equal((await db.query("SELECT to_regclass('v9.task_notification_reads') AS table_name")).rows[0].table_name,null);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.schema_migrations')).rows[0].n,0);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE tgname='task_email_event'")).rows[0].n,0);
 const queries=[];
 function connect(){
  const sql=async(strings,...params)=>{const text=strings.reduce((a,b,i)=>a+(i?'$'+i:'')+b,'');queries.push(text);return(await db.query(text,params)).rows;};
  sql.query=async text=>{queries.push(text);return db.exec(text);};return sql;
 }
 let result=await runApprovedMigration({env,args,connect,log:()=>{}});assert.equal(result.state,'committed');
 assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.schema_migrations')).rows[0].n,6);
 result=await runApprovedMigration({env,args,connect,log:()=>{}});assert.equal(result.state,'committed');
 assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.schema_migrations')).rows[0].n,6);
 await db.exec("UPDATE v9.schema_migrations SET checksum='wrong' WHERE name='0044_task_notification_reads.sql'");
 await assert.rejects(db.exec(migrationBlock(files)),/MIGRATION_HISTORY_MISMATCH/);
 // A runtime identity without schema CREATE never reaches any DDL.
 await db.exec('GRANT USAGE ON SCHEMA v9 TO v9_app;SET ROLE v9_app;');queries.length=0;
 result=await runApprovedMigration({env,args,connect,log:()=>{}});assert.equal(result.state,'blocked');
 assert.ok(queries.every(text=>text.startsWith('SELECT')));
 console.log('Approved Preview migration PASS: scope guards, minimal baseline, real six-file atomic batch, final-step rollback, idempotency/history mismatch, and runtime-role preflight refusal without DDL. PGlite only; no remote writes.');
}finally{await db.close();}
