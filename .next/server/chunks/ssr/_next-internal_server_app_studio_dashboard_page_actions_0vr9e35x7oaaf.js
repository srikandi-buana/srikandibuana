module.exports=[38725,a=>{"use strict";var b=a.i(19789),c=a.i(37936),d=a.i(18558),e=a.i(50286),f=a.i(49529),g=a.i(61469),h=a.i(52967);async function i(a,b){let c,i=await (0,f.L)(["platform_admin","organization_admin"]),j=String(b.get("revision")??"");if(!/^\d{1,9}$/.test(j))return{ok:!1,message:"Versi pengaturan tidak valid. Muat ulang halaman."};let k=Number(j),l=String(b.get("layout_json")||"");if(l.length>2e3)return{ok:!1,message:"Konfigurasi layout terlalu besar."};try{if(!(c=JSON.parse(l))||"object"!=typeof c||Array.isArray(c))throw Error("Invalid")}catch{return{ok:!1,message:"Konfigurasi layout tidak valid."}}if(1!==c.columns&&2!==c.columns||!(0,h.k)(c.order))return{ok:!1,message:"Pilih satu atau dua kolom dan sertakan setiap widget tepat satu kali."};let m={schemaVersion:1,revision:k+1,columns:c.columns,order:c.order};try{let a=(0,g.y)(),b=await a`
   WITH existing AS MATERIALIZED (
    SELECT setting_value FROM v9.system_settings WHERE organization_id=${i.organizationId} AND setting_key='launcher_layout'
   ), saved AS (
    INSERT INTO v9.system_settings AS setting (organization_id,setting_key,setting_value,visibility,updated_by,updated_at)
    SELECT ${i.organizationId},'launcher_layout',${JSON.stringify(m)}::jsonb,'internal',${i.userId},now()
    WHERE ${k}::int=0 OR EXISTS(SELECT 1 FROM existing)
    ON CONFLICT (organization_id,setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,visibility='internal',updated_by=EXCLUDED.updated_by,updated_at=now()
    WHERE COALESCE((setting.setting_value->>'revision')::int,0)=${k}::int
    RETURNING organization_id,setting_value
   ), audit AS (
    INSERT INTO v9.audit_events (organization_id,actor_user_id,action,entity_type,entity_id,before_state,after_state)
    SELECT saved.organization_id,${i.userId},'launcher_layout.settings.updated','system_setting','launcher_layout',(SELECT setting_value FROM existing),saved.setting_value FROM saved RETURNING id
   ) SELECT saved.setting_value FROM saved CROSS JOIN audit
  `;if(!(0,g._)(b)[0])return{ok:!1,message:"Pengaturan berubah di sesi lain. Muat ulang halaman sebelum menyimpan kembali."}}catch{return console.warn("[launcher-layout] Save unavailable"),{ok:!1,message:"Pengaturan belum tersimpan. Pilihan Anda tetap ada; coba kembali setelah layanan pulih."}}return(0,e.M)(),(0,d.revalidatePath)("/app","layout"),(0,d.revalidatePath)("/studio","layout"),{ok:!0,message:"Layout Beranda tersimpan untuk organisasi ini.",revision:m.revision}}(0,a.i(13095).ensureServerEntryExports)([i]),(0,c.registerServerReference)(i,"609a1a5fcf6296ec2185ed1ebbe12aa800fde7bbd4",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m,"609a1a5fcf6296ec2185ed1ebbe12aa800fde7bbd4",0,i],38725)}];

//# sourceMappingURL=_next-internal_server_app_studio_dashboard_page_actions_0vr9e35x7oaaf.js.map