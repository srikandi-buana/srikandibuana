module.exports=[44181,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(61469),e=a.i(21564),f=a.i(13095);let g=new Set(["pertanian","pelatihan","usaha","organisasi"]),h=new Set(["baru","1-3","4-10","10+"]);async function i(a,b){let f,i=String(b.get("nama")??"").trim().replace(/\s+/g," "),j=String(b.get("telepon")??"").trim(),k=String(b.get("alamat")??"").trim(),l=String(b.get("kegiatan")??"").trim(),m=String(b.get("pengalaman")??"").trim(),n=String(b.get("catatan")??"").trim(),o=String(b.get("email")??"").trim().toLowerCase(),p="on"===b.get("setuju")||"true"===b.get("setuju"),q=String(b.get("website")??"").trim(),r=(f=j.replace(/\D/g,"")).startsWith("62")?f:f.startsWith("0")?"62"+f.slice(1):f.startsWith("8")?"62"+f:f,s=i.toLowerCase();if(q.length>0)return{ok:!1,message:"Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali."};if(i.length<3||i.length>160)return{ok:!1,message:"Nama lengkap harus terdiri dari 3–160 karakter."};if(!/^[0-9+\-\s()]{8,20}$/.test(j)||r.length<8)return{ok:!1,message:"Nomor WhatsApp tidak valid."};if(k.length<5||k.length>500)return{ok:!1,message:"Alamat harus terdiri dari 5–500 karakter."};if(!g.has(l))return{ok:!1,message:"Pilihan kegiatan tidak dikenali."};if(!h.has(m))return{ok:!1,message:"Pilihan pengalaman tani tidak dikenali."};if(n.length>1e3)return{ok:!1,message:"Catatan maksimal 1.000 karakter."};if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(o)||o.length>254)return{ok:!1,message:"Alamat email tidak valid."};if(!p)return{ok:!1,message:"Persetujuan pemrosesan data wajib dicentang."};try{let a=(0,c.randomBytes)(32).toString("hex"),b=(0,c.createHash)("sha256").update(a).digest("hex"),f=(0,d.y)(),g=await f`
      WITH organization AS MATERIALIZED (
        SELECT id
        FROM v9.organizations
        WHERE slug = 'srikandi-buana'
          AND status = 'active'
          AND NOT EXISTS (SELECT 1 FROM v9.system_settings
            WHERE organization_id = v9.organizations.id AND setting_key = 'public_site' AND visibility = 'public'
              AND setting_value #> '{features,membershipInterest}' = 'false'::jsonb)
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':membership-interest:' || ${r} || ':' || ${s}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.membership_interests AS existing
          INNER JOIN organization
            ON organization.id = existing.organization_id
          CROSS JOIN LATERAL (
            SELECT regexp_replace(existing.phone, '[^0-9]', '', 'g') AS digits
          ) AS phone_digits
          WHERE lower(btrim(existing.applicant_name)) = ${s}
            AND (
            CASE
              WHEN phone_digits.digits LIKE '0%' THEN '62' || substring(phone_digits.digits FROM 2)
              WHEN phone_digits.digits LIKE '8%' THEN '62' || phone_digits.digits
              ELSE phone_digits.digits
            END
          ) = ${r}
            AND existing.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      submitted AS (
        INSERT INTO v9.membership_interests (
          organization_id,
          applicant_name,
          phone,
          address,
          interest_area,
          experience_level,
          message,
          status,
          consent_version,
          consented_at,
          source,
          email,
          email_token_hash,
          email_token_expires_at
        )
        SELECT
          organization.id,
          ${i},
          ${j},
          ${k},
          ${l},
          ${m},
          NULLIF(${n}, ''),
          'submitted',
          ${"v9.1-membership-interest-2026-11-23"},
          now(),
          'website',
          ${o},
          ${b},
          now() + interval '48 hours'
        FROM organization
        CROSS JOIN recent_submission
        WHERE recent_submission.rate_limited = false
        RETURNING id, reference_no, organization_id
      ),
      queued AS (
        INSERT INTO v9.outbox_events (
          organization_id,
          event_type,
          dedupe_key,
          payload
        )
        SELECT
          submitted.organization_id,
          'membership.interest.submitted',
          'membership-interest:' || submitted.id::text,
          jsonb_build_object(
            'membership_interest_id', submitted.id,
            'reference_no', submitted.reference_no
          )
        FROM submitted
        RETURNING id
      )
      SELECT
        submitted.reference_no,
        recent_submission.rate_limited
      FROM recent_submission
      LEFT JOIN submitted ON true
      LEFT JOIN queued ON true
    `,h=(Array.isArray(g)?g:g.rows)[0];if(h?.rate_limited)return{ok:!1,message:"Pengajuan dengan nomor WhatsApp ini baru saja diterima. Silakan tunggu 15 menit sebelum mengirim kembali."};if(!h?.reference_no)throw Error("Membership interest insert returned no reference.");let p=!1;try{p=await (0,e.f)(o,a)}catch{p=!1}return{ok:!0,name:i.split(" ")[0],ref:h.reference_no,message:p?`Minat bergabung Anda tersimpan (ref ${h.reference_no}). Buka tautan verifikasi yang kami kirim ke ${o} — email harus diverifikasi sebelum pengajuan ditindaklanjuti. Verifikasi email tidak menjadikan Anda anggota aktif.`:`Minat bergabung Anda tersimpan (ref ${h.reference_no}), tetapi email verifikasi belum dapat dikirim otomatis. Hubungi Sekretariat untuk verifikasi email. Verifikasi email tidak menjadikan Anda anggota aktif.`}}catch(a){return console.error("[membership-interest] Persistence failed:",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{ok:!1,message:"Pengajuan belum dapat disimpan karena layanan sedang tidak tersedia. Data Anda belum tercatat; silakan coba kembali."}}}(0,f.ensureServerEntryExports)([i]),(0,b.registerServerReference)(i,"600ac53e2c0c1f1e196ef9a3d43484d52d8173bb6b",null),a.s(["f",0,i])}];

//# sourceMappingURL=src_app_actions_forms_ts_0gnfahcmmqeku._.js.map