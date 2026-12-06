module.exports=[78639,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(61469),e=a.i(92949),f=a.i(6197),g=a.i(16988);async function h(a,b){let c=(0,g.z)(),d=e.f.createTransport({host:"smtp.gmail.com",port:c.port,secure:465===c.port,requireTLS:!0,tls:{minVersion:"TLSv1.2",rejectUnauthorized:!0},auth:{user:c.user,pass:c.password},connectionTimeout:1e4,greetingTimeout:1e4,socketTimeout:15e3,logger:!1,debug:!1});try{let e=function(a,b,c){if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a)||a.length>254||!/^[a-f0-9]{64}$/.test(b))throw Error("Invalid community registration message");let d=`${c}/verifikasi-email/${b}`,e=f.z;return{to:a,subject:"Verifikasi email pendaftaran Kontributor — Srikandi Buana",text:`Terima kasih telah mendaftar sebagai Kontributor Srikandi Buana.

Buka tautan berikut untuk memverifikasi alamat email Anda:
${d}

Tautan berlaku 48 jam dan hanya sekali pakai. Setelah diverifikasi, Anda otomatis tercatat sebagai Kontributor. Status Kontributor BUKAN keanggotaan resmi — bila kelak ingin menjadi anggota resmi atau mitra, Anda dapat memilihnya setelah terdaftar.

Jika Anda tidak merasa mendaftar, jangan buka tautannya dan hubungi Sekretariat. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. Pendaftaran tidak memerlukan pembayaran.

${(0,f.I)(c)}`,html:(0,f.O)({origin:c,preheader:"Verifikasi alamat email pendaftaran Kontributor Anda. Tautan berlaku 48 jam, sekali pakai.",category:"PENDAFTARAN KONTRIBUTOR",contentHtml:`<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Verifikasi email pendaftaran Kontributor Anda.</h1><p style="font-size:15px;line-height:1.8">Terima kasih telah mendaftar sebagai Kontributor Srikandi Buana. Buka tautan berikut untuk memverifikasi alamat email Anda.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:#f4f7f2;border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Tautan berlaku <strong>48 jam</strong> dan hanya <strong>sekali pakai</strong>. Setelah diverifikasi, Anda <strong>otomatis tercatat sebagai Kontributor</strong>. Status Kontributor <strong>BUKAN keanggotaan resmi</strong> — setelah terdaftar Anda dapat mengajukan Keanggotaan Resmi atau mendaftar sebagai Mitra &amp; Pemangku Kepentingan.</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0"><tr><td style="border-radius:8px;background:#143d2b"><a href="${e(d)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-bold">Verifikasi email sekarang →</a></td></tr></table><p style="font-size:12px;line-height:1.8;color:#647368;word-break:break-all">Jika tombol tidak terbuka, salin tautan ini:<br>${e(d)}</p>`,footerHtml:'<p style="margin:0">Tidak merasa mendaftar? Abaikan tautannya dan hubungi Sekretariat. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. <strong>Pendaftaran tidak memerlukan pembayaran.</strong></p>'})}}(a,b,c.origin),g=await d.sendMail({...e,from:{name:"Sekretariat Srikandi Buana",address:c.user}});return g.accepted.some(b=>b.toLowerCase()===a.toLowerCase())&&0===g.rejected.length}catch{return console.warn("[community-registration-mail] SMTP did not confirm acceptance"),!1}finally{d.close()}}async function i(a){let b=(0,g.z)(),c=e.f.createTransport({host:"smtp.gmail.com",port:b.port,secure:465===b.port,requireTLS:!0,tls:{minVersion:"TLSv1.2",rejectUnauthorized:!0},auth:{user:b.user,pass:b.password},connectionTimeout:1e4,greetingTimeout:1e4,socketTimeout:15e3,logger:!1,debug:!1});try{await c.sendMail({from:{name:"Sistem Srikandi Buana",address:b.user},to:b.user,subject:"[Diagnostik] Galat pendaftaran Kontributor",text:`Jejak galat persistensi pendaftaran:

${a}

Waktu: ${new Date().toISOString()}`})}catch{}finally{c.close()}}var j=a.i(13095);let k="v1-syarat-ketentuan-2026-12-06",l=new Set(["kegiatan","belajar","kontribusi","relawan","komunitas","lainnya"]),m=new Set(["ngo","yayasan-internasional","perusahaan","kementerian","pemerintah-daerah","lembaga","pendukung"]),n=new Set(["nasional","daerah","internasional"]);function o(a){let b=a.replace(/\D/g,"");return b.startsWith("62")?b:b.startsWith("0")?"62"+b.slice(1):b.startsWith("8")?"62"+b:b}let p=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;async function q(a,b){let e=String(b.get("nama")??"").trim().replace(/\s+/g," "),f=String(b.get("email")??"").trim().toLowerCase(),g=String(b.get("telepon")??"").trim(),j=String(b.get("minat")??"").trim(),m=String(b.get("catatan")??"").trim(),n="on"===b.get("setuju_syarat")||"true"===b.get("setuju_syarat"),q=String(b.get("website")??"").trim(),r=e.toLowerCase(),s=o(g||f);if(q.length>0)return{ok:!1,message:"Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali."};if(e.length<2||e.length>160)return{ok:!1,message:"Nama harus terdiri dari 2–160 karakter."};if(!p.test(f)||f.length>254)return{ok:!1,message:"Alamat email tidak valid."};if(g&&(g.length<8||g.length>20))return{ok:!1,message:"Nomor telepon tidak valid."};if(!l.has(j))return{ok:!1,message:"Pilihan minat partisipasi tidak dikenali."};if(m.length>1e3)return{ok:!1,message:"Catatan maksimal 1.000 karakter."};if(!n)return{ok:!1,message:"Persetujuan Syarat & Ketentuan wajib dicentang."};let t=(0,c.randomBytes)(32).toString("hex"),u=(0,c.createHash)("sha256").update(t).digest("hex");try{let a=(0,d.y)(),b=await a`
      WITH organization AS MATERIALIZED (
        SELECT id FROM v9.organizations
        WHERE slug = 'srikandi-buana' AND status = 'active'
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':community-interest:' || ${r} || ':' || ${s}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.community_interests AS existing
          INNER JOIN organization ON organization.id = existing.organization_id
          WHERE lower(btrim(existing.full_name)) = ${r}
            AND existing.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      submitted AS (
        INSERT INTO v9.community_interests (
          organization_id, full_name, email, phone, participation_area, message,
          consent_version, consented_at, email_token_hash, email_token_expires_at
        )
        SELECT organization.id, ${e}, ${f}, ${g||null}, ${j}, ${m||null},
          ${k}, now(), ${u}, now() + interval '48 hours'
        FROM organization
        CROSS JOIN lock_key
        WHERE NOT (SELECT rate_limited FROM recent_submission)
        RETURNING id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, NULL, 'community_interest.submitted', 'community_interest',
          'community-interest:' || submitted.id::text,
          jsonb_build_object('reference_no', submitted.reference_no, 'participation_area', ${j}::text,
            'note', 'jalur komunitas & partisipasi — bukan keanggotaan resmi')
        FROM submitted
        INNER JOIN organization ON true
        RETURNING 1
      )
      SELECT
        (SELECT rate_limited FROM recent_submission) AS rate_limited,
        (SELECT reference_no FROM submitted) AS reference_no
    `,c=Array.isArray(b)?b:b.rows,i=c?.[0];if(i?.rate_limited)return{ok:!1,message:"Pengiriman terlalu cepat. Tunggu beberapa menit lalu coba kembali."};if(!i?.reference_no)return{ok:!1,message:"Pencatatan belum tersimpan. Silakan coba lagi."};let l=!1;try{l=await h(f,t)}catch{l=!1}return{ok:!0,name:e,ref:i.reference_no,email:f,message:l?`Pendaftaran Anda tersimpan (ref ${i.reference_no}). Buka tautan verifikasi yang kami kirim ke ${f} — berlaku 48 jam, sekali pakai. Setelah diverifikasi, Anda otomatis tercatat sebagai Kontributor. Status Kontributor bukan keanggotaan resmi.`:`Pendaftaran Anda tersimpan (ref ${i.reference_no}), tetapi email verifikasi belum dapat dikirim saat ini. Tunggu beberapa saat lalu daftar kembali, atau hubungi Sekretariat untuk verifikasi manual. Status Kontributor bukan keanggotaan resmi.`}}catch(c){console.error("[community-interest] Persistence failed:",c);let a=[c?.code,c?.message,c?.detail].filter(Boolean).join(" | ").slice(0,500),b=(c?.code||c?.message||"unknown").replace(/[^a-zA-Z0-9]/g,"").slice(0,8).toUpperCase()||"UNKNOWN";try{let b=(0,d.y)();await b`
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT id, NULL, 'community_interest.persistence_error', 'community_interest',
          ${"trace:"+Date.now().toString(36)},
          jsonb_build_object('trace', ${a}::text)
        FROM v9.organizations WHERE slug = 'srikandi-buana' LIMIT 1
      `}catch{}try{await i(a||"tanpa detail")}catch{}return{ok:!1,message:`Pendaftaran belum dapat disimpan saat ini (kode ${b}). Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat.`}}}async function r(a,b){let c=String(b.get("lembaga")??"").trim().replace(/\s+/g," "),e=String(b.get("jenis")??"").trim(),f=String(b.get("kontak")??"").trim().replace(/\s+/g," "),g=String(b.get("jabatan")??"").trim(),h=String(b.get("email")??"").trim().toLowerCase(),i=String(b.get("telepon")??"").trim(),j=String(b.get("keterlibatan")??"").trim().replace(/\s+/g," "),l=String(b.get("wilayah")??"").trim(),q=String(b.get("kewenangan")??"").trim(),r=String(b.get("komitmen")??"").trim(),s="on"===b.get("setuju_syarat")||"true"===b.get("setuju_syarat"),t=String(b.get("website")??"").trim(),u=c.toLowerCase(),v=o(i||h);if(t.length>0)return{ok:!1,message:"Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali."};if(c.length<2||c.length>240)return{ok:!1,message:"Nama lembaga harus terdiri dari 2–240 karakter."};if(!m.has(e))return{ok:!1,message:"Jenis lembaga tidak dikenali."};if(f.length<2||f.length>160)return{ok:!1,message:"Nama kontak harus terdiri dari 2–160 karakter."};if(g.length>160)return{ok:!1,message:"Jabatan maksimal 160 karakter."};if(!p.test(h)||h.length>254)return{ok:!1,message:"Alamat email tidak valid."};if(i&&(i.length<8||i.length>20))return{ok:!1,message:"Nomor telepon tidak valid."};if(j.length<2||j.length>500)return{ok:!1,message:"Bentuk keterlibatan harus terdiri dari 2–500 karakter."};if(!n.has(l))return{ok:!1,message:"Wilayah kerja tidak dikenali."};if(q.length>1e3||r.length>1e3)return{ok:!1,message:"Catatan kewenangan/komitmen maksimal 1.000 karakter."};if(!s)return{ok:!1,message:"Persetujuan Syarat & Ketentuan wajib dicentang."};try{let a=(0,d.y)(),b=await a`
      WITH organization AS MATERIALIZED (
        SELECT id FROM v9.organizations
        WHERE slug = 'srikandi-buana' AND status = 'active'
        LIMIT 1
      ),
      lock_key AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(organization.id::text || ':stakeholder-interest:' || ${u} || ':' || ${v}, 0)
        ) AS acquired
        FROM organization
      ),
      recent_submission AS MATERIALIZED (
        SELECT EXISTS (
          SELECT 1
          FROM v9.stakeholder_interests AS existing
          INNER JOIN organization ON organization.id = existing.organization_id
          WHERE lower(btrim(existing.institution_name)) = ${u}
            AND existing.created_at >= now() - interval '15 minutes'
        ) AS rate_limited
        FROM organization
        CROSS JOIN lock_key
      ),
      submitted AS (
        INSERT INTO v9.stakeholder_interests (
          organization_id, institution_name, institution_type, contact_name, contact_role,
          email, phone, involvement_form, working_area, authority_notes, commitment_notes,
          consent_version, consented_at
        )
        SELECT organization.id, ${c}, ${e}, ${f}, ${g||null},
          ${h}, ${i||null}, ${j}, ${l}, ${q||null}, ${r||null},
          ${k}, now()
        FROM organization
        CROSS JOIN lock_key
        WHERE NOT (SELECT rate_limited FROM recent_submission)
        RETURNING id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization.id, NULL, 'stakeholder_interest.submitted', 'stakeholder_interest',
          'stakeholder-interest:' || submitted.id::text,
          jsonb_build_object('reference_no', submitted.reference_no, 'institution_type', ${e}::text,
            'working_area', ${l}::text, 'note', 'jalur mitra & pemangku kepentingan — dicatat terpisah')
        FROM submitted
        INNER JOIN organization ON true
        RETURNING 1
      )
      SELECT
        (SELECT rate_limited FROM recent_submission) AS rate_limited,
        (SELECT reference_no FROM submitted) AS reference_no
    `,m=Array.isArray(b)?b:b.rows,n=m?.[0];if(n?.rate_limited)return{ok:!1,message:"Pengiriman terlalu cepat. Tunggu beberapa menit lalu coba kembali."};if(!n?.reference_no)return{ok:!1,message:"Pencatatan belum tersimpan. Silakan coba lagi."};return{ok:!0,name:c,ref:n.reference_no,message:`Keterlibatan lembaga Anda tercatat (ref ${n.reference_no}) dan dicatat secara terpisah dari keanggotaan. Tim kami akan meninjau bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen sebelum menindaklanjuti.`}}catch(a){return console.error("[stakeholder-interest] Persistence failed:",a),{ok:!1,message:"Pendaftaran belum dapat disimpan saat ini. Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat."}}}(0,j.ensureServerEntryExports)([q,r]),(0,b.registerServerReference)(q,"602b4798781ace53b935e63827603430813afa7a21",null),(0,b.registerServerReference)(r,"60a0c892f7fb975d8d3c05ff4cbabf6f3edf8e59df",null),a.s(["P",0,q,"K",0,r],78639)}];

//# sourceMappingURL=src_app_actions_registration-pathways_ts_1n6gaui0ipet3._.js.map