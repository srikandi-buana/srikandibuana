module.exports=[85697,a=>{"use strict";var b=a.i(19789),c=a.i(37936),d=a.i(18558),e=a.i(50286),f=a.i(61469),g=a.i(49529),h=a.i(72288),i=a.i(8917),j=a.i(13095);function k(a){let b=a.trim();return b.startsWith("/")&&!b.startsWith("//")&&!b.includes("\\")||/^https:\/\/[^\s]+$/i.test(b)||/^mailto:[^\s@]+@[^\s@]+$/i.test(b)||/^tel:\+?[0-9-]{6,20}$/i.test(b)}async function l(a,b){let c,j=await (0,g.H)("cms:publish"),l=String(b.get("settings_json")??"");if(!l||l.length>12e4)return{ok:!1,message:"Data pengaturan tidak valid atau terlalu besar."};try{c=(0,i.m)(JSON.parse(l))}catch{return{ok:!1,message:"Pengaturan tidak dapat dibaca. Periksa kembali isinya."}}let m=function(a){for(let[b,c,d]of[["Nama situs",a.identity.siteName,100],["Tagline",a.identity.tagline,180],["Eyebrow beranda",a.hero.eyebrow,100],["URL foto banner",a.hero.imageUrl,500],["Teks alternatif foto banner",a.hero.imageAlt,180],["Label tombol utama",a.hero.primaryLabel,80],["Label tombol kedua",a.hero.secondaryLabel,80],["Logo",a.identity.logoUrl,500],["Nama kredit",a.identity.creditName,100],["Baris kredit",a.identity.creditLine,240],["Judul utama",a.hero.title,140],["Subjudul",a.hero.subtitle,180],["Deskripsi utama",a.hero.description,700],["Teks pengumuman",a.announcement.text,300],["Alamat email",a.contact.email,254],["Nomor telepon",a.contact.phone,30],["Nomor WhatsApp",a.contact.whatsapp,30],["Alamat sekretariat",a.contact.address,500],["Tagline navigasi",a.navigation.tagline,160],["Jam layanan",a.contact.officeHours,180],["Teks hak cipta",a.footer.copyrightText,180],["Pengantar profil",a.profileContent.intro,1200],["Visi organisasi",a.profileContent.vision,1e3],["URL peta",a.profileContent.mapUrl,1e3],["Pengantar galeri",a.profileContent.galleryIntro,600],["Keterangan visual",a.profileContent.heroCredit,180]])if("string"!=typeof c||c.length>d)return b+" melebihi batas karakter.";if(a.identity.siteName.trim().length<2)return"Nama situs wajib diisi.";if(!Array.isArray(a.profileContent.missions)||a.profileContent.missions.length>12||a.profileContent.missions.some(a=>"string"!=typeof a||a.length>500))return"Daftar misi tidak valid atau melebihi 12 butir (maksimal 500 karakter per butir).";if(a.profileContent.mapUrl&&!/^https:\/\/\S+$/i.test(a.profileContent.mapUrl))return"Tautan peta harus berupa URL HTTPS yang valid.";if(Object.values(a.features).some(a=>"boolean"!=typeof a)||Object.values(a.home).some(a=>"boolean"!=typeof a))return"Status pengaktifan fitur dan bagian beranda harus berupa pilihan aktif/nonaktif.";if([a.navigation.showSearch,a.navigation.showContact,a.navigation.showLogin,a.footer.showSocial,a.footer.showCredit,a.footer.showCopyright,a.announcement.enabled].some(a=>"boolean"!=typeof a))return"Pengaturan tampilan situs tidak valid.";if(!k(a.identity.logoUrl))return"Alamat logo harus berupa path situs atau URL HTTPS.";if(!["cinematic","split","editorial","minimal"].includes(a.hero.variant))return"Gaya banner tidak valid.";if(!(a.hero.imageUrl.startsWith("/")&&!a.hero.imageUrl.startsWith("//"))&&!/^https:\/\/[^\s]+$/i.test(a.hero.imageUrl))return"Foto banner harus berupa lokasi di situs ini atau URL HTTPS.";if(a.hero.imageAssetId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a.hero.imageAssetId))return"Referensi foto banner tidak valid.";if(a.contact.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.contact.email))return"Format email situs tidak valid.";if(!k(a.hero.primaryHref)||!k(a.hero.secondaryHref))return"Tautan tombol beranda tidak valid.";if(!Array.isArray(a.navigation.groups)||a.navigation.groups.length>16)return"Jumlah kelompok menu tidak valid.";if(!Array.isArray(a.footer.groups)||a.footer.groups.length>12)return"Jumlah kelompok footer tidak valid.";if(!Array.isArray(a.socials)||a.socials.length>12)return"Jumlah kanal sosial tidak valid.";let b=a.navigation.groups,c=a.footer.groups,d=[...b.flatMap(a=>(a.columns??[]).flatMap(a=>a.items??[])),...c.flatMap(a=>a.items??[])];if(d.length>180)return"Jumlah tautan situs melebihi batas.";for(let a of b)if(!a.feature||!k(a.feature.href)||"string"!=typeof a.feature.title||a.feature.title.length>120||"string"!=typeof a.feature.body||a.feature.body.length>240)return"Konten panel kelompok menu tidak valid.";for(let a of d){if("string"!=typeof a.label||!a.label.trim()||a.label.length>80)return"Label tautan wajib diisi dan maksimal 80 karakter.";if("string"!=typeof a.href||!k(a.href))return"Tautan "+a.label+" tidak valid.";if("string"!=typeof a.desc||a.desc.length>180)return"Deskripsi "+a.label+" terlalu panjang."}let e=new Set(["instagram","youtube","facebook","whatsapp","tiktok","email"]);for(let b of a.socials)if(!e.has(b.platform)||!b.href||!k(b.href))return"Alamat atau jenis salah satu kanal sosial tidak valid.";return null}(c);if(m)return{ok:!1,message:m};if(c.hero.imageAssetId){if(!(0,h._)(j,"files:manage"))return{ok:!1,message:"Akun ini tidak berwenang menerbitkan foto banner organisasi."};try{let a=(0,f.y)();if(!(0,f._)(await a`
        SELECT id::text AS id
        FROM v9.file_assets
        WHERE id = ${c.hero.imageAssetId}
          AND organization_id = ${j.organizationId}
          AND status = 'active'
          AND scope_kind = 'organization'
          AND category = 'public-site-banner'
          AND mime_type IN ('image/jpeg', 'image/png', 'image/webp')
        LIMIT 1
      `)[0])return{ok:!1,message:"Foto banner tidak ditemukan, bukan berkas gambar yang didukung, atau bukan milik organisasi."}}catch{return{ok:!1,message:"Foto banner belum dapat diverifikasi. Pengaturan sebelumnya tetap berlaku."}}}try{let a=(0,f.y)(),{profileContent:b,...d}=c,e=await a`WITH existing AS MATERIALIZED (
         SELECT setting_key, setting_value FROM v9.system_settings
         WHERE organization_id = ${j.organizationId}
           AND setting_key IN ('public_site', 'public_profile_content')
       ),
       saved_site AS (
         INSERT INTO v9.system_settings (organization_id, setting_key, setting_value, visibility, updated_by, updated_at)
         VALUES (${j.organizationId}, 'public_site', ${JSON.stringify(d)}::jsonb, 'public', ${j.userId}, now())
         ON CONFLICT (organization_id, setting_key) DO UPDATE SET
           setting_value = EXCLUDED.setting_value, visibility = 'public',
           updated_by = EXCLUDED.updated_by, updated_at = now()
         RETURNING id, organization_id, setting_value
       ),
       saved_profile AS (
         INSERT INTO v9.system_settings (organization_id, setting_key, setting_value, visibility, updated_by, updated_at)
         VALUES (${j.organizationId}, 'public_profile_content', ${JSON.stringify(b)}::jsonb, 'public', ${j.userId}, now())
         ON CONFLICT (organization_id, setting_key) DO UPDATE SET
           setting_value = EXCLUDED.setting_value, visibility = 'public',
           updated_by = EXCLUDED.updated_by, updated_at = now()
         RETURNING id, organization_id, setting_value
       ),
       audit_site AS (
         INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
         SELECT saved_site.organization_id, ${j.userId}, 'public_site.settings.updated',
           'system_setting', 'public_site',
           (SELECT setting_value FROM existing WHERE setting_key = 'public_site'), saved_site.setting_value
         FROM saved_site RETURNING id
       ),
       audit_profile AS (
         INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
         SELECT saved_profile.organization_id, ${j.userId}, 'public_profile_content.settings.updated',
           'system_setting', 'public_profile_content',
           (SELECT setting_value FROM existing WHERE setting_key = 'public_profile_content'), saved_profile.setting_value
         FROM saved_profile RETURNING id
       )
       SELECT saved_site.id::text AS id FROM saved_site
       CROSS JOIN saved_profile CROSS JOIN audit_site CROSS JOIN audit_profile`;if(!(0,f._)(e).length)return{ok:!1,message:"Pengaturan belum tersimpan. Muat ulang dan coba kembali."}}catch(a){return console.error("[public-site-settings] Save failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{ok:!1,message:"Pengaturan situs belum dapat disimpan. Data sebelumnya tetap digunakan."}}return(0,e.M)("public-site-settings"),(0,d.revalidatePath)("/","layout"),(0,d.revalidatePath)("/api/public-site/banner"),(0,d.revalidatePath)("/profil"),(0,d.revalidatePath)("/galeri"),(0,d.revalidatePath)("/studio/website"),{ok:!0,message:"Pengaturan situs tersimpan dan berlaku untuk pengunjung setelah halaman diperbarui."}}(0,j.ensureServerEntryExports)([l]),(0,c.registerServerReference)(l,"60076a8c18fca0f649356d48080b398c78144d97ad",null);var m=a.i(48467);async function n(a,b){let c,h=await (0,g.H)("cms:publish"),i=String(b.get("policies_json")??"");if(!i||i.length>36e4)return{ok:!1,message:"Data kebijakan tidak valid atau terlalu besar."};try{c=(0,m.K)(JSON.parse(i))}catch{return{ok:!1,message:"Dokumen kebijakan tidak dapat dibaca. Periksa kembali isinya."}}let j=function(a){if("boolean"!=typeof a.enabled)return"Status fitur kebijakan tidak valid.";if(!Array.isArray(a.documents)||a.documents.length>24)return"Jumlah dokumen kebijakan melebihi batas.";let b=new Set,c=new Set,d=0;for(let e of a.documents){if(!e.id||b.has(e.id))return"ID dokumen kebijakan harus unik.";if(b.add(e.id),!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.slug)||c.has(e.slug))return"Slug URL wajib unik dan hanya berisi huruf kecil, angka, serta tanda hubung.";if(c.add(e.slug),!e.title.trim()||e.title.length>140||e.category.length>80||e.summary.length>700||!e.version.trim()||e.version.length>30)return"Judul, kategori, ringkasan, atau versi salah satu dokumen tidak valid.";if(e.effectiveDate&&!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(e.effectiveDate))return"Tanggal berlaku harus menggunakan format YYYY-MM-DD.";if(!["draft","published","inactive"].includes(e.status))return"Status dokumen tidak valid.";if(!Array.isArray(e.sections)||e.sections.length>30)return"Jumlah bagian dokumen melebihi batas.";let a=new Set;for(let b of e.sections){if(!b.id||a.has(b.id)||!b.heading.trim()||b.heading.length>120||"string"!=typeof b.body||b.body.length>15e3)return"Judul atau isi salah satu bagian dokumen tidak valid.";a.add(b.id),d+=b.body.length}if("published"===e.status&&0===e.sections.length)return"Dokumen berstatus Terbit harus memiliki sedikitnya satu bagian isi.";d+=e.title.length+e.summary.length}return d>24e4?"Total isi dokumen kebijakan melebihi batas penyimpanan.":null}(c);if(j)return{ok:!1,message:j};try{let a=(0,f.y)(),b=await a`WITH existing AS MATERIALIZED (
        SELECT setting_value
        FROM v9.system_settings
        WHERE organization_id = ${h.organizationId}
          AND setting_key = 'public_policies'
        LIMIT 1
      ),
      saved AS (
        INSERT INTO v9.system_settings (
          organization_id, setting_key, setting_value, visibility, updated_by, updated_at
        )
        VALUES (
          ${h.organizationId},
          'public_policies',
          ${JSON.stringify(c)}::jsonb,
          'public',
          ${h.userId},
          now()
        )
        ON CONFLICT (organization_id, setting_key)
        DO UPDATE SET
          setting_value = EXCLUDED.setting_value,
          visibility = 'public',
          updated_by = EXCLUDED.updated_by,
          updated_at = now()
        RETURNING id, organization_id, setting_value
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT saved.organization_id, ${h.userId},
          'public_policies.settings.updated', 'system_setting', 'public_policies',
          existing.setting_value, saved.setting_value
        FROM saved
        LEFT JOIN existing ON true
        RETURNING id
      )
      SELECT saved.id::text AS id
      FROM saved
      INNER JOIN audit ON true`;if(!(0,f._)(b).length)return{ok:!1,message:"Dokumen belum tersimpan. Muat ulang dan coba kembali."}}catch(a){return console.error("[public-policies] Save failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{ok:!1,message:"Kebijakan belum dapat disimpan. Data sebelumnya tetap digunakan."}}return(0,e.M)("public-policies"),(0,d.revalidatePath)("/","layout"),(0,d.revalidatePath)("/kebijakan"),(0,d.revalidatePath)("/studio/website"),{ok:!0,message:"Dokumen kebijakan tersimpan. Perubahan publik berlaku setelah halaman diperbarui."}}(0,j.ensureServerEntryExports)([n]),(0,c.registerServerReference)(n,"60025c3ed31e62e4605a3397055ccae8f966691563",null);var o=a.i(28581);async function p(a,b){let c,e=await (0,g.H)("cms:publish"),h=String(b.get("content_json")??"");if(!h||h.length>24e3)return{ok:!1,message:"Data teks halaman masuk tidak valid atau terlalu besar."};try{c=(0,o.z)(JSON.parse(h))}catch{return{ok:!1,message:"Data teks tidak dapat dibaca. Periksa kembali isinya."}}let i=function(a){for(let[b,c,d]of[["Label kembali",a.backLinkLabel,40],["Eyebrow panel",a.leftEyebrow,80],["Judul utama",a.leftTitle,180],["Deskripsi utama",a.leftDescription,500],["Eyebrow formulir",a.cardEyebrow,80],["Judul formulir",a.cardTitle,120],["Pengantar formulir",a.cardDescription,240],["Label email",a.emailLabel,50],["Placeholder email",a.emailPlaceholder,100],["Label kata sandi",a.passwordLabel,50],["Label tombol masuk",a.loginButtonLabel,40],["Label saat memeriksa akun",a.loginPendingLabel,60],["Catatan keamanan",a.securityNote,300],["Catatan kaki",a.footerNote,180]])if("string"!=typeof c||c.length>d)return b+" melebihi batas karakter.";if(!a.leftTitle.trim()||!a.cardTitle.trim()||!a.emailLabel.trim()||!a.passwordLabel.trim()||!a.loginButtonLabel.trim())return"Judul dan label utama halaman masuk wajib diisi.";if(!Array.isArray(a.highlights)||a.highlights.length>8)return"Jumlah poin manfaat maksimal 8.";for(let b of a.highlights)if(!b.id||"string"!=typeof b.title||!b.title.trim()||b.title.length>90||"string"!=typeof b.description||b.description.length>180)return"Setiap poin manfaat harus memiliki judul dan keterangan yang valid.";return null}(c);if(i)return{ok:!1,message:i};try{let a=(0,f.y)(),b=await a`
      WITH existing AS MATERIALIZED (
        SELECT setting_value
        FROM v9.system_settings
        WHERE organization_id = ${e.organizationId}
          AND setting_key = 'login_page_content'
      ),
      saved AS (
        INSERT INTO v9.system_settings
          (organization_id, setting_key, setting_value, visibility, updated_by, updated_at)
        VALUES
          (${e.organizationId}, 'login_page_content', ${JSON.stringify(c)}::jsonb,
           'public', ${e.userId}, now())
        ON CONFLICT (organization_id, setting_key) DO UPDATE SET
          setting_value = EXCLUDED.setting_value,
          visibility = 'public',
          updated_by = EXCLUDED.updated_by,
          updated_at = now()
        RETURNING id, organization_id, setting_value
      ),
      audited AS (
        INSERT INTO v9.audit_events
          (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT saved.organization_id, ${e.userId},
          'login_page_content.settings.updated', 'system_setting',
          'login_page_content',
          (SELECT setting_value FROM existing),
          saved.setting_value
        FROM saved
        RETURNING id
      )
      SELECT saved.id::text AS id
      FROM saved CROSS JOIN audited
    `;if(!(0,f._)(b).length)return{ok:!1,message:"Pengaturan belum tersimpan. Muat ulang halaman dan coba lagi."}}catch(a){return console.error("[login-page-content] Save failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{ok:!1,message:"Perubahan belum dapat disimpan. Tampilan lama tetap dipakai."}}return(0,d.revalidatePath)("/masuk"),(0,d.revalidatePath)("/studio/website"),{ok:!0,message:"Perubahan tersimpan dan langsung tampil di halaman login."}}(0,j.ensureServerEntryExports)([p]),(0,c.registerServerReference)(p,"6029136d0dd951ac1080381319ed2a480cf57d5197",null);let q=/^[a-z0-9]+(-[a-z0-9]+)*$/,r=new Set(["app","studio","portal","api","masuk","keluar","gabung","verifikasi-email","verifikasi-surat","aktivasi-anggota","profil","program","pelatihan","kegiatan","kabar","galeri","kemitraan","dokumen","faq","kontak","privasi","bantuan","kebijakan","produk","sitemap","robots","not-found","error","halaman"]);async function s(a,b){let c=await (0,g.H)("cms:publish"),h={pageId:String(b.get("id")??"").trim(),title:String(b.get("judul")??"").trim(),slug:String(b.get("slug")??"").trim().toLowerCase(),summary:String(b.get("ringkasan")??"").trim(),content:String(b.get("isi")??"").replace(/\r\n/g,"\n"),status:String(b.get("status")??"draft").trim(),note:String(b.get("catatan")??"").trim()},i=h.title.length<3||h.title.length>160?"Judul halaman wajib 3–160 karakter.":h.slug.length<2||h.slug.length>80||!q.test(h.slug)?"Alamat halaman (slug) hanya huruf kecil, angka, dan tanda hubung, panjang 2–80 karakter.":r.has(h.slug)?"Alamat halaman tersebut dipakai oleh rute sistem atau halaman bawaan. Pilih alamat lain.":h.summary.length>300?"Ringkasan maksimal 300 karakter.":h.content.trim()?h.content.length>5e4?"Isi halaman maksimal 50.000 karakter.":"draft"!==h.status&&"published"!==h.status?"Status halaman tidak dikenal.":h.note.length>200?"Catatan revisi maksimal 200 karakter.":null:"Isi halaman tidak boleh kosong.";if(i)return{ok:!1,message:i};try{let a=(0,f.y)();if(h.pageId){let b=await a`
        WITH saved AS (
          UPDATE v9.website_pages SET
            slug = ${h.slug}, title = ${h.title}, summary = ${h.summary||null},
            content = ${h.content}, status = ${h.status},
            updated_by = ${c.userId}, updated_at = now()
          WHERE id = ${h.pageId}::uuid AND organization_id = ${c.organizationId}
          RETURNING id
        ), revision AS (
          INSERT INTO v9.website_page_revisions (page_id, organization_id, revision, title, summary, content, status, change_note, created_by)
          SELECT saved.id, ${c.organizationId},
            (SELECT coalesce(max(previous.revision), 0) + 1 FROM v9.website_page_revisions AS previous WHERE previous.page_id = saved.id),
            ${h.title}, ${h.summary||null}, ${h.content}, ${h.status}, ${h.note||null}, ${c.userId}
          FROM saved RETURNING revision
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${c.organizationId}, ${c.userId}, 'website.page.updated', 'website_page', saved.id::text,
            jsonb_build_object('slug', ${h.slug}::text, 'title', ${h.title}::text, 'status', ${h.status}::text, 'revision', revision.revision)
          FROM saved, revision RETURNING id
        )
        SELECT saved.id::text AS id, revision.revision FROM saved, revision
      `;if(!(0,f._)(b).length)return{ok:!1,message:"Halaman tidak ditemukan atau sudah dihapus."}}else{let b=await a`
        WITH saved AS (
          INSERT INTO v9.website_pages (organization_id, slug, title, summary, content, status, created_by, updated_by)
          VALUES (${c.organizationId}, ${h.slug}, ${h.title}, ${h.summary||null}, ${h.content}, ${h.status}, ${c.userId}, ${c.userId})
          ON CONFLICT (organization_id, slug) DO NOTHING
          RETURNING id
        ), revision AS (
          INSERT INTO v9.website_page_revisions (page_id, organization_id, revision, title, summary, content, status, change_note, created_by)
          SELECT saved.id, ${c.organizationId}, 1, ${h.title}, ${h.summary||null}, ${h.content}, ${h.status}, ${h.note||null}, ${c.userId}
          FROM saved RETURNING revision
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${c.organizationId}, ${c.userId}, 'website.page.created', 'website_page', saved.id::text,
            jsonb_build_object('slug', ${h.slug}::text, 'title', ${h.title}::text, 'status', ${h.status}::text)
          FROM saved RETURNING id
        )
        SELECT saved.id::text AS id, revision.revision FROM saved, revision
      `;if(!(0,f._)(b).length)return{ok:!1,message:"Alamat halaman sudah dipakai halaman lain. Pilih alamat berbeda."}}}catch(a){if(a instanceof Error&&/unique|duplicate/i.test(a.message))return{ok:!1,message:"Alamat halaman sudah dipakai halaman lain. Pilih alamat berbeda."};return console.warn("[website-pages] save failed",a instanceof Error?a.name:"UnknownError"),{ok:!1,message:"Penyimpanan gagal. Tidak ada perubahan yang tersimpan."}}return(0,e.M)(),(0,d.revalidatePath)("/studio/website"),(0,d.revalidatePath)(`/${h.slug}`),{ok:!0,message:h.pageId?`Halaman "${h.title}" diperbarui — revisi baru tercatat.`:`Halaman "${h.title}" dibuat dengan revisi #1.`}}async function t(a,b){let c=await (0,g.H)("cms:publish"),h=String(b.get("id")??"").trim(),i=Number.parseInt(String(b.get("revisi")??""),10);if(!/^[0-9a-f-]{36}$/i.test(h)||!Number.isInteger(i)||i<1)return{ok:!1,message:"Permintaan pemulihan tidak valid."};try{let a=(0,f.y)(),b=await a`
      WITH source AS MATERIALIZED (
        SELECT previous.page_id, previous.organization_id, previous.revision, previous.title, previous.summary, previous.content, previous.status
        FROM v9.website_page_revisions AS previous
        WHERE previous.page_id = ${h}::uuid
          AND previous.organization_id = ${c.organizationId}
          AND previous.revision = ${i}
      ), saved AS (
        UPDATE v9.website_pages AS page SET
          title = source.title, summary = source.summary, content = source.content, status = source.status,
          updated_by = ${c.userId}, updated_at = now()
        FROM source WHERE page.id = source.page_id
        RETURNING page.id
      ), revision_row AS (
        INSERT INTO v9.website_page_revisions (page_id, organization_id, revision, title, summary, content, status, change_note, restored_from, created_by)
        SELECT source.page_id, source.organization_id,
          (SELECT coalesce(max(previous.revision), 0) + 1 FROM v9.website_page_revisions AS previous WHERE previous.page_id = source.page_id),
          source.title, source.summary, source.content, source.status,
          'Pemulihan revisi #' || source.revision, source.revision, ${c.userId}
        FROM source JOIN saved ON true
        RETURNING revision
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${c.organizationId}, ${c.userId}, 'website.page.revision_restored', 'website_page', ${h},
          jsonb_build_object('restored_from', ${i}::int, 'new_revision', revision_row.revision)
        FROM revision_row RETURNING id
      )
      SELECT revision_row.revision FROM revision_row
    `,g=(0,f._)(b);if(!g.length)return{ok:!1,message:"Revisi tidak ditemukan."};return(0,e.M)(),(0,d.revalidatePath)("/studio/website"),{ok:!0,message:`Revisi #${i} dipulihkan sebagai revisi #${g[0].revision}.`}}catch{return{ok:!1,message:"Versi sebelumnya tidak dapat dikembalikan. Halaman tidak berubah."}}}async function u(a,b){let c=await (0,g.H)("cms:publish"),h=String(b.get("id")??"").trim(),i=String(b.get("judul")??"").trim();if(!/^[0-9a-f-]{36}$/i.test(h))return{ok:!1,message:"Permintaan penghapusan tidak valid."};try{let a=(0,f.y)(),b=await a`
      WITH deleted AS (
        DELETE FROM v9.website_pages
        WHERE id = ${h}::uuid AND organization_id = ${c.organizationId}
        RETURNING id, slug
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${c.organizationId}, ${c.userId}, 'website.page.deleted', 'website_page', deleted.id::text,
          jsonb_build_object('slug', deleted.slug)
        FROM deleted RETURNING id
      )
      SELECT deleted.slug FROM deleted
    `,g=(0,f._)(b);if(!g.length)return{ok:!1,message:"Halaman tidak ditemukan atau sudah dihapus."};return(0,e.M)(),(0,d.revalidatePath)("/studio/website"),{ok:!0,message:`Halaman "${i||g[0].slug}" beserta seluruh revisinya dihapus.`}}catch{return{ok:!1,message:"Penghapusan gagal. Tidak ada data yang berubah."}}}(0,j.ensureServerEntryExports)([s,t,u]),(0,c.registerServerReference)(s,"60544b9a291c982ca8ffd853abc074f1a9ac414495",null),(0,c.registerServerReference)(t,"602c406ecf19161e4c9430ec802429bb84a278c124",null),(0,c.registerServerReference)(u,"60ea2cbabf230477139117cec722193de30bd2a7f3",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m,"60025c3ed31e62e4605a3397055ccae8f966691563",0,n,"60076a8c18fca0f649356d48080b398c78144d97ad",0,l,"6029136d0dd951ac1080381319ed2a480cf57d5197",0,p,"602c406ecf19161e4c9430ec802429bb84a278c124",0,t,"60544b9a291c982ca8ffd853abc074f1a9ac414495",0,s,"60ea2cbabf230477139117cec722193de30bd2a7f3",0,u],85697)}];

//# sourceMappingURL=_next-internal_server_app_studio_website_page_actions_06sxp028ak707.js.map