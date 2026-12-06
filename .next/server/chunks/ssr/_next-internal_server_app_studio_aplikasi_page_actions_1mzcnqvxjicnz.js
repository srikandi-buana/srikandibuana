module.exports=[78151,a=>{"use strict";var b=a.i(19789),c=a.i(37936),d=a.i(18558),e=a.i(49529),f=a.i(61469);let g=["platform_admin","organization_admin"];async function h(a,b){var c;let h,i,j,k,l,m=await (0,e.H)();if(c=m.roleKey,!g.some(a=>a===c))return{ok:!1,message:"Perubahan status aplikasi hanya untuk administrator platform/organisasi."};let n=(h=String(b.get("field_key")??""),i=String(b.get("state")??""),j=String(b.get("version")??""),k=String(b.get("confirmation")??"").trim(),l=String(b.get("reason")??"").trim(),["organisasi","pertanian","pelatihan","usaha"].includes(h)&&["enabled","disabled"].includes(i)&&k===h&&!(l.length<10)&&!(l.length>1e3)&&j&&!(j.length>64)&&Number.isFinite(Date.parse(j))?{field:h,enabled:"enabled"===i,version:j,reason:l}:null);if(!n)return{ok:!1,message:"Periksa alasan (10–1000 karakter), kode konfirmasi, dan versi data."};let{field:o,enabled:p,version:q,reason:r}=n;try{let a=(0,f.y)();if(!(0,f._)(await a`
      WITH before_row AS MATERIALIZED (
        SELECT app.organization_id, app.field_key, app.is_enabled, app.updated_at
        FROM v9.field_applications AS app
        INNER JOIN v9.organization_units AS unit
          ON unit.id = app.unit_id AND unit.organization_id = app.organization_id
        WHERE app.organization_id = ${m.organizationId} AND app.field_key = ${o}
          AND app.updated_at = ${q}::timestamptz
          AND app.is_enabled IS DISTINCT FROM ${p}
          AND (${p} = false OR unit.is_active = true)
        FOR UPDATE OF app, unit
      ), changed AS (
        UPDATE v9.field_applications AS app
        SET is_enabled = ${p}, updated_at = clock_timestamp()
        FROM before_row
        WHERE app.organization_id = before_row.organization_id AND app.field_key = before_row.field_key
          AND app.updated_at = before_row.updated_at
        RETURNING app.organization_id, app.field_key, app.is_enabled
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${m.userId}, 'studio.application.status_changed', 'field_application', changed.field_key,
          jsonb_build_object('is_enabled', before_row.is_enabled),
          jsonb_build_object('is_enabled', changed.is_enabled, 'reason', ${r}::text)
        FROM changed JOIN before_row USING (organization_id, field_key) RETURNING id
      ) SELECT id::text FROM audit
    `).length)return{ok:!1,message:"Tidak ada perubahan. Data mungkin berubah, status sudah sama, atau unit organisasi belum aktif. Muat ulang dan periksa unit."};return(0,d.revalidatePath)("/studio"),(0,d.revalidatePath)("/studio/aplikasi"),(0,d.revalidatePath)("/studio/modul"),(0,d.revalidatePath)("/app","layout"),{ok:!0,message:"Status aplikasi tersimpan dan diaudit. Data historis dan kewenangan akun tidak diubah."}}catch{return console.error("[studio-applications] status change failed"),{ok:!1,message:"Status belum dapat disimpan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil."}}}(0,a.i(13095).ensureServerEntryExports)([h]),(0,c.registerServerReference)(h,"604d9be89b7e16aa3f313e7650396152a218980ba7",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m,"604d9be89b7e16aa3f313e7650396152a218980ba7",0,h],78151)}];

//# sourceMappingURL=_next-internal_server_app_studio_aplikasi_page_actions_1mzcnqvxjicnz.js.map