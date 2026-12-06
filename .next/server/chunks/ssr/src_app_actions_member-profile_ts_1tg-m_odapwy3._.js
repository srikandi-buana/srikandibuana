module.exports=[19879,41343,a=>{"use strict";var b=a.i(37936),c=a.i(18558),d=a.i(61469),e=a.i(49529);let f=[{key:"kopi",label:"Kopi"},{key:"budidaya-kopi",label:"Budidaya kopi"},{key:"pascapanen",label:"Pascapanen"},{key:"pemasaran",label:"Pemasaran"},{key:"kemasan",label:"Kemasan"},{key:"pelatihan",label:"Pelatihan"},{key:"akuntansi",label:"Akuntansi"},{key:"kebun-sayur",label:"Kebun sayur"},{key:"madu",label:"Madu"},{key:"administrasi",label:"Administrasi"}];var g=a.i(13095);async function h(a){let b=await (0,e.H)(),g=String(a?.preferredName??"").trim().replace(/\s+/g," "),h=String(a?.phone??"").trim(),i=String(a?.village??"").trim().replace(/\s+/g," "),j=[...new Set((Array.isArray(a?.interests)?a.interests:[]).map(a=>String(a)))],k=j.map(a=>{let b=f.find(b=>b.key===a);return{key:a,label:b?.label??null}});if(g.length>80||i.length>120||""!==h&&!/^[0-9+()\-\s]{8,20}$/.test(h)||j.length>f.length||k.some(a=>!a.label))return{ok:!1,message:"Periksa nama tampilan, nomor WhatsApp, desa, dan pilihan minat."};try{let a=(0,d.y)(),e=JSON.stringify(k.map(a=>({interest_key:a.key,interest_label:a.label}))),f=(0,d._)(await a`
      WITH target AS (
        SELECT person.id
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
        WHERE account.id = ${b.userId}
          AND person.status = 'active'
        LIMIT 1
      ),
      updated_person AS (
        UPDATE v9.people AS person
        SET
          preferred_name = NULLIF(${g}, ''),
          phone = NULLIF(${h}, ''),
          village = NULLIF(${i}, ''),
          updated_at = now()
        FROM target
        WHERE person.id = target.id
        RETURNING person.id
      ),
      upserted_interests AS (
        INSERT INTO v9.person_interests (
          organization_id, person_id, interest_key, interest_label
        )
        SELECT
          ${b.organizationId},
          updated_person.id,
          incoming.interest_key,
          incoming.interest_label
        FROM updated_person
        CROSS JOIN jsonb_to_recordset(${e}::jsonb)
          AS incoming(interest_key text, interest_label text)
        ON CONFLICT (organization_id, person_id, interest_key)
        DO UPDATE SET
          interest_label = EXCLUDED.interest_label,
          updated_at = now()
        RETURNING interest_key
      ),
      deleted_interests AS (
        DELETE FROM v9.person_interests AS interest
        USING updated_person
        WHERE interest.organization_id = ${b.organizationId}
          AND interest.person_id = updated_person.id
          AND NOT (interest.interest_key = ANY(${j}::text[]))
        RETURNING interest.interest_key
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'person.profile.updated',
          'person',
          updated_person.id::text,
          jsonb_build_object(
            'preferred_name', NULLIF(${g}, ''),
            'village', NULLIF(${i}, ''),
            'interest_count', (SELECT count(*) FROM upserted_interests)
          )
        FROM updated_person
        RETURNING id
      )
      SELECT updated_person.id::text AS id
      FROM updated_person
      INNER JOIN audit ON true
    `);if(1!==f.length)return{ok:!1,message:"Data profil tidak ditemukan pada akun ini. Hubungi Sekretariat."};return(0,c.revalidatePath)("/app/profil"),(0,c.revalidatePath)("/app/anggota/profil"),(0,c.revalidatePath)("/app/anggota"),{ok:!0,message:"Profil berhasil disimpan pada data organisasi."}}catch(a){return console.warn("[member-profile] Persistence failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{ok:!1,message:"Profil belum tersimpan. Periksa koneksi lalu coba kembali."}}}(0,g.ensureServerEntryExports)([h]),(0,b.registerServerReference)(h,"40ce279931d98751179e0b0f885c3a4402e5305b69",null),a.s(["f",0,h],19879);var i=a.i(66680),j=a.i(5246),k=a.i(72288),l=a.i(13306);async function m(a){let b=await (0,e.H)(),f=String(a?.currentPassword??""),g=String(a?.newPassword??""),h=String(a?.confirmPassword??"");if(!f||g.length<12||g.length>256)return{ok:!1,message:"Kata sandi baru harus berisi sedikitnya 12 karakter."};if(g!==h)return{ok:!1,message:"Konfirmasi kata sandi baru tidak sama."};if(g===f)return{ok:!1,message:"Gunakan kata sandi baru yang berbeda dari kata sandi saat ini."};let m=await (0,j.cookies)(),n=m.get(k.J)?.value;if(!n)return{ok:!1,message:"Sesi akun tidak ditemukan. Silakan masuk kembali."};let o=(0,i.createHash)("sha256").update(n).digest("hex");try{let a=(0,d.y)(),e=(0,d._)(await a`
      SELECT password_hash
      FROM v9.user_accounts
      WHERE id = ${b.userId} AND status = 'active'
      LIMIT 1
    `)[0];if(!e||!await (0,l.O)(f,e.password_hash))return{ok:!1,message:"Kata sandi saat ini tidak cocok."};let h=await (0,l.Z)(g),i=(0,d._)(await a`
      WITH updated_account AS (
        UPDATE v9.user_accounts
        SET password_hash = ${h}, password_changed_at = now(), updated_at = now()
        WHERE id = ${b.userId}
          AND status = 'active'
          AND password_hash = ${e.password_hash}
        RETURNING id
      ),
      revoked_sessions AS (
        UPDATE v9.sessions
        SET revoked_at = now()
        WHERE user_id IN (SELECT id FROM updated_account)
          AND token_hash <> ${o}
          AND revoked_at IS NULL
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId}, ${b.userId},
          'user.password.changed', 'user_account', updated_account.id::text,
          jsonb_build_object('password_changed', true, 'other_sessions_revoked', (SELECT count(*) FROM revoked_sessions))
        FROM updated_account
        RETURNING id
      )
      SELECT updated_account.id::text AS id,
        (SELECT count(*)::int FROM revoked_sessions) AS revoked_sessions
      FROM updated_account
      INNER JOIN audit ON true
    `);if(!i[0])return{ok:!1,message:"Kata sandi berubah oleh proses lain. Muat ulang lalu coba kembali."};return(0,c.revalidatePath)("/app/profil"),{ok:!0,message:"Kata sandi berhasil diperbarui. Sesi perangkat lain telah dicabut.",revokedSessions:i[0].revoked_sessions}}catch(a){return console.warn("[account-settings] Password update failed",a instanceof Error?a.name:"UnknownError"),{ok:!1,message:"Pengaturan keamanan belum dapat disimpan. Periksa koneksi lalu coba kembali."}}}(0,g.ensureServerEntryExports)([m]),(0,b.registerServerReference)(m,"4098a31e8ef2d70850ba8ad09312e13c20a6ff5cda",null),a.s(["f",0,m],41343)}];

//# sourceMappingURL=src_app_actions_member-profile_ts_1tg-m_odapwy3._.js.map