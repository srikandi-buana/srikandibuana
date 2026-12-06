// Explicit one-off UAT operation. NOT wired to prebuild or normal deployment.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {neon} from '@neondatabase/serverless';

export const approvedFiles=[
 '0044_task_notification_reads.sql','0045_secretariat_document_endorsements.sql',
 '0046_member_portal_invitations.sql','0047_member_invitation_email_delivery.sql',
 '0048_activity_email_outbox.sql','0049_activity_email_controls.sql',
];
const featureTables=['task_notification_reads','secretariat_document_endorsements','member_portal_invitations','activity_email_outbox','meeting_email_recipients','activity_email_preferences','activity_email_settings','activity_email_tests'];
const dependencies=['schema_migrations','organizations','user_accounts','field_tasks','memberships','secretariat_documents','secretariat_document_generations','secretariat_meetings'];
const prefix='[approved-preview-migration]';
export function assertScope(env,args){
 if(env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!=='arena/63969216-srikandi-buana'||env.VERCEL_PROJECT_ID!=='prj_MfuJUUQQo4nlDtgOnUimyulsoPgN'||args.length!==1||args[0]!=='--apply-approved-0044-0049')throw Error('SCOPE_DENIED');
 const connection=env.V9_DATABASE_URL?.trim()||'';
 let url;try{url=new URL(connection);}catch{throw Error('CONFIG_INVALID');}
 if(!['postgres:','postgresql:'].includes(url.protocol)||!url.hostname||!url.username||!url.pathname.replace('/',''))throw Error('CONFIG_INVALID');
 const migration=env.V9_MIGRATION_DATABASE_URL?.trim();
 if(migration){
  let candidate;try{candidate=new URL(migration);}catch{throw Error('MIGRATION_CONFIG_INVALID');}
  const host=value=>value.hostname.toLowerCase().replace(/-pooler(?=\.)/,'');
  // Different role and pooled/unpooled host spelling are allowed, not another
  // database/endpoint or endpoint override via connection options.
  if(!['postgres:','postgresql:'].includes(candidate.protocol)||!candidate.username||host(candidate)!==host(url)||candidate.port!==url.port||candidate.pathname!==url.pathname||candidate.searchParams.get('options')!==url.searchParams.get('options'))throw Error('MIGRATION_TARGET_MISMATCH');
  return migration;
 }
 return connection;
}
export function migrationBlock(files){
 const steps=files.map(({name,sql},i)=>{
  if(name!==approvedFiles[i])throw Error('FILE_SET_MISMATCH');
  const marker=sql.match(/VALUES\s*\(\s*'([^']+)'\s*,\s*'([^']+)'/i);
  if(!marker||marker[1]!==name||sql.includes('$approved_batch$')||sql.includes(`$file_${i}$`))throw Error('MIGRATION_FORMAT_INVALID');
  const checksum=marker[2];if(!/^[a-zA-Z0-9:_-]+$/.test(checksum))throw Error('CHECKSUM_INVALID');
  return `IF EXISTS(SELECT 1 FROM v9.schema_migrations WHERE name='${name}' AND checksum IS DISTINCT FROM '${checksum}') THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='MIGRATION_HISTORY_MISMATCH'; END IF;
  IF NOT EXISTS(SELECT 1 FROM v9.schema_migrations WHERE name='${name}') THEN
    EXECUTE $file_${i}$${sql}$file_${i}$;
  END IF;`;
 });
 if(files.length!==approvedFiles.length)throw Error('FILE_SET_MISMATCH');
 return `DO $approved_batch$ BEGIN
 PERFORM set_config('lock_timeout','5s',true);
 PERFORM set_config('statement_timeout','60s',true);
 IF NOT pg_try_advisory_xact_lock(63969216,4449) THEN RAISE EXCEPTION 'MIGRATION_BUSY'; END IF;
 ${steps.join('\n')}
 IF EXISTS(SELECT 1 FROM unnest(ARRAY[${featureTables.map(t=>`'${t}'`).join(',')}]) AS expected(name) WHERE to_regclass('v9.'||expected.name) IS NULL) THEN RAISE EXCEPTION 'FEATURE_TABLE_MISSING'; END IF;
 END $approved_batch$;`;
}
export async function runApprovedMigration({env=process.env,args=process.argv.slice(2),connect=neon,log=(...args)=>console.log(prefix,...args)}={}){
 // Scope checked before loading any connection. Never fall back to legacy,
 // Production, integration-owner or other database environment variables.
 const connection=assertScope(env,args);
 const sql=connect(connection);
 const schema=await sql`SELECT has_schema_privilege(current_user,'v9','USAGE') AS can_use,has_schema_privilege(current_user,'v9','CREATE') AS can_create`;
 const rows=await sql`SELECT c.relname AS name,has_table_privilege(current_user,c.oid,'SELECT') AS can_select,has_table_privilege(current_user,c.oid,'INSERT') AS can_insert,has_table_privilege(current_user,c.oid,'REFERENCES') AS can_reference,has_table_privilege(current_user,c.oid,'TRIGGER') AS can_trigger FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='v9' AND c.relname=ANY(${dependencies}::text[])`;
 const role=await sql`SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='v9_app') AS runtime_role_exists`;
 const missingDependencies=dependencies.filter(name=>!rows.some(row=>row.name===name));
 const ledger=rows.find(row=>row.name==='schema_migrations');
 const preflight={canUseSchema:schema[0]?.can_use===true,canCreateInSchema:schema[0]?.can_create===true,canReadLedger:ledger?.can_select===true,canWriteLedger:ledger?.can_insert===true,runtimeRoleExists:role[0]?.runtime_role_exists===true,missingDependencies};
 log('PREFLIGHT',JSON.stringify(preflight));
 if(!preflight.canUseSchema||!preflight.canCreateInSchema||!preflight.canReadLedger||!preflight.canWriteLedger||!preflight.runtimeRoleExists||missingDependencies.length){log('BLOCKED','MIGRATION_PRIVILEGES_OR_BASELINE_REQUIRED (no DDL attempted)');return {state:'blocked'};}
 const files=approvedFiles.map(name=>({name,sql:readFileSync(new URL('../db/migrations/'+name,import.meta.url),'utf8')}));
 // One DO statement is one implicit PostgreSQL transaction. Any exception
 // rolls back DDL, migration records, functions and triggers for this batch.
 await sql.query(migrationBlock(files));
 log('COMMITTED',JSON.stringify({files:approvedFiles}));
 return {state:'committed'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const result=await runApprovedMigration();if(result.state==='blocked')process.exitCode=1;}
 catch(error){const code=typeof error?.code==='string'&&/^[A-Z0-9]{5}$/.test(error.code)?error.code:'REFUSED_OR_FAILED';console.error(prefix,'NOT_CONFIRMED',code);process.exitCode=1;}
}
