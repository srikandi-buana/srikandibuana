'use server';
import {revalidatePath} from 'next/cache';
import {clearTtlCache} from '@/lib/ttl-cache';
import {requireRoles} from '@/lib/session';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {validLauncherOrder} from '@/lib/launcher-layout-schema';
export interface SaveLauncherLayoutState {ok:boolean;message:string;revision?:number}
export async function saveLauncherLayout(_previous:SaveLauncherLayoutState,form:FormData):Promise<SaveLauncherLayoutState>{
 const identity=await requireRoles(['platform_admin','organization_admin']);
 const raw=String(form.get('revision')??'');
 if(!/^\d{1,9}$/.test(raw))return {ok:false,message:'Versi pengaturan tidak valid. Muat ulang halaman.'};
 const revision=Number(raw);
 const rawLayout=String(form.get('layout_json')||'');
 if(rawLayout.length>2000)return {ok:false,message:'Konfigurasi tata letak terlalu besar.'};
 let layout:Record<string,unknown>;
 try{layout=JSON.parse(rawLayout);if(!layout||typeof layout!=='object'||Array.isArray(layout))throw Error('Invalid');}catch{return {ok:false,message:'Konfigurasi tata letak tidak valid.'};}
 if((layout.columns!==1&&layout.columns!==2)||!validLauncherOrder(layout.order))return {ok:false,message:'Pilih satu atau dua kolom dan sertakan setiap kartu tepat satu kali.'};
 const settings={schemaVersion:1,revision:revision+1,columns:layout.columns,order:layout.order};
 try{
  const sql=getV9Sql();
  const result=await sql`
   WITH existing AS MATERIALIZED (
    SELECT setting_value FROM v9.system_settings WHERE organization_id=${identity.organizationId} AND setting_key='launcher_layout'
   ), saved AS (
    INSERT INTO v9.system_settings AS setting (organization_id,setting_key,setting_value,visibility,updated_by,updated_at)
    SELECT ${identity.organizationId},'launcher_layout',${JSON.stringify(settings)}::jsonb,'internal',${identity.userId},now()
    WHERE ${revision}::int=0 OR EXISTS(SELECT 1 FROM existing)
    ON CONFLICT (organization_id,setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,visibility='internal',updated_by=EXCLUDED.updated_by,updated_at=now()
    WHERE COALESCE((setting.setting_value->>'revision')::int,0)=${revision}::int
    RETURNING organization_id,setting_value
   ), audit AS (
    INSERT INTO v9.audit_events (organization_id,actor_user_id,action,entity_type,entity_id,before_state,after_state)
    SELECT saved.organization_id,${identity.userId},'launcher_layout.settings.updated','system_setting','launcher_layout',(SELECT setting_value FROM existing),saved.setting_value FROM saved RETURNING id
   ) SELECT saved.setting_value FROM saved CROSS JOIN audit
  `;
  const row=rowsFromResult<{setting_value:{revision:number}}>(result)[0];
  if(!row)return {ok:false,message:'Pengaturan berubah di sesi lain. Muat ulang halaman sebelum menyimpan kembali.'};
 }catch{
  console.warn('[launcher-layout] Save unavailable');
  return {ok:false,message:'Pengaturan belum tersimpan. Pilihan Anda tetap ada; coba kembali setelah layanan pulih.'};
 }
 clearTtlCache();revalidatePath('/app','layout');revalidatePath('/studio','layout');
 return {ok:true,message:'Tata letak Beranda tersimpan untuk organisasi ini.',revision:settings.revision};
}
