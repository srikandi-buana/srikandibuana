module.exports=[25712,a=>{"use strict";var b=a.i(19789),c=a.i(37936),d=a.i(18558),e=a.i(50286),f=a.i(49529),g=a.i(61469),h=a.i(27279),i=a.i(13095);async function j(a,b){let c=await (0,f.L)(["platform_admin","organization_admin"]),i=String(b.get("revision")??"");if(!/^\d{1,9}$/.test(i))return{ok:!1,message:"Versi pengaturan tidak valid. Muat ulang halaman."};let j=Number(i),k={};for(let[a]of h.V){let c=b.getAll("density_"+a);if(1!==c.length||!(0,h.C)(c[0]))return{ok:!1,message:"Pilihan kepadatan tampilan tidak valid."};k[a]=c[0]}let l={schemaVersion:1,revision:j+1,apps:k};try{let a=(0,g.y)(),b=await a`
   WITH existing AS MATERIALIZED (
    SELECT setting_value FROM v9.system_settings WHERE organization_id=${c.organizationId} AND setting_key='workspace_density'
   ), saved AS (
    INSERT INTO v9.system_settings AS setting (organization_id,setting_key,setting_value,visibility,updated_by,updated_at)
    SELECT ${c.organizationId},'workspace_density',${JSON.stringify(l)}::jsonb,'internal',${c.userId},now()
    WHERE ${j}::int=0 OR EXISTS(SELECT 1 FROM existing)
    ON CONFLICT (organization_id,setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value,visibility='internal',updated_by=EXCLUDED.updated_by,updated_at=now()
    WHERE COALESCE((setting.setting_value->>'revision')::int,0)=${j}::int
    RETURNING organization_id,setting_value
   ), audit AS (
    INSERT INTO v9.audit_events (organization_id,actor_user_id,action,entity_type,entity_id,before_state,after_state)
    SELECT saved.organization_id,${c.userId},'workspace_density.settings.updated','system_setting','workspace_density',(SELECT setting_value FROM existing),saved.setting_value FROM saved RETURNING id
   ) SELECT saved.setting_value FROM saved CROSS JOIN audit
  `;if(!(0,g._)(b)[0])return{ok:!1,message:"Pengaturan berubah di sesi lain. Muat ulang halaman sebelum menyimpan kembali."}}catch{return console.warn("[workspace-density] Save unavailable"),{ok:!1,message:"Pengaturan belum tersimpan. Pilihan Anda tetap ada; coba kembali setelah layanan pulih."}}return(0,e.M)(),(0,d.revalidatePath)("/app","layout"),(0,d.revalidatePath)("/studio","layout"),{ok:!0,message:"Kepadatan tampilan tersimpan untuk organisasi ini.",revision:l.revision}}(0,i.ensureServerEntryExports)([j]),(0,c.registerServerReference)(j,"6001f6cbfc9a938df95b1f1b67d74ed1841cfb1e6c",null);var k=a.i(91592);async function l(a,b){let c,e,h=await (0,f.L)(["platform_admin","organization_admin"]),i=String(b.get("settings_json")??""),j=String(b.get("version")??""),l="new"===j||/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(j)&&Number.isFinite(Date.parse(j));if(1!==b.getAll("version").length||!l)return{ok:!1,message:"Versi tema tidak valid. Muat ulang halaman sebelum menyimpan."};let m="new"===j?null:j;if(!i||i.length>12e3)return{ok:!1,message:"Konfigurasi tema tidak valid atau terlalu besar."};try{let a=JSON.parse(i);if(!a||"object"!=typeof a||Array.isArray(a))return{ok:!1,message:"Konfigurasi tema harus berupa objek pengaturan yang valid."};let b=a.colors;if(!b||"object"!=typeof b||Array.isArray(b))return{ok:!1,message:"Palet warna tema tidak lengkap."};if(["primary","accent","canvas","surface","card","border","ink","muted"].some(a=>!(0,k.q)(b[a])))return{ok:!1,message:"Setiap warna harus menggunakan format HEX enam digit."};if("sharp"!==a.radius&&"balanced"!==a.radius&&"soft"!==a.radius)return{ok:!1,message:"Karakter sudut komponen tidak valid."};if("string"!=typeof a.presetId||"custom"!==a.presetId&&!k.r.some(b=>b.presetId===a.presetId))return{ok:!1,message:"Preset tema tidak dikenal. Pilih salah satu preset yang tersedia."};c=(0,k.Y)(a)}catch{return{ok:!1,message:"Konfigurasi tema tidak dapat dibaca. Periksa kembali isinya."}}let n=(0,k.j)(c);if(n)return{ok:!1,message:n};try{let a=(0,g.y)(),b=await a`
      WITH existing AS MATERIALIZED (
        SELECT setting_value
        FROM v9.system_settings
        WHERE organization_id = ${h.organizationId}
          AND setting_key = 'design_theme'
      ),
      saved AS (
        INSERT INTO v9.system_settings AS setting
          (organization_id, setting_key, setting_value, visibility, updated_by, updated_at)
        SELECT
          ${h.organizationId}, 'design_theme', ${JSON.stringify(c)}::jsonb, 'public', ${h.userId}, clock_timestamp()
        WHERE ${m}::timestamptz IS NULL OR EXISTS(SELECT 1 FROM existing)
        ON CONFLICT (organization_id, setting_key)
        DO UPDATE SET
          setting_value = EXCLUDED.setting_value,
          visibility = 'public',
          updated_by = EXCLUDED.updated_by,
          updated_at = GREATEST(clock_timestamp(), setting.updated_at + interval '1 microsecond')
        WHERE setting.updated_at = ${m}::timestamptz
        RETURNING organization_id, setting_value, updated_at
      ),
      audit AS (
        INSERT INTO v9.audit_events
          (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT
          saved.organization_id,
          ${h.userId},
          'design_theme.settings.updated',
          'system_setting',
          'design_theme',
          (SELECT setting_value FROM existing),
          saved.setting_value
        FROM saved
        RETURNING id
      )
      SELECT saved.setting_value,
        to_char(saved.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS version
      FROM saved
      CROSS JOIN audit
    `,d=(0,g._)(b)[0];if(!d)return{ok:!1,message:"Tema telah berubah atau dihapus di sesi lain. Pilihan Anda belum disimpan; muat ulang dan periksa perubahan terbaru sebelum mencoba lagi."};e=d.version}catch(a){return console.error("[design-theme] Save failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{ok:!1,message:"Tema gagal disimpan. Tidak ada perubahan yang dinyatakan berhasil."}}return(0,d.revalidateTag)("v9-public-design-theme","max"),(0,d.revalidatePath)("/","layout"),(0,d.revalidatePath)("/studio/tema"),{ok:!0,message:"Tema berhasil disimpan dan akan diterapkan pada seluruh tampilan aplikasi.",version:e}}(0,i.ensureServerEntryExports)([l]),(0,c.registerServerReference)(l,"60f9e6e06eaa64acf34fe19fc97eb9b6ac90c128f1",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m,"6001f6cbfc9a938df95b1f1b67d74ed1841cfb1e6c",0,j,"60f9e6e06eaa64acf34fe19fc97eb9b6ac90c128f1",0,l],25712)}];

//# sourceMappingURL=_next-internal_server_app_studio_tema_page_actions_08iih8vfk0_ly.js.map