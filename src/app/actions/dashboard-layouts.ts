'use server';
import {revalidatePath} from 'next/cache';
import {clearTtlCache} from '@/lib/ttl-cache';
import {requireRoles} from '@/lib/session';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {
 DASHBOARD_LAYOUT_DOMAIN_KEYS,
 DASHBOARD_ROLE_KEYS,
 LAUNCHER_WIDGET_IDS,
 MAX_CUSTOM_WIDGETS,
 audienceWidgetIds,
 customWidgetSah,
 type CustomWidget,
} from '@/lib/dashboard-layout-schema';

export interface SaveDashboardLayoutState {ok:boolean;message:string;revision?:number}

const ADMIN_ROLES = ['platform_admin','organization_admin'];

function domainSah(domain:string):boolean{
 return DASHBOARD_LAYOUT_DOMAIN_KEYS.includes(domain);
}

function roleSah(role:string):boolean{
 return role===''||DASHBOARD_ROLE_KEYS.includes(role);
}

/**
 * Simpan tata letak dashboard (Dashboard Builder) untuk satu pasangan
 * (dashboard domain, peran). `order` memuat kunci widget yang tampil saja —
 * widget tersembunyi cukup tidak dicantumkan. Revision CAS mengikuti pola
 * launcher_layout: 0 = buat baru, selain itu harus cocok dengan revisi
 * tersimpan. Audit `dashboard_layout.settings.updated` memuat snapshot baris
 * sebelumnya (null bila baru) untuk rollback.
 */
export async function saveDashboardLayout(_previous:SaveDashboardLayoutState,form:FormData):Promise<SaveDashboardLayoutState>{
 const identity=await requireRoles(ADMIN_ROLES);
 const domain=String(form.get('domain')??'');
 const role=String(form.get('role')??'');
 if(!domainSah(domain))return {ok:false,message:'Dashboard domain tidak dikenal. Muat ulang halaman.'};
 if(!roleSah(role))return {ok:false,message:'Peran tidak dikenal. Muat ulang halaman.'};
 const raw=String(form.get('revision')??'');
 if(!/^\d{1,9}$/.test(raw))return {ok:false,message:'Versi tata letak tidak valid. Muat ulang halaman.'};
 const revision=Number(raw);
 const rawLayout=String(form.get('layout_json')||'');
 if(rawLayout.length>12000)return {ok:false,message:'Konfigurasi tata letak terlalu besar.'};
 let layout:Record<string,unknown>;
 try{layout=JSON.parse(rawLayout);if(!layout||typeof layout!=='object'||Array.isArray(layout))throw Error('Invalid');}catch{return {ok:false,message:'Konfigurasi tata letak tidak valid.'};}
 if(layout.columns!==1&&layout.columns!==2)return {ok:false,message:'Pilih satu atau dua kolom.'};
 const builtin=new Set([...audienceWidgetIds(domain),...LAUNCHER_WIDGET_IDS]);
 const rawCustom=Array.isArray(layout.customWidgets)?layout.customWidgets:[];
 const customWidgets:CustomWidget[]=[];
 const customIds=new Set<string>();
 for(const item of rawCustom){
  if(!customWidgetSah(item))return {ok:false,message:'Widget bebas tidak valid. Periksa label, deskripsi, dan tautannya.'};
  if(customIds.has(item.id)||builtin.has(item.id))return {ok:false,message:'Ada widget bebas dengan kunci ganda.'};
  customIds.add(item.id);
  customWidgets.push({id:item.id,label:item.label.trim(),description:item.description.trim(),href:item.href});
  if(customWidgets.length>MAX_CUSTOM_WIDGETS)return {ok:false,message:`Maksimal ${MAX_CUSTOM_WIDGETS} widget bebas per tata letak.`};
 }
 const validKeys=new Set([...builtin,...customIds]);
 const order:string[]=[];
 const seen=new Set<string>();
 if(!Array.isArray(layout.order))return {ok:false,message:'Urutan widget tidak valid.'};
 for(const key of layout.order){
  if(typeof key!=='string'||!validKeys.has(key)||seen.has(key))return {ok:false,message:'Urutan widget harus memuat setiap widget paling banyak satu kali dan hanya widget yang dikenal.'};
  seen.add(key);order.push(key);
 }
 if(order.length===0)return {ok:false,message:'Tampilkan minimal satu widget.'};
 const settings={schemaVersion:1,revision:revision+1,columns:layout.columns as 1|2,order,customWidgets};
 try{
  const sql=getV9Sql();
  const result=await sql`
   WITH existing AS MATERIALIZED (
    SELECT to_jsonb(previous) AS previous FROM v9.dashboard_layouts AS previous
    WHERE previous.organization_id = ${identity.organizationId} AND previous.dashboard_key = ${domain} AND previous.role_key = ${role}
   ), saved AS (
    INSERT INTO v9.dashboard_layouts AS target (organization_id, dashboard_key, role_key, columns, widget_order, custom_widgets, revision, updated_by, updated_at)
    SELECT ${identity.organizationId}, ${domain}, ${role}, ${settings.columns}::smallint,
      ${JSON.stringify(order)}::jsonb, ${JSON.stringify(customWidgets)}::jsonb,
      ${settings.revision}::int, ${identity.userId}, now()
    WHERE ${revision}::int = 0 OR EXISTS (SELECT 1 FROM existing)
    ON CONFLICT (organization_id, dashboard_key, role_key) DO UPDATE SET
      columns = EXCLUDED.columns,
      widget_order = EXCLUDED.widget_order,
      custom_widgets = EXCLUDED.custom_widgets,
      revision = EXCLUDED.revision,
      updated_by = EXCLUDED.updated_by,
      updated_at = now()
    WHERE target.revision = ${revision}::int
    RETURNING organization_id
   ), audited AS (
    INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
    SELECT saved.organization_id, ${identity.userId}, 'dashboard_layout.settings.updated', 'system_setting', 'dashboard_layout',
      (SELECT previous FROM existing),
      jsonb_build_object(
        'dashboard_key', ${domain}::text,
        'role_key', ${role}::text,
        'columns', ${settings.columns}::smallint,
        'order', ${JSON.stringify(order)}::jsonb,
        'custom_widgets', ${JSON.stringify(customWidgets)}::jsonb,
        'revision', ${settings.revision}::int
      )
    FROM saved RETURNING id
   )
   SELECT saved.organization_id FROM saved CROSS JOIN audited
  `;
  const row=rowsFromResult<{organization_id:string}>(result)[0];
  if(!row)return {ok:false,message:'Tata letak berubah di sesi lain. Muat ulang halaman sebelum menyimpan kembali.'};
 }catch{
  console.warn('[dashboard-layouts] Save unavailable');
  return {ok:false,message:'Tata letak belum tersimpan. Pilihan Anda tetap ada; coba kembali setelah layanan pulih.'};
 }
 clearTtlCache();revalidatePath('/app','layout');revalidatePath('/studio','layout');
 return {ok:true,message:'Tata letak dashboard tersimpan untuk pasangan domain dan peran ini.',revision:settings.revision};
}

