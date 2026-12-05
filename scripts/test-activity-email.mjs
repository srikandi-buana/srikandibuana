import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const url=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const db=new PGlite();const scope={db,sent:[],fail:false};globalThis.__activityFixture=scope;
const dbUrl=url(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(s,...v)=>(await globalThis.__activityFixture.db.query(s.reduce((a,b,i)=>a+(i?'$'+i:'')+b,''),v)).rows;`);
const smtp=url(`export default {createTransport(options){if(!options.requireTLS||!options.tls.rejectUnauthorized)throw Error('TLS');return {async sendMail(m){const s=globalThis.__activityFixture;if(s.fail)throw Error('fixture');s.sent.push(m);return {accepted:[m.to],rejected:[]}},close(){}}}};`);
const config=url(`export const memberMailConfiguration=()=>({user:'sender@example.test',password:'fixture',port:465,origin:'https://portal.example.test'});`);
const settingsUrl=url(read('../src/lib/activity-email-settings.ts'));
const brandingUrl=url(read('../src/lib/email-branding.ts').replace("'@/lib/activity-email-settings'",JSON.stringify(settingsUrl)));
const templateUrl=url(read('../src/lib/activity-email-template.ts').replace("'@/lib/activity-email-settings'",JSON.stringify(settingsUrl)).replace("'@/lib/email-branding'",JSON.stringify(brandingUrl)));const template=await import(templateUrl);
const worker=await import(url(read('../src/lib/activity-email.ts').replace("import 'server-only';",'').replace("'nodemailer'",JSON.stringify(smtp)).replace("'@/lib/db'",JSON.stringify(dbUrl)).replace("'@/lib/member-activation-email'",JSON.stringify(config)).replace("'@/lib/activity-email-template'",JSON.stringify(templateUrl)).replace("'@/lib/activity-email-settings'",JSON.stringify(settingsUrl))));
try {
 await db.exec(`CREATE SCHEMA v9; CREATE ROLE v9_app;
 CREATE TABLE v9.schema_migrations(name text PRIMARY KEY,checksum text);
 CREATE TABLE v9.organizations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),status text DEFAULT 'active');
 CREATE TABLE v9.people(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),status text DEFAULT 'active');
 CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),person_id uuid,email text,status text DEFAULT 'active',email_verified_at timestamptz DEFAULT now());
 CREATE TABLE v9.memberships(person_id uuid,organization_id uuid,status text DEFAULT 'active',valid_from date,valid_until date);
 CREATE TABLE v9.field_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,assigned_to_user_id uuid,title text DEFAULT 'Tugas uji',reference_no text DEFAULT 'TSK-1',status text DEFAULT 'belum',due_date date);
 CREATE TABLE v9.secretariat_meetings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,title text DEFAULT 'Agenda uji',reference_no text DEFAULT 'RPT-1',status text DEFAULT 'scheduled',meeting_date date,time_label text,location text);
 `);
 const migration=read('../db/migrations/0048_activity_email_outbox.sql');await db.exec(migration);await db.exec(migration);await db.exec(read('../db/migrations/0049_activity_email_controls.sql'));await db.exec(read('../db/migrations/0049_activity_email_controls.sql'));
 const org=(await db.query('INSERT INTO v9.organizations DEFAULT VALUES RETURNING id')).rows[0].id;
 await db.query("INSERT INTO v9.activity_email_settings(organization_id,settings) VALUES($1,'{\"reminder_hour\":0}')",[org]);
 const other=(await db.query('INSERT INTO v9.organizations DEFAULT VALUES RETURNING id')).rows[0].id;
 const person=(await db.query('INSERT INTO v9.people DEFAULT VALUES RETURNING id')).rows[0].id;
 const user=(await db.query("INSERT INTO v9.user_accounts(person_id,email) VALUES($1,'recipient@example.test') RETURNING id",[person])).rows[0].id;
 await db.query('INSERT INTO v9.memberships(person_id,organization_id) VALUES($1,$2)',[person,org]);
 const task=(await db.query('INSERT INTO v9.field_tasks(organization_id,assigned_to_user_id) VALUES($1,$2) RETURNING id',[org,user])).rows[0].id;
 const count=async()=>Number((await db.query('SELECT count(*) FROM v9.activity_email_outbox')).rows[0].count);
 assert.equal(await count(),1);assert.equal((await worker.processActivityEmails()).accepted,1);assert.equal(scope.sent.length,1);
 await db.query('UPDATE v9.field_tasks SET title=title WHERE id=$1',[task]);assert.equal(await count(),1,'no-op no email');
 await db.query("UPDATE v9.field_tasks SET status='proses' WHERE id=$1",[task]);assert.equal(await count(),2);
 await db.exec('BEGIN');await db.query("UPDATE v9.field_tasks SET status='selesai' WHERE id=$1",[task]);await db.exec('ROLLBACK');assert.equal(await count(),2,'event atomic with source');
 scope.fail=true;await worker.processActivityEmails();assert.equal((await db.query("SELECT state FROM v9.activity_email_outbox WHERE kind='status'")).rows[0].state,'pending');
 scope.fail=false;await db.exec("UPDATE v9.activity_email_outbox SET available_at=now()");await worker.processActivityEmails();assert.equal(scope.sent.length,2);
 await db.query("UPDATE v9.field_tasks SET due_date=(now() AT TIME ZONE 'Asia/Jakarta')::date+1 WHERE id=$1",[task]);
 await worker.processActivityEmails();const n=await count();await worker.processActivityEmails();assert.equal(await count(),n,'reminders deduplicate same local day');
 await db.query('INSERT INTO v9.field_tasks(organization_id,assigned_to_user_id) VALUES($1,$2)',[other,user]);assert.equal((await worker.processActivityEmails()).skipped,1,'foreign organization not sent');
 await db.query('INSERT INTO v9.activity_email_preferences(organization_id,user_id,enabled) VALUES($1,$2,false)',[org,user]);
 await db.query("UPDATE v9.field_tasks SET status='selesai' WHERE id=$1",[task]);assert.equal((await worker.processActivityEmails()).skipped,1,'opt out');
 await db.exec('UPDATE v9.activity_email_preferences SET enabled=true');
 const meeting=(await db.query("INSERT INTO v9.secretariat_meetings(organization_id,meeting_date,location) VALUES($1,(now() AT TIME ZONE 'Asia/Jakarta')::date+5,'Sekretariat') RETURNING id",[org])).rows[0].id;
 const before=await count();assert.equal((await worker.processActivityEmails()).processed,0,'no organization-wide broadcast');
 await db.query('INSERT INTO v9.meeting_email_recipients VALUES($1,$2,$3,now())',[org,meeting,user]);assert.equal(await count(),before+1);
 assert.equal((await worker.processActivityEmails()).accepted,1);assert.ok(scope.sent.at(-1).text.includes('/app/agenda-saya'));
 await db.query("UPDATE v9.secretariat_meetings SET status='cancelled' WHERE id=$1",[meeting]);assert.equal((await worker.processActivityEmails()).accepted,1,'cancellation notification');
 await db.query('INSERT INTO v9.field_tasks(organization_id,assigned_to_user_id) VALUES($1,$2)',[org,user]);await db.query("UPDATE v9.user_accounts SET email_verified_at=NULL WHERE id=$1",[user]);assert.equal((await worker.processActivityEmails()).skipped,1,'unverified denied');
 await db.query('UPDATE v9.user_accounts SET email_verified_at=now() WHERE id=$1',[user]);
 await db.query('INSERT INTO v9.field_tasks(organization_id,assigned_to_user_id) VALUES($1,$2)',[org,user]);
 await db.exec("UPDATE v9.activity_email_outbox SET state='sending',lease_until=now()+interval '10 minutes' WHERE state='pending'");assert.equal((await worker.processActivityEmails()).processed,0,'active lease not reclaimed');
 await db.exec("UPDATE v9.activity_email_outbox SET lease_until=now()-interval '1 minute' WHERE state='sending'");assert.equal((await worker.processActivityEmails()).accepted,1,'expired lease recovered');
 // Organization master pause retains work, per-kind policies skip disallowed work.
 await db.query("UPDATE v9.activity_email_settings SET settings='{\"enabled\":false,\"reminder_hour\":0}' WHERE organization_id=$1",[org]);
 await db.query('INSERT INTO v9.field_tasks(organization_id,assigned_to_user_id) VALUES($1,$2)',[org,user]);
 assert.equal((await worker.processActivityEmails()).processed,0,'master pause retains pending');
 await db.query("UPDATE v9.activity_email_settings SET settings='{\"assigned\":false,\"reminder_hour\":0}' WHERE organization_id=$1",[org]);
 assert.equal((await worker.processActivityEmails()).skipped,1,'organization kind switch enforced');
 // Day selection is enforced by reminder generation, not only rendered in UI.
 await db.query("UPDATE v9.activity_email_settings SET settings='{\"assigned\":false,\"reminder_hour\":0,\"day_before\":false,\"day_of\":true}' WHERE organization_id=$1",[org]);
 const later=(await db.query("INSERT INTO v9.field_tasks(organization_id,assigned_to_user_id,due_date) VALUES($1,$2,(now() AT TIME ZONE 'Asia/Jakarta')::date+1) RETURNING id",[org,user])).rows[0].id;
 await worker.processActivityEmails();assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.activity_email_outbox WHERE source_id=$1 AND kind='reminder'",[later])).rows[0].n,0,'H-1 off');
 await db.query("UPDATE v9.activity_email_settings SET settings='{\"assigned\":false,\"reminder_hour\":0,\"day_before\":true,\"day_of\":false}' WHERE organization_id=$1",[org]);
 assert.equal((await worker.processActivityEmails()).accepted,1,'H-1 on');
 await db.exec(`CREATE TABLE v9.audit_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,after_state jsonb);`);
 scope.identity={organizationId:org,userId:user,roleKey:'organization_admin'};
 const sessionUrl=url(`export async function requireRoles(roles){const i=globalThis.__activityFixture.identity;if(!roles.includes(i.roleKey))throw Error('Denied');return i;}`);
 const cacheUrl=url('export function revalidatePath(){}');
const selftestUrl=url(read('../src/lib/email-selftest.ts')
 .replace("'nodemailer'",JSON.stringify(smtp))
 .replace("'@/lib/db'",JSON.stringify(dbUrl))
 .replace("'@/lib/member-activation-email'",JSON.stringify(config))
 .replace("'@/lib/activity-email-template'",JSON.stringify(templateUrl))
 .replace("'@/lib/activity-email-settings'",JSON.stringify(settingsUrl)));
 const controls=await import(url(read('../src/app/actions/email-controls.ts').replace("'@/lib/session'",JSON.stringify(sessionUrl)).replace("'@/lib/db'",JSON.stringify(dbUrl)).replace("'next/cache'",JSON.stringify(cacheUrl)).replace("'nodemailer'",JSON.stringify(smtp)).replace("'@/lib/member-activation-email'",JSON.stringify(config)).replace("'@/lib/activity-email-template'",JSON.stringify(templateUrl)).replace("'@/lib/activity-email-settings'",JSON.stringify(settingsUrl)).replace("'@/lib/email-selftest'",JSON.stringify(selftestUrl))));
 const schema=await import(settingsUrl);
 function settingsForm(revision=1){const f=new FormData();for(const [key,value]of Object.entries(schema.DEFAULT_ACTIVITY_EMAIL_SETTINGS))if(typeof value==='boolean'){if(value)f.set(key,'on');}else f.set(key,String(value));f.set('revision',String(revision));return f;}
 scope.identity.roleKey='secretary';await assert.rejects(()=>controls.saveEmailControls({},settingsForm()),/Denied/);scope.identity.roleKey='organization_admin';
 let form=settingsForm();form.set('sender_name','Custom sender');
 assert.equal((await controls.saveEmailControls({},form)).ok,true);
 assert.equal((await controls.saveEmailControls({},form)).ok,false,'stale revision cannot overwrite');
 form=settingsForm(2);form.set('primary_color','url(evil)');assert.equal((await controls.saveEmailControls({},form)).ok,false);
 form=settingsForm(2);form.set('sender_name','bad\r\nBcc: other@example.test');assert.equal((await controls.saveEmailControls({},form)).ok,false);
 await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_save CHECK(action<>'email.settings.updated') NOT VALID");
 assert.equal((await controls.saveEmailControls({},settingsForm(2))).ok,false,'audit failure rolls back settings');
 assert.equal((await db.query('SELECT revision FROM v9.activity_email_settings WHERE organization_id=$1',[org])).rows[0].revision,2);
 await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_save');
 const failed=(await db.query("INSERT INTO v9.activity_email_outbox(organization_id,user_id,source_type,source_id,kind,dedupe_key,state,attempts) VALUES($1,$2,'task',$3,'assigned','retry-fixture','failed',5) RETURNING id",[org,user,task])).rows[0].id;
 const retry=new FormData();retry.set('id',failed);retry.set('reason','Fixed configuration');retry.set('confirm','on');
 scope.identity.organizationId=other;assert.equal((await controls.retryFailedEmail({},retry)).ok,false,'cannot retry foreign tenant');scope.identity.organizationId=org;
 assert.equal((await controls.retryFailedEmail({},retry)).ok,true);assert.equal((await controls.retryFailedEmail({},retry)).ok,false,'only failed may retry');
 const sentBefore=scope.sent.length;const emailTest=await controls.sendEmailTest({},new FormData());assert.equal(emailTest.ok,true);assert.equal(scope.sent.length,sentBefore+1);assert.equal(scope.sent.at(-1).to,'recipient@example.test');assert.equal(scope.sent.at(-1).from.name,'Custom sender');
 assert.equal((await controls.sendEmailTest({},new FormData())).ok,false,'cooldown');
 await db.exec("UPDATE v9.activity_email_tests SET requested_at=now()-interval '6 minutes'");scope.fail=true;
 assert.equal((await controls.sendEmailTest({},new FormData())).ok,false);scope.fail=false;
 assert.equal((await db.query('SELECT state FROM v9.activity_email_tests')).rows[0].state,'failed');
 await db.exec('UPDATE v9.user_accounts SET email_verified_at=NULL');
 assert.equal((await controls.sendEmailTest({},new FormData())).ok,false,'test only own verified account');
 // Endpoint authorization is independent from browser sessions and never trusts a query secret.
 const cronMock=url('export async function processActivityEmails(){return {processed:0,accepted:0,skipped:0}}');
 const route=await import(url(read('../src/app/api/cron/activity-email/route.ts').replace("'@/lib/activity-email'",JSON.stringify(cronMock))));
 const previousSecret=process.env.CRON_SECRET;
 try {
  delete process.env.CRON_SECRET;
  assert.equal((await route.GET(new Request('https://example.test/api/cron/activity-email'))).status,401);
  process.env.CRON_SECRET='fixture-cron-secret-with-at-least-32-characters';
  assert.equal((await route.GET(new Request('https://example.test/api/cron/activity-email?secret='+process.env.CRON_SECRET))).status,401);
  assert.equal((await route.GET(new Request('https://example.test/api/cron/activity-email',{headers:{authorization:'Bearer wrong'}}))).status,401);
  const response=await route.GET(new Request('https://example.test/api/cron/activity-email',{headers:{authorization:'Bearer '+process.env.CRON_SECRET}}));
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 }finally{if(previousSecret===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=previousSecret;}
 const message=template.activityEmailMessage({kind:'assigned',title:'<script> & "Uji"',reference:'TSK-1',status:'belum',date:'2026-11-30',origin:'https://portal.example.test'});
 for(const kind of ['assigned','status','agenda','reminder']){
  const branded=template.activityEmailMessage({kind,title:'Uji',reference:'TEST',status:'belum',date:null,origin:'https://portal.example.test',settings:{sender_name:'Pengirim khusus'}});
  assert.ok(branded.html.includes('https://portal.example.test/brand/mark.png'));assert.ok(branded.html.includes('Kelompok Wanita Tani Srikandi Buana'));assert.ok(branded.subject.endsWith('Srikandi Buana'));assert.ok(branded.text.includes('Website: https://portal.example.test'));
 }
 assert.ok(!message.html.includes('<script>'));assert.ok(message.html.includes('&lt;script&gt;'));assert.ok(message.text.includes('/app/preferensi-email'));
 mkdirSync('.cache/email-preview',{recursive:true});writeFileSync('.cache/email-preview/activity.html',template.activityEmailMessage({kind:'assigned',title:'Koordinasi pendataan anggota dan persiapan kegiatan',reference:'TSK-2026-00128',status:'Belum dikerjakan',date:'2026-12-01',origin:'https://srikandibuana.vercel.app'}).html);
 console.log('Activity email PASS: real migration/triggers + worker SQL; transactional event rollback, retry, lease recovery, dedupe, tenant/verified/preference guards, explicit agenda recipients, cancellation, escaped HTML, admin role/tenant guards, revision conflict/audit rollback, test cooldown/own verified account, failed-only audited retry. SMTP mocked; no email sent.');
}finally{delete globalThis.__activityFixture;await db.close();}
