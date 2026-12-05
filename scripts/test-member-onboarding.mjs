import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
const read = path=>readFileSync(new URL(path,import.meta.url),'utf8');
const digest = token=>createHash('sha256').update(token).digest('hex');
const db=new PGlite();
function query(path,fn,context,index=0) {
  const source=read(path).split(`export async function ${fn}(`)[1];assert.ok(source,fn);
  const matches=[...source.matchAll(/await sql`([\s\S]*?)`/g)];assert.ok(matches[index],fn);
  const params=[];const text=matches[index][1].replace(/\$\{([^}]+)\}/g,(_,key)=>{assert.ok(Object.hasOwn(context,key),key);params.push(context[key]);return `$${params.length}`;});
  return db.query(text,params);
}
const pwCompiled=ts.transpileModule(read('../src/lib/password.ts').replace('import "server-only";',''),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {hashPassword,verifyPassword}=await import(`data:text/javascript;base64,${Buffer.from(pwCompiled).toString('base64')}`);
const passwordHash=await hashPassword('KataSandi-Uji-2026!');assert.ok(await verifyPassword('KataSandi-Uji-2026!',passwordHash));assert.equal(await verifyPassword('salah',passwordHash),false);
let n=0,org,other,user;
async function member(status='active') {
 const email=`member${++n}@example.test`;
 const person=(await db.query("INSERT INTO v9.people(full_name,email,email_verified_at) VALUES($1,$2,now()) RETURNING id::text",['Anggota Uji '+n,email])).rows[0].id;
 const id=(await db.query('INSERT INTO v9.memberships(organization_id,person_id,status) VALUES($1,$2,$3) RETURNING id::text',[org,person,status])).rows[0].id;
 return {id,person,email};
}
async function invite(m,token,overrides={}) {
 const result=await query('../src/app/actions/member-onboarding.ts','inviteMemberPortal',{'identity.organizationId':org,'identity.userId':user,membershipId:m.id,tokenHash:digest(token),...overrides});
 if (result.rows.length) await db.query("UPDATE v9.member_portal_invitations SET smtp_accepted_at=now() WHERE membership_id=$1 AND consumed_at IS NULL AND revoked_at IS NULL",[m.id]);
 return result;
}
function activate(token) {return query('../src/app/actions/member-onboarding.ts','activateMemberPortal',{tokenHash:digest(token),passwordHash},1);}
try {
 await db.exec("CREATE ROLE v9_app");
 await db.exec(read('../db/migrations/0001_v9_identity_and_membership.sql'));
 await db.exec(read('../db/migrations/0002_membership_interest_context.sql'));
 await db.exec(read('../db/migrations/0004_membership_interest_org_scope.sql'));
 await db.exec(read('../db/migrations/0046_member_portal_invitations.sql'));
 await db.exec(read('../db/migrations/0047_member_invitation_email_delivery.sql'));
 await db.exec(read('../db/migrations/0052_membership_interest_email.sql'));
 await db.exec(read('../db/migrations/0053_people_email_verification.sql'));
 await db.exec(read('../db/migrations/0054_member_pending_assignment.sql'));
 org=(await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
 other=(await db.query("INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('other','Other','Other') RETURNING id")).rows[0].id;
 user=(await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('staff@example.test',$1,'active') RETURNING id",[passwordHash])).rows[0].id;
 const m=await member();const token=randomBytes(32).toString('hex');
 assert.equal((await invite(m,token,{'identity.organizationId':other})).rows.length,0,'Tenant guard');
 assert.equal((await invite(await member('pending'),randomBytes(32).toString('hex'))).rows.length,0,'Pending member cannot get account');
 assert.equal((await invite(m,token)).rows.length,1);
 const row=(await db.query('SELECT * FROM v9.member_portal_invitations WHERE membership_id=$1',[m.id])).rows[0];
 assert.equal(row.token_hash,digest(token));assert.ok(!JSON.stringify(row).includes(token),'Only hash stored');
 await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_invitation CHECK(action <> 'member.portal.invited') NOT VALID");
 await assert.rejects(invite(m,randomBytes(32).toString('hex')),/reject_invitation/);
 assert.equal((await db.query('SELECT revoked_at FROM v9.member_portal_invitations WHERE token_hash=$1',[digest(token)])).rows[0].revoked_at,null,'Failed rotation preserves original invitation');
 await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_invitation');
 const replacement=randomBytes(32).toString('hex');assert.equal((await invite(m,replacement)).rows.length,1,'Rotation succeeds atomically');
 assert.equal((await activate(token)).rows.length,0,'Rotated token denied');
 assert.equal((await activate(replacement)).rows.length,1,'Activation creates account/role and consumes invite');
 assert.equal((await activate(replacement)).rows.length,0,'One-time capability');
 const account=(await db.query('SELECT * FROM v9.user_accounts WHERE person_id=$1',[m.person])).rows[0];
 assert.equal(account.email,m.email);assert.equal(account.status,'active');assert.ok(account.email_verified_at);assert.equal(account.must_change_password,false);assert.equal(account.password_hash,passwordHash);
 const roles=(await db.query('SELECT role_key,scope_kind FROM v9.role_assignments WHERE user_id=$1',[account.id])).rows;assert.deepEqual(roles,[{role_key:'member',scope_kind:'self'}]);
 // Penambahan pengurus via email: payload penugasan + SK pada undangan → aktif otomatis saat aktivasi.
 const officer=await member(),officerToken=randomBytes(32).toString('hex');
 await invite(officer,officerToken);
 await db.query("UPDATE v9.member_portal_invitations SET pending_assignment=jsonb_build_object('role_key','chair','scope_kind','organization','valid_from','2026-01-01','valid_until','2027-12-31','sk_nomor','01/SK-KWT/I/2026','sk_tanggal','2026-01-01') WHERE membership_id=$1 AND consumed_at IS NULL AND revoked_at IS NULL",[officer.id]);
 assert.equal((await activate(officerToken)).rows.length,1,'Officer activation succeeds');
 const officerAccount=(await db.query('SELECT id FROM v9.user_accounts WHERE person_id=$1',[officer.person])).rows[0].id;
 const officerRoles=(await db.query("SELECT role_key,scope_kind,conditions->>'sk_nomor' AS sk FROM v9.role_assignments WHERE user_id=$1 ORDER BY role_key",[officerAccount])).rows;
 assert.deepEqual(officerRoles,[{role_key:'chair',scope_kind:'organization',sk:'01/SK-KWT/I/2026'},{role_key:'member',scope_kind:'self',sk:null}],'SK role materialized with SK conditions at activation');
 assert.equal((await invite(m,randomBytes(32).toString('hex'))).rows.length,0,'Cannot overwrite an existing account');
 const expiry=await member(),expired=randomBytes(32).toString('hex');await invite(expiry,expired);
 await db.query("UPDATE v9.member_portal_invitations SET created_at=now()-interval '3 days',expires_at=now()-interval '1 day' WHERE membership_id=$1",[expiry.id]);
 assert.equal((await activate(expired)).rows.length,0,'Expired token denied');
 const inactive=await member(),inactiveToken=randomBytes(32).toString('hex');await invite(inactive,inactiveToken);await db.query("UPDATE v9.memberships SET status='inactive' WHERE id=$1",[inactive.id]);assert.equal((await activate(inactiveToken)).rows.length,0,'Membership rechecked during activation');
 const rollback=await member(),rollbackToken=randomBytes(32).toString('hex');await invite(rollback,rollbackToken);
 await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_activation CHECK(action <> 'member.portal.activated') NOT VALID");
 await assert.rejects(activate(rollbackToken),/reject_activation/);
 assert.equal((await db.query('SELECT count(*)::int AS count FROM v9.user_accounts WHERE person_id=$1',[rollback.person])).rows[0].count,0);
 assert.equal((await db.query('SELECT consumed_at FROM v9.member_portal_invitations WHERE membership_id=$1',[rollback.id])).rows[0].consumed_at,null);
 await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_activation');assert.equal((await activate(rollbackToken)).rows.length,1);

 const joinContext={ratePhone:'628123456789',rateName:'pendaftar uji',nama:'Pendaftar Uji',telepon:'08123456789',alamat:'Desa Uji RT 1',kegiatan:'pertanian',pengalaman:'baru',catatan:'',email:'pendaftar@example.test',verificationHash:digest(randomBytes(32).toString('hex')),CONSENT_VERSION:'test'};
 const join=()=>query('../src/app/actions/forms.ts','submitJoinInterest',joinContext);
 assert.ok((await join()).rows[0].reference_no);assert.equal((await join()).rows[0].rate_limited,true);
 await db.query("INSERT INTO v9.system_settings(organization_id,setting_key,setting_value,visibility) VALUES($1,'public_site','{\"features\":{\"membershipInterest\":false}}','public')",[org]);
 assert.equal((await join()).rows.length,0,'Disabled public feature enforced on server');
 // A matching name/phone belonging only to another organization must not silently link identities.
 const foreign=(await db.query("INSERT INTO v9.people(full_name,phone) VALUES('Pendaftar Uji','08123456789') RETURNING id")).rows[0].id;
 await db.query("INSERT INTO v9.memberships(organization_id,person_id,status) VALUES($1,$2,'active')",[other,foreign]);
 const interest=(await db.query('SELECT id FROM v9.membership_interests LIMIT 1')).rows[0].id;
 const decisionContext={'identity.organizationId':org,'identity.userId':user,id:interest,decision:'approved',reviewNote:'Email sudah diverifikasi'};
 const blockedReview=await query('../src/app/actions/membership.ts','decideMembershipInterest',decisionContext,1);
 assert.equal(blockedReview.rows.length,0,'Unverified email cannot enter membership review decision');
 await db.query('UPDATE v9.membership_interests SET email_verified_at=now() WHERE id=$1',[interest]);
 const review=await query('../src/app/actions/membership.ts','decideMembershipInterest',decisionContext,1);
 const accepted=(await db.query('SELECT person_id,status FROM v9.memberships WHERE id=$1',[review.rows[0].membership_id])).rows[0];assert.notEqual(accepted.person_id,foreign);assert.equal(accepted.status,'pending');
 const personRow=(await db.query('SELECT email,email_verified_at FROM v9.people WHERE id=$1',[accepted.person_id])).rows[0];assert.equal(personRow.email,'pendaftar@example.test','Email pendaftaran dibawa ke people');assert.ok(personRow.email_verified_at,'Verifikasi email calon anggota dibawa ke profil orang');
 const audit=JSON.stringify((await db.query("SELECT after_state FROM v9.audit_events WHERE action LIKE 'member.portal.%'")).rows);
 assert.ok(!audit.includes(token)&&!audit.includes(passwordHash));
 console.log('Member onboarding PASS: identity/invitation migrations 0046–0053, tenant guard, rotation, hash-only tokens, expiry/replay, active membership recheck, scrypt password, member-only role, atomic audit rollback, registration email carried to people without staff input, rate limit/feature gate and tenant-safe review.');
} finally {await db.close();}