/**
 * Hapus tata letak tersimpan untuk (domain, peran) — pasangan itu kembali
 * mewarisi susunan dasar organisasi atau bawaan sistem. Teraudit sebagai
 * `dashboard_layout.settings.removed` dengan snapshot baris sebelumnya supaya
 * dapat dikembalikan lewat rollback konfigurasi.
 */
export async function hapusLayoutDashboard(_prev:SaveDashboardLayoutState,form:FormData):Promise<SaveDashboardLayoutState>{
 const identity=await requireRoles(ADMIN_ROLES);
 const domain=String(form.get('domain')??'');
 const role=String(form.get('role')??'');
 if(!domainSah(domain))return {ok:false,message:'Dashboard domain tidak dikenal. Muat ulang halaman.'};
 if(!roleSah(role))return {ok:false,message:'Peran tidak dikenal. Muat ulang halaman.'};
 const reason=String(form.get('reason')??'').trim();
 if(reason.length<10||reason.length>1000)return {ok:false,message:'Alasan penghapusan wajib 10–1000 karakter.'};
 try{
  const sql=getV9Sql();
  const rows=rowsFromResult<{id:string}>(await sql`
   WITH removed AS (
    DELETE FROM v9.dashboard_layouts
    WHERE organization_id = ${identity.organizationId} AND dashboard_key = ${domain} AND role_key = ${role}
    RETURNING id, organization_id, dashboard_key, role_key, columns, widget_order, custom_widgets, revision
   ), audited AS (
    INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
    SELECT removed.organization_id, ${identity.userId}, 'dashboard_layout.settings.removed', 'system_setting', 'dashboard_layout',
      to_jsonb(removed),
      jsonb_build_object(
        'dashboard_key', ${domain}::text,
        'role_key', ${role}::text,
        'removed', true,
        'reason', ${reason}::text
      )
    FROM removed RETURNING id
   )
   SELECT id FROM removed
  `);
  if(!rows.length)return {ok:false,message:'Tata letak ini belum tersimpan — tidak ada yang dihapus.'};
 }catch{
  console.warn('[dashboard-layouts] Remove unavailable');
  return {ok:false,message:'Penghapusan belum dapat dilakukan. Coba kembali setelah layanan pulih.'};
 }
 clearTtlCache();revalidatePath('/app','layout');revalidatePath('/studio','layout');
 return {ok:true,message:'Tata letak terhapus. Pasangan domain dan peran ini kembali mewarisi susunan dasar.',revision:0};
}
