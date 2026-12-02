import nodemailer from 'nodemailer';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {memberMailConfiguration} from '@/lib/member-activation-email';
import {activityEmailMessage} from '@/lib/activity-email-template';
import {normalizeActivityEmailSettings} from '@/lib/activity-email-settings';

export type EmailSelfTestResult={ok:boolean;message:string};

/**
 * Real end-to-end send to the given account's own verified address. Shared by
 * the Studio "Kirim surel uji" button and the protected ops route, so the two
 * paths can never drift. Raw SMTP errors and secrets never leave this module.
 */
export async function runEmailSelfTest(organizationId:string,userId:string):Promise<EmailSelfTestResult>{
 try{
  const config=memberMailConfiguration();const sql=getV9Sql();
  // To own verified active account only. Atomic upsert provides a per-admin 5-minute cooldown.
  const target=rowsFromResult<{email:string;settings:Parameters<typeof normalizeActivityEmailSettings>[0]|null}>(await sql`
   SELECT u.email,s.settings FROM v9.user_accounts u LEFT JOIN v9.activity_email_settings s ON s.organization_id=${organizationId}
   WHERE u.id=${userId} AND u.status='active' AND u.email_verified_at IS NOT NULL`)[0];
  if(!target)return {ok:false,message:'Surel uji hanya dapat dikirim ke alamat akun admin sendiri yang aktif dan terverifikasi.'};
  const claim=rowsFromResult(await sql`WITH claimed AS (
   INSERT INTO v9.activity_email_tests(organization_id,user_id) VALUES(${organizationId},${userId})
   ON CONFLICT(organization_id,user_id) DO UPDATE SET requested_at=now(),state='sending'
   WHERE v9.activity_email_tests.requested_at<now()-interval '5 minutes' RETURNING organization_id,user_id
   ), audit AS (
   INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
   SELECT organization_id,user_id,'email.test.requested','system_setting','activity_email' FROM claimed RETURNING id
   ) SELECT id FROM audit`);
  if(!claim.length)return {ok:false,message:'Tunggu 5 menit sebelum mengirim surel uji lagi.'};
  const settings=normalizeActivityEmailSettings(target.settings);
  const transport=nodemailer.createTransport({host:'smtp.gmail.com',port:config.port,secure:config.port===465,requireTLS:true,tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},auth:{user:config.user,pass:config.password},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,logger:false,debug:false});
  let accepted=false;
  try{const message=activityEmailMessage({kind:'assigned',title:'Surel uji — tampilan notifikasi aktivitas',reference:'PRATINJAU / BUKAN TUGAS NYATA',status:'belum',date:null,origin:config.origin,settings});
   const result=await transport.sendMail({...message,subject:'[UJI] '+message.subject,to:target.email,from:{name:settings.sender_name,address:config.user}});
   accepted=result.accepted.some(a=>a.toLowerCase()===target.email.toLowerCase())&&!result.rejected.length;
  }catch{/* No raw SMTP errors or secrets in returned state. */}finally{transport.close();}
  await sql`WITH marked AS (
   UPDATE v9.activity_email_tests SET state=${accepted?'accepted':'failed'} WHERE organization_id=${organizationId} AND user_id=${userId} RETURNING organization_id,user_id
   ) INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
   SELECT organization_id,user_id,${accepted?'email.test.accepted':'email.test.failed'},'system_setting','activity_email' FROM marked`;
  return {ok:accepted,message:accepted?'Surel uji diterima SMTP untuk alamat akun Anda. Periksa kotak masuk/surel sampah; ini bukan bukti sudah sampai.':'SMTP belum mengonfirmasi surel uji. Periksa konfigurasi pengirim dan coba setelah 5 menit.'};
 }catch{return {ok:false,message:'Surel uji belum tuntas. Periksa konfigurasi server dan migrasi. Jika proses terputus setelah SMTP menerima, pesan mungkin tetap tiba; periksa kotak masuk sebelum mengulang.'};}
}
