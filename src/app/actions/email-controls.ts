'use server';
import {requireRoles} from '@/lib/session';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {revalidatePath} from 'next/cache';
import nodemailer from 'nodemailer';
import {memberMailConfiguration} from '@/lib/member-activation-email';
import {activityEmailMessage} from '@/lib/activity-email-template';
import {normalizeActivityEmailSettings,parseActivityEmailSettings} from '@/lib/activity-email-settings';
const roles=['platform_admin','organization_admin'];
export type EmailControlState={ok:boolean;message:string};
export async function saveEmailControls(_:EmailControlState,form:FormData):Promise<EmailControlState>{
 const identity=await requireRoles(roles);const settings=parseActivityEmailSettings(form);
 const revision=String(form.get('revision')??'');
 if(!settings||!/^\d{1,9}$/.test(revision))return {ok:false,message:'Periksa pengaturan: teks 1–160 karakter tanpa baris baru, warna HEX, jam 0–23, dan minimal satu hari pengingat.'};
 try{
  const sql=getV9Sql();const saved=rowsFromResult(await sql`WITH changed AS (
   INSERT INTO v9.activity_email_settings(organization_id,settings,updated_by)
   SELECT ${identity.organizationId},${JSON.stringify(settings)}::jsonb,${identity.userId} WHERE ${Number(revision)}::int=0
   ON CONFLICT(organization_id) DO NOTHING RETURNING organization_id,settings
  ), updated AS (
   UPDATE v9.activity_email_settings SET settings=${JSON.stringify(settings)}::jsonb,revision=revision+1,updated_by=${identity.userId},updated_at=now()
   WHERE organization_id=${identity.organizationId} AND revision=${Number(revision)}::int AND ${Number(revision)}::int>0 RETURNING organization_id,settings
  ), audit AS (
   INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
   SELECT organization_id,${identity.userId},'email.settings.updated','system_setting','activity_email',settings FROM (SELECT * FROM changed UNION ALL SELECT * FROM updated) saved
   RETURNING id
  ) SELECT id FROM audit`);
  if(!saved.length)return {ok:false,message:'Pengaturan sudah berubah di sesi lain. Muat ulang halaman sebelum menyimpan.'};
  revalidatePath('/studio/email');return {ok:true,message:'Pengaturan email tersimpan. Berlaku pada pengiriman berikutnya; jadwal pemanggilan worker tetap dikelola di deployment.'};
 }catch{return {ok:false,message:'Pengaturan gagal disimpan. Periksa koneksi database dan migrasi 0049.'};}
}
export async function retryFailedEmail(_:EmailControlState,form:FormData):Promise<EmailControlState>{
 const identity=await requireRoles(roles);const id=String(form.get('id')||'');const reason=String(form.get('reason')||'').trim();
 if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||reason.length<10||reason.length>500||form.get('confirm')!=='on')return {ok:false,message:'Pilih kiriman gagal, isi alasan 10–500 karakter, dan konfirmasi risiko duplikat.'};
 try{const sql=getV9Sql();const result=rowsFromResult(await sql`WITH retried AS (
 UPDATE v9.activity_email_outbox SET state='pending',attempts=0,available_at=now(),lease_until=NULL
 WHERE id=${id}::uuid AND organization_id=${identity.organizationId} AND state='failed' RETURNING id,organization_id
 ), audit AS (
 INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
 SELECT organization_id,${identity.userId},'email.delivery.retry','activity_email',id::text,jsonb_build_object('reason',${reason}::text) FROM retried RETURNING id
 ) SELECT id FROM audit`);
 revalidatePath('/studio/email');return {ok:result.length>0,message:result.length?'Kiriman gagal dimasukkan kembali ke antrean. Penerima dan preferensi akan diperiksa ulang.':'Tidak diubah: kiriman tidak ditemukan atau tidak lagi berstatus gagal.'};
 }catch{return {ok:false,message:'Percobaan ulang belum dapat dijadwalkan.'};}
}
export async function sendEmailTest(_:EmailControlState,_form:FormData):Promise<EmailControlState>{
 const identity=await requireRoles(roles);
 try{
  const config=memberMailConfiguration();const sql=getV9Sql();
  // To own verified active account only. Atomic upsert provides a per-admin 5-minute cooldown.
  const target=rowsFromResult<{email:string;settings:ReturnType<typeof normalizeActivityEmailSettings>|null}>(await sql`
   SELECT u.email,s.settings FROM v9.user_accounts u LEFT JOIN v9.activity_email_settings s ON s.organization_id=${identity.organizationId}
   WHERE u.id=${identity.userId} AND u.status='active' AND u.email_verified_at IS NOT NULL`)[0];
  if(!target)return {ok:false,message:'Email uji hanya dapat dikirim ke alamat akun admin sendiri yang aktif dan terverifikasi.'};
  const claim=rowsFromResult(await sql`WITH claimed AS (
   INSERT INTO v9.activity_email_tests(organization_id,user_id) VALUES(${identity.organizationId},${identity.userId})
   ON CONFLICT(organization_id,user_id) DO UPDATE SET requested_at=now(),state='sending'
   WHERE v9.activity_email_tests.requested_at<now()-interval '5 minutes' RETURNING organization_id,user_id
   ), audit AS (
   INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
   SELECT organization_id,user_id,'email.test.requested','system_setting','activity_email' FROM claimed RETURNING id
   ) SELECT id FROM audit`);
  if(!claim.length)return {ok:false,message:'Tunggu 5 menit sebelum mengirim email uji lagi.'};
  const settings=normalizeActivityEmailSettings(target.settings);
  const transport=nodemailer.createTransport({host:'smtp.gmail.com',port:config.port,secure:config.port===465,requireTLS:true,tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},auth:{user:config.user,pass:config.password},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,logger:false,debug:false});
  let accepted=false;
  try{const message=activityEmailMessage({kind:'assigned',title:'Email uji — tampilan notifikasi aktivitas',reference:'PRATINJAU / BUKAN TUGAS NYATA',status:'belum',date:null,origin:config.origin,settings});
   const result=await transport.sendMail({...message,subject:'[UJI] '+message.subject,to:target.email,from:{name:settings.sender_name,address:config.user}});
   accepted=result.accepted.some(a=>a.toLowerCase()===target.email.toLowerCase())&&!result.rejected.length;
  }catch{/* No raw SMTP errors or secrets in returned state. */}finally{transport.close();}
  await sql`WITH marked AS (
   UPDATE v9.activity_email_tests SET state=${accepted?'accepted':'failed'} WHERE organization_id=${identity.organizationId} AND user_id=${identity.userId} RETURNING organization_id,user_id
   ) INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
   SELECT organization_id,user_id,${accepted?'email.test.accepted':'email.test.failed'},'system_setting','activity_email' FROM marked`;
  revalidatePath('/studio/email');
  return {ok:accepted,message:accepted?'Email uji diterima SMTP untuk alamat akun Anda. Periksa Inbox/Spam; ini bukan bukti sudah sampai.':'SMTP belum mengonfirmasi email uji. Periksa konfigurasi pengirim dan coba setelah 5 menit.'};
 }catch{return {ok:false,message:'Email uji belum tuntas. Periksa konfigurasi server dan migrasi. Jika proses terputus setelah SMTP menerima, pesan mungkin tetap tiba; periksa Inbox sebelum mengulang.'};}
}
