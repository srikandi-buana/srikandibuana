import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const moduleUrl=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const db=new PGlite();
const scope={db,queries:0,sent:[],options:[],closed:0,mode:'accepted',identity:null};
globalThis.__memberEmailFixture=scope;
const mailMock=moduleUrl(`export default {createTransport(options){const s=globalThis.__memberEmailFixture;s.options.push(options);return {async sendMail(message){s.sent.push(message);if(s.mode==='throw')throw Error('Simulated transport failure');return {accepted:s.mode==='accepted'?[message.to]:[],rejected:s.mode==='rejected'?[message.to]:[]};},close(){s.closed++;}};}};`);
const settingsUrl=moduleUrl(read('../src/lib/activity-email-settings.ts'));
const brandingUrl=moduleUrl(read('../src/lib/email-branding.ts').replace("'@/lib/activity-email-settings'",JSON.stringify(settingsUrl)));
const mailUrl=moduleUrl(read('../src/lib/member-activation-email.ts').replace("import 'server-only';",'').replace("'nodemailer'",JSON.stringify(mailMock)).replace("'@/lib/email-branding'",JSON.stringify(brandingUrl)));
const registrationUrl=moduleUrl(read('../src/lib/member-registration-email.ts').replace("import 'server-only';",'').replace("'nodemailer'",JSON.stringify(mailMock)).replace("'@/lib/email-branding'",JSON.stringify(brandingUrl)).replace("'@/lib/member-activation-email'",JSON.stringify(mailUrl)));
const mail=await import(mailUrl);
const dbUrl=moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__memberEmailFixture;s.queries++;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl=moduleUrl(`export async function requireIdentity(permission){if(permission!=='membership:activate')throw Error('Wrong permission');return globalThis.__memberEmailFixture.identity;}`);
const passwordUrl=moduleUrl(`export async function hashPassword(password){if(password.length<12)throw Error('Too short');return 'fixture-password-hash-not-real';}`);
const cacheUrl=moduleUrl('export function revalidatePath(){}');
const actionUrl=moduleUrl(read('../src/app/actions/member-onboarding.ts')
 .replace("'next/cache'",JSON.stringify(cacheUrl)).replace("'@/lib/db'",JSON.stringify(dbUrl)).replace("'@/lib/session'",JSON.stringify(sessionUrl)).replace("'@/lib/password'",JSON.stringify(passwordUrl)).replace("'@/lib/member-activation-email'",JSON.stringify(mailUrl)).replace("'@/lib/member-registration-email'",JSON.stringify(registrationUrl)));
const actions=await import(actionUrl);
const navUrl=moduleUrl(`export function redirect(url){throw Object.assign(new Error('NEXT_REDIRECT'),{digest:'NEXT_REDIRECT;'+url});}`);
const sessionUrl2=moduleUrl(`export async function requireIdentity(){return globalThis.__memberEmailFixture.identity;}
export function can(identity,permission){if(permission!=='organization:tasks:write')throw Error('Wrong power');return true;}`);
const governanceUrl=moduleUrl(`export const ASSIGNMENT_ROLE_KEYS=['chair','secretary','treasurer','field_coordinator','member'];`);
const mgmtUrl=moduleUrl(read('../src/app/actions/management-assignments.ts')
 .replace('"next/cache"',JSON.stringify(cacheUrl)).replace('"next/navigation"',JSON.stringify(navUrl))
 .replace('"@/lib/db"',JSON.stringify(dbUrl)).replace('"@/lib/session"',JSON.stringify(sessionUrl2))
 .replace('"@/lib/governance"',JSON.stringify(governanceUrl)).replace('"@/lib/member-activation-email"',JSON.stringify(mailUrl)));
