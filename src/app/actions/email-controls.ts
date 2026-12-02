'use server';
import {requireRoles} from '@/lib/session';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {revalidatePath} from 'next/cache';
import {runEmailSelfTest} from '@/lib/email-selftest';
import {parseActivityEmailSettings} from '@/lib/activity-email-settings';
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
  revalidatePath('/studio/email');return {ok:true,message:'Pengaturan email tersimpan. Berlaku pada pengiriman berikutnya; jadwal pengiriman otomatis tetap dikelola sistem di deployment.'};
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
 const result=await runEmailSelfTest(identity.organizationId,identity.userId);
 revalidatePath('/studio/email');
 return result;
}
