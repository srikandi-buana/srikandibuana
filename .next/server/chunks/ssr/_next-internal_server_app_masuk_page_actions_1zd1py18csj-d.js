module.exports=[68284,a=>{"use strict";var b=a.i(37936),c=a.i(61469),d=a.i(13306),e=a.i(19789),f=a.i(13095);async function g(a,b){let f=String(b.get("nama")??"").trim().replace(/\s+/g," "),g=String(b.get("email")??"").trim().toLowerCase(),h=String(b.get("password")??""),i=String(b.get("password_confirmation")??""),j="on"===b.get("setuju")||"true"===b.get("setuju");if(String(b.get("website")??"").trim().length>0)return{ok:!1,message:"Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali."};if(f.length<3||f.length>160)return{ok:!1,message:"Nama lengkap harus terdiri dari 3–160 karakter."};if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(g)||g.length>254)return{ok:!1,message:"Alamat email tidak valid."};if(h.length<12||h.length>256)return{ok:!1,message:"Kata sandi minimal 12 karakter."};if(h!==i)return{ok:!1,message:"Ulangi kata sandi harus sama persis."};if(!j)return{ok:!1,message:"Persetujuan pemrosesan data wajib dicentang."};let k="init";try{k="hash";let a=await (0,d.Z)(h),i=(0,c.y)();k="sql";let j=await i`
      WITH organization AS MATERIALIZED (
        SELECT org.id
        FROM v9.organizations AS org
        WHERE org.slug = 'srikandi-buana'
          AND org.status = 'active'
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':public-register:' || ${g}, 0)
        ) AS acquired
        FROM organization
      ),
      existing_account AS MATERIALIZED (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE lower(account.email) = ${g}
        LIMIT 1
      ),
      prior_person AS MATERIALIZED (
        SELECT person.id
        FROM v9.people AS person
        WHERE lower(person.email) = ${g}
          AND person.status = 'active'
        ORDER BY person.created_at ASC
        LIMIT 1
      ),
      created_person AS (
        INSERT INTO v9.people (full_name, email)
        SELECT ${f}, ${g}
        FROM organization
        WHERE NOT EXISTS (SELECT 1 FROM existing_account)
          AND NOT EXISTS (SELECT 1 FROM prior_person)
        RETURNING id
      ),
      target_person AS (
        SELECT id FROM prior_person
        UNION ALL
        SELECT id FROM created_person
      ),
      account AS (
        INSERT INTO v9.user_accounts (person_id, email, password_hash, status, email_verified_at, must_change_password, password_changed_at)
        SELECT target_person.id, ${g}, ${a}, 'active', now(), false, now()
        FROM target_person
        WHERE NOT EXISTS (SELECT 1 FROM existing_account)
        RETURNING id
      ),
      assignment AS (
        INSERT INTO v9.role_assignments (organization_id, user_id, role_key, scope_kind)
        SELECT organization.id, account.id, 'member', 'self'
        FROM organization CROSS JOIN account
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, account.id, 'user_account.created', 'user_account', account.id::text,
          jsonb_build_object('email', ${g}::text, 'registered_via', 'public_registration', 'role_key', 'member')
        FROM organization CROSS JOIN account
        RETURNING id
      )
      SELECT
        (SELECT id FROM account) AS created_account_id,
        (SELECT id FROM existing_account) AS existing_account_id,
        (SELECT id FROM organization) AS organization_id
    `;k="rows";let l=(0,c._)(j);if(!l[0]?.organization_id)return{ok:!1,message:"Pendaftaran sedang tidak tersedia. Coba kembali beberapa saat lagi."};if(!l[0].created_account_id)return{ok:!1,message:"Email sudah terdaftar. Silakan masuk dengan kata sandi Anda."};k="login";let m=await (0,e.N)({error:""},b);return{ok:!0,name:f,message:m?.error?"Akun Anda berhasil dibuat, tetapi auto-masuk gagal. Silakan masuk dengan email dan kata sandi Anda.":"Akun Anda berhasil dibuat dan siap digunakan."}}catch(a){if(a&&"object"==typeof a&&"digest"in a)throw a;return console.error("[register] Registration service failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError","stage:",k),{ok:!1,message:"Layanan pendaftaran sedang tidak tersedia. Coba kembali beberapa saat lagi."}}}(0,f.ensureServerEntryExports)([g]),(0,b.registerServerReference)(g,"6022c7a555babc99ed21ec72a421bd93880fdcc100",null);var h=a.i(78639),i=a.i(70852);async function j(a,b){let c=String(b.get("nama")??"").trim().replace(/\s+/g," "),d=String(b.get("password")??""),e=String(b.get("password_confirmation")??""),f="on"===b.get("setuju_syarat")||"true"===b.get("setuju_syarat");if(c.length<3||c.length>160)return{ok:!1,message:"Nama lengkap harus terdiri dari 3–160 karakter."};if(d.length<12||d.length>256)return{ok:!1,message:"Kata sandi minimal 12 karakter."};if(d!==e)return{ok:!1,message:"Ulangi kata sandi harus sama persis."};if(!f)return{ok:!1,message:"Persetujuan Syarat & Ketentuan wajib dicentang."};b.set("setuju","on"),b.get("minat")||b.set("minat","komunitas");let j=await (0,h.P)({ok:!1,message:""},b);if(!j.ok)return{ok:!1,message:j.message};let k=await g({ok:!1,message:""},b);if(k.ok)try{await (0,i.P)({email:String(b.get("email")??"").trim().toLowerCase()})}catch(a){console.warn("[gabung-registration] anggota_komunitas belum tercatat",a instanceof Error?a.name:"UnknownError")}return{ok:!0,name:j.name,ref:j.ref,email:j.email,akunAktif:k.ok,message:k.ok?`${j.message} Akun Anda juga sudah aktif — silakan masuk kapan saja.`:`${j.message} Catatan pembuatan akun: ${k.message}`}}(0,f.ensureServerEntryExports)([j]),(0,b.registerServerReference)(j,"60a28b661ea18fae070cbc9d2264c9bab3c98ae49c",null);var k=a.i(10848);a.s(["6015d2cca26b81c1fdf198c23f6e6bdcbc27b946fb",()=>k.e,"6031ba18498cac423dba38a01c83ef207cdd27da27",()=>e.N,"60a28b661ea18fae070cbc9d2264c9bab3c98ae49c",0,j],68284)}];

//# sourceMappingURL=_next-internal_server_app_masuk_page_actions_1zd1py18csj-d.js.map