const mgmt=await import(mgmtUrl);
const configFixture={GMAIL_USER:'sender@example.test',GMAIL_APP_PASSWORD:'test-only-app-password',MEMBER_ACTIVATION_ORIGIN:'https://portal.example.test'};
assert.equal(mail.memberMailConfiguration(configFixture).port,465);
assert.equal(mail.memberMailConfiguration({...configFixture,SMTP_PORT:'587'}).port,587);
assert.equal(mail.memberMailConfiguration({...configFixture,GMAIL_APP_PASSWORD:'abcd efgh ijkl mnop'}).password,'abcdefghijklmnop');
for(const changes of [{GMAIL_APP_PASSWORD:''},{GMAIL_USER:'bad\nemail@example.test'},{MEMBER_ACTIVATION_ORIGIN:''},{MEMBER_ACTIVATION_ORIGIN:'http://portal.example.test'},{MEMBER_ACTIVATION_ORIGIN:'https://evil:secret@portal.example.test'},{MEMBER_ACTIVATION_ORIGIN:'https://portal.example.test/path'},{SMTP_PORT:'25'}]) assert.throws(()=>mail.memberMailConfiguration({...configFixture,...changes}));
assert.throws(()=>mail.memberActivationMessage('bad\r\n@example.test','0'.repeat(64),'https://portal.example.test'));
const brandedActivation=mail.memberActivationMessage('recipient@example.test','0'.repeat(64),'https://portal.example.test');
assert.ok(brandedActivation.html.includes('https://portal.example.test/brand/mark.png'));assert.ok(brandedActivation.html.includes('Kelompok Wanita Tani Srikandi Buana'));assert.ok(brandedActivation.text.includes('Perempuan tani. Penggerak kemandirian.'));assert.ok(!brandedActivation.html.includes('preferensi-email'),'Security email has no activity unsubscribe');
assert.throws(()=>mail.memberActivationMessage('recipient@example.test','0'.repeat(64),'https://evil:password@example.test'));

let org,staff,index=0;
const envNames=['GMAIL_USER','GMAIL_APP_PASSWORD','SMTP_USER','SMTP_PASSWORD','SMTP_PASS','EMAIL_USER','EMAIL_PASS','SMTP_PORT','MEMBER_ACTIVATION_ORIGIN'];
const saved=Object.fromEntries(envNames.map(k=>[k,process.env[k]]));
async function member(){const email=`recipient${++index}@example.test`;const person=(await db.query("INSERT INTO v9.people(full_name,email,email_verified_at) VALUES('Anggota Uji Email',$1,now()) RETURNING id",[email])).rows[0].id;const id=(await db.query("INSERT INTO v9.memberships(organization_id,person_id,status) VALUES($1,$2,'active') RETURNING id",[org,person])).rows[0].id;return {id,person,email};}
function invitationForm(m,delivery='email'){const f=new FormData();f.set('membership_id',m.id);f.set('email',m.email);f.set('verified','yes');f.set('delivery',delivery);return f;}
function activationForm(token){const f=new FormData();f.set('token',token);f.set('password','Test-Password-2026!');f.set('confirmation','Test-Password-2026!');return f;}
const tokenFrom=message=>message.text.match(/\/aktivasi-anggota\/([a-f0-9]{64})/)[1];
try{
 for(const k of envNames)delete process.env[k];Object.assign(process.env,configFixture);
 await db.exec('CREATE ROLE v9_app');
 for(const name of ['0001_v9_identity_and_membership.sql','0002_membership_interest_context.sql','0004_membership_interest_org_scope.sql','0046_member_portal_invitations.sql','0047_member_invitation_email_delivery.sql','0052_membership_interest_email.sql','0053_people_email_verification.sql','0054_member_pending_assignment.sql'])await db.exec(read('../db/migrations/'+name));
 org=(await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
 staff=(await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('staff@example.test','fixture','active') RETURNING id")).rows[0].id;
 scope.identity={organizationId:org,userId:staff,roleKey:'secretary'};
 const m=await member();
 delete process.env.GMAIL_APP_PASSWORD;let before=scope.queries;
 assert.equal((await actions.inviteMemberPortal({},invitationForm(m))).ok,false);assert.equal(scope.queries,before,'Missing config must not revoke old invitations or touch DB');
 process.env.GMAIL_APP_PASSWORD=configFixture.GMAIL_APP_PASSWORD;
 const result=await actions.inviteMemberPortal({},invitationForm(m));assert.equal(result.ok,true);assert.equal(result.path,undefined,'Email capability not exposed in action result');
 assert.equal(scope.sent.length,1);const sent=scope.sent[0],token=tokenFrom(sent);
 assert.equal(sent.to,m.email);assert.equal(sent.from.address,configFixture.GMAIL_USER);assert.ok(sent.text.includes('https://portal.example.test/aktivasi-anggota/'));assert.ok(sent.html.includes(token));assert.ok(!JSON.stringify(sent).includes(configFixture.GMAIL_APP_PASSWORD));
 const options=scope.options[0];assert.equal(options.host,'smtp.gmail.com');assert.equal(options.secure,true);assert.equal(options.tls.rejectUnauthorized,true);assert.equal(options.requireTLS,true);assert.equal(options.debug,false);assert.equal(scope.closed,1);
 const receipt=(await db.query('SELECT * FROM v9.member_portal_invitations WHERE membership_id=$1',[m.id])).rows[0];assert.equal(receipt.delivery_method,'email');assert.ok(receipt.smtp_accepted_at);assert.ok(!JSON.stringify(receipt).includes(token));
 assert.equal((await actions.activateMemberPortal({},activationForm(token))).ok,true);
 const audit=(await db.query("SELECT after_state FROM v9.audit_events WHERE action='member.portal.activated' ORDER BY occurred_at DESC LIMIT 1")).rows[0].after_state;assert.equal(audit.verification_method,'email_link');
 assert.equal((await actions.activateMemberPortal({},activationForm(token))).ok,false,'No replay');
 for(const mode of ['rejected','throw']){
  scope.mode=mode;const target=await member();const state=await actions.inviteMemberPortal({},invitationForm(target));assert.equal(state.ok,false);assert.equal(state.path,undefined);
  const rejectedToken=tokenFrom(scope.sent.at(-1));assert.equal((await actions.activateMemberPortal({},activationForm(rejectedToken))).ok,false,'Failed SMTP capability blocked');
  assert.ok((await db.query('SELECT revoked_at FROM v9.member_portal_invitations WHERE membership_id=$1',[target.id])).rows[0].revoked_at);
 }
 scope.mode='accepted';const rollback=await member();
 await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_email_mark CHECK(action <> 'member.portal.email_accepted') NOT VALID");
 const failedMark=await actions.inviteMemberPortal({},invitationForm(rollback));assert.equal(failedMark.ok,false);
 assert.equal((await actions.activateMemberPortal({},activationForm(tokenFrom(scope.sent.at(-1))))).ok,false,'SMTP alone cannot activate until database delivery mark/audit commits');
 assert.equal((await db.query('SELECT smtp_accepted_at FROM v9.member_portal_invitations WHERE membership_id=$1',[rollback.id])).rows[0].smtp_accepted_at,null);
 await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_email_mark');
 const manual=await member();const form=invitationForm(manual,'manual');before=scope.sent.length;
 const manualResult=await actions.inviteMemberPortal({},form);assert.equal(manualResult.ok,true,'delivery field ignored — invite always via verified registration email');assert.equal(manualResult.path,undefined,'Token never returned to staff');assert.equal(scope.sent.length,before+1,'Invite always sends via SMTP');
 // —— Kirim ulang tautan aktivasi pengurus (management-assignments) ——
 const inviteForm=id=>{const f=new FormData();f.set('invitation_id',id);return f;};
 const runResend=async id=>{try{await mgmt.kirimUlangAktivasiPengurus(inviteForm(id));return 'tanpa-redirect';}catch(e){return e.digest;}};
 const undanganUji=JSON.stringify({role_key:'chair',scope_kind:'organization',scope_unit_id:'',valid_from:'2026-12-01',valid_until:'',sk_nomor:'01/SK-UJI',sk_tanggal:'2026-12-01',catatan:''});
 const mkInvite=async()=>{const m=await member();const row=(await db.query(`INSERT INTO v9.member_portal_invitations(organization_id,membership_id,email,token_hash,created_by,delivery_method,pending_assignment) VALUES($1,$2,$3,$4,$5,'email',$6::jsonb) RETURNING id`,[org,m.id,m.email,'1'.repeat(64),staff,undanganUji])).rows[0];return row.id;};
 const invA=await mkInvite();
 scope.mode='accepted';
 assert.equal(await runResend(invA),'NEXT_REDIRECT;/app/pengurus/penugasan?result=activation-sent','kirim ulang berhasil → activation-sent');
 const tokenA=tokenFrom(scope.sent.at(-1));
 const recA=(await db.query('SELECT token_hash, smtp_accepted_at FROM v9.member_portal_invitations WHERE id=$1',[invA])).rows[0];
 assert.notEqual(recA.token_hash,'1'.repeat(64),'token dirotasi ke tautan baru');
 assert.ok(recA.smtp_accepted_at,'SMTP mengonfirmasi → penanda terkirim tercatat');
 assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='officer.activation_resent'")).rows[0].n,1,'audit kirim ulang tercatat');
 assert.equal((await actions.activateMemberPortal({},activationForm(tokenA))).ok,true,'tautan hasil kirim ulang benar-benar berfungsi');
 assert.equal(await runResend(invA),'NEXT_REDIRECT;/app/pengurus/penugasan?result=stale','undangan yang sudah dipakai ditolak');
 const invB=await mkInvite();
 scope.mode='throw';
 assert.equal(await runResend(invB),'NEXT_REDIRECT;/app/pengurus/penugasan?result=activation-failed','SMTP gagal → activation-failed');
 const recB=(await db.query('SELECT token_hash, smtp_accepted_at, revoked_at FROM v9.member_portal_invitations WHERE id=$1',[invB])).rows[0];
 assert.equal(recB.smtp_accepted_at,null,'tidak ada klaim terkirim saat gagal');
 assert.equal(recB.revoked_at,null,'undangan tetap terbuka untuk dicoba ulang');
 scope.mode='accepted';
 assert.equal(await runResend(invB),'NEXT_REDIRECT;/app/pengurus/penugasan?result=activation-sent','pulih: kirim ulang setelah gagal berhasil');
 assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='officer.activation_resent'")).rows[0].n,3,'tiga peristiwa audit (sukses, gagal, sukses ulang)');
 const runRevoke=async id=>{try{await mgmt.batalkanUndanganPengurus(inviteForm(id));return 'tanpa-redirect';}catch(e){return e.digest;}};
 const invC=await mkInvite();
 assert.equal(await runRevoke(invC),'NEXT_REDIRECT;/app/pengurus/penugasan?result=invitation-revoked','batalkan undangan → invitation-revoked');
 const recC=(await db.query('SELECT (revoked_at IS NOT NULL) AS batal FROM v9.member_portal_invitations WHERE id=$1',[invC])).rows[0];
 assert.equal(recC.batal,true,'undangan ditandai dibatalkan');
 assert.equal(await runRevoke(invC),'NEXT_REDIRECT;/app/pengurus/penugasan?result=stale','pembatalan ulang ditolak');
 assert.equal(await runResend(invC),'NEXT_REDIRECT;/app/pengurus/penugasan?result=stale','kirim ulang setelah batal ditolak');
 assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='officer.invitation_revoked'")).rows[0].n,1,'audit pembatalan tercatat');
 const secrets=JSON.stringify((await db.query('SELECT after_state FROM v9.audit_events')).rows);assert.ok(!secrets.includes(token));assert.ok(!secrets.includes(configFixture.GMAIL_APP_PASSWORD));
 console.log('Member email PASS: actual server actions and PostgreSQL, mocked SMTP acceptance/rejection/timeout boundary, TLS config, trusted origin, no token exposure, email-link verification, one-use, pending-delivery denial, audit rollback, explicit manual fallback, activation resend (rotation, honest failure, retry). No real email sent.');
}finally{for(const[k,v]of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}delete globalThis.__memberEmailFixture;await db.close();}
