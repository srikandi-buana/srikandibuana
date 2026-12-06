module.exports=[1438,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(46840),f=a.i(77331),g=a.i(96159),h=a.i(40446),i=a.i(44554),j=a.i(61469),k=a.i(49529),l=a.i(43116),m=a.i(67556);let n={executive:"Pengurus harian",secretariat:"Sekretariat",finance:"Keuangan",field:"Bidang",support:"Pendukung"},o=new Set(["ketua","wakil ketua","sekretaris","wakil sekretaris","bendahara","wakil bendahara"]);function p({person:a}){return a.position_title?(0,b.jsxs)("form",{action:m.t,className:"shrink-0",children:[(0,b.jsx)("input",{type:"hidden",name:"membership_id",value:a.membership_id}),(0,b.jsx)("input",{type:"hidden",name:"position_public",value:a.position_public?"false":"true"}),(0,b.jsx)("button",{type:"submit",className:`sb-btn min-h-9 px-3 py-1 text-[10.5px] ${a.position_public?"sb-btn-outline":"sb-btn-ghost"}`,children:a.position_public?"Sembunyikan dari profil":"Terbitkan di profil"})]}):null}async function q(){let a=await (0,k.H)("organization:read"),m=null,q=[],r=[],s={active_count:0,core_count:0},t=!1;try{let b=(0,j.y)(),[c,d,e,f]=await Promise.all([b`
        SELECT legal_name, short_name, status, legal_status, address
        FROM v9.organizations
        WHERE id = ${a.organizationId}
        LIMIT 1
      `,b`
        SELECT
          unit.id::text AS id,
          unit.unit_key,
          unit.name,
          unit.unit_type,
          unit.sort_order AS display_order,
          application.is_enabled,
          application.route,
          COALESCE(application.mandate, unit.mandate) AS mandate
        FROM v9.organization_units AS unit
        LEFT JOIN v9.field_applications AS application
          ON application.unit_id = unit.id
          AND application.organization_id = unit.organization_id
        WHERE unit.organization_id = ${a.organizationId}
          AND unit.is_active = true
        ORDER BY unit.sort_order, unit.name
      `,b`
        SELECT
          count(*)::int AS active_count,
          count(*) FILTER (
            WHERE lower(regexp_replace(btrim(COALESCE(membership.position_title, '')), '[[:space:]]+', ' ', 'g'))
              = ANY (ARRAY['ketua', 'wakil ketua', 'sekretaris', 'wakil sekretaris', 'bendahara', 'wakil bendahara']::text[])
          )::int AS core_count
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person
          ON person.id = membership.person_id
          AND person.status = 'active'
        WHERE membership.organization_id = ${a.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
      `,b`
        SELECT
          membership.id::text AS membership_id,
          person.id::text AS person_id,
          person.full_name,
          person.preferred_name,
          membership.member_number,
          membership.position_title,
          membership.valid_from::text AS valid_from,
          membership.valid_until::text AS valid_until,
          membership.position_public,
          membership.unit_id::text AS unit_id,
          unit.name AS unit_name,
          unit.unit_key,
          unit.unit_type
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person
          ON person.id = membership.person_id
          AND person.status = 'active'
        LEFT JOIN v9.organization_units AS unit
          ON unit.id = membership.unit_id
          AND unit.organization_id = membership.organization_id
        WHERE membership.organization_id = ${a.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
        ORDER BY
          CASE WHEN membership.position_title IS NULL THEN 1 ELSE 0 END,
          membership.position_title,
          person.full_name
        LIMIT 500
      `]);m=(0,j._)(c)[0]??null,q=(0,j._)(d),r=(0,j._)(f),s=(0,j._)(e)[0]??{active_count:0,core_count:0}}catch(a){t=!0,console.warn("[pengurus-structure] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let u=r.filter(a=>{let b;return"inti"==(b=(a.position_title??"").trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID"),o.has(b)?"inti":"lain")&&a.position_title}),v=r.filter(a=>"field"===a.unit_type&&!u.includes(a)),w=r.filter(a=>!u.includes(a)&&!v.includes(a)),x=q.filter(a=>"field"===a.unit_type);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(h.K,{eyebrow:"Pengurus Harian",title:"Struktur & kepengurusan",description:"Unit organisasi yang tersimpan dan personel aktif yang terhubung pada Buku Induk. Jabatan dan mandat hanya ditampilkan jika telah dicatat.",actions:(0,b.jsx)(c.default,{href:"/app/sekretariat/sk",className:"sb-btn sb-btn-outline",children:"Dokumen keputusan"})}),t?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(h.m,{tone:"warning",title:"Struktur organisasi belum dapat dimuat",children:"Sumber unit dan keanggotaan sedang tidak tersedia. Susunan personel demo tidak ditampilkan."})}):null,m?(0,b.jsx)(h.N,{className:"mb-4 p-4",children:(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-3",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[10px] font-bold uppercase tracking-[0.12em] text-muted",children:"Organisasi"}),(0,b.jsx)("h2",{className:"mt-1 text-[15px] font-semibold text-ink",children:m.legal_name}),(0,b.jsx)("p",{className:"mt-1 text-[11px] text-muted",children:m.address??"Alamat belum dilengkapi"})]}),(0,b.jsxs)("div",{className:"flex flex-wrap gap-1.5",children:[(0,b.jsx)(h.t,{tone:"active"===m.status?"success":"warning",children:m.status}),(0,b.jsx)(h.t,{tone:"neutral",children:m.legal_status})]})]})}):null,(0,b.jsxs)("div",{id:"susunan-unit",className:"mt-5 grid items-start gap-4 xl:grid-cols-[1fr_1.15fr]",children:[(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Unit organisasi",subtitle:"Sumber: data organisasi"}),q.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:q.map(a=>{let j=i.L.find(b=>b.slug===a.unit_key),k=a.route??j?.appHref;return(0,b.jsxs)("li",{className:"flex items-start gap-3 px-4 py-3",children:[(0,b.jsx)("span",{className:"mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-paper text-muted2",children:"field"===a.unit_type?(0,b.jsx)(f.f,{size:16}):"finance"===a.unit_type?(0,b.jsx)(g.f,{size:16}):(0,b.jsx)(e.f,{size:16})}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-1.5",children:[(0,b.jsx)("h3",{className:"text-[12.5px] font-semibold text-ink",children:a.name}),(0,b.jsx)(h.t,{tone:"neutral",children:n[a.unit_type]}),"field"===a.unit_type?(0,b.jsx)(h.t,{tone:a.is_enabled?"success":"warning",children:a.is_enabled?"Aplikasi aktif":"Aplikasi belum aktif"}):null]}),a.mandate?(0,b.jsx)("p",{className:"mt-1 text-[10.5px] leading-relaxed text-muted",children:a.mandate}):(0,b.jsx)("p",{className:"mt-1 text-[10.5px] text-muted2",children:"Mandat khusus unit belum dicatat."})]}),k?(0,b.jsxs)(c.default,{href:k,className:"mt-1 shrink-0 text-[10.5px] font-semibold text-primary-700",children:["Buka ",(0,b.jsx)(d.f,{size:11,className:"inline"})]}):null]},a.id)})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(h.k,{title:"Belum ada unit organisasi",body:"Unit akan tampil setelah dicatat pada data organisasi."})})]}),(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Pengurus inti",subtitle:"Personel aktif dengan jabatan inti yang dicatat"}),u.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:u.map(a=>(0,b.jsxs)("li",{className:"flex items-start gap-3 px-4 py-3",children:[(0,b.jsx)(h.E,{name:a.preferred_name??a.full_name,size:38}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"text-[12.5px] font-semibold text-ink",children:a.preferred_name??a.full_name}),(0,b.jsxs)("div",{className:"mt-0.5 flex flex-wrap gap-1.5",children:[(0,b.jsx)(h.t,{tone:"accent",children:a.position_title}),a.unit_name?(0,b.jsx)(h.t,{tone:"neutral",children:a.unit_name}):null]}),(0,b.jsxs)("div",{className:"mt-1 text-[10px] text-muted2",children:[a.member_number?"No. anggota "+a.member_number:"Nomor anggota belum dicatat",a.valid_from?" · sejak "+(0,l.n)(a.valid_from,"short"):""]})]}),(0,b.jsx)(p,{person:a})]},a.membership_id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(h.k,{title:"Jabatan inti belum tercatat",body:"Ketua, Sekretaris, Bendahara, dan jabatan inti lain hanya akan tampil setelah penempatan jabatan dicatat pada Buku Induk dan sesuai dokumen keputusan."})})]}),(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Pengampu bidang",subtitle:"Anggota aktif yang ditautkan ke unit bidang"}),v.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:v.map(a=>{let d=i.L.find(b=>b.slug===a.unit_key);return(0,b.jsxs)("li",{className:"flex items-center gap-3 px-4 py-3",children:[(0,b.jsx)(h.E,{name:a.preferred_name??a.full_name,size:34}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"text-[12px] font-semibold text-ink",children:a.preferred_name??a.full_name}),(0,b.jsx)("div",{className:"text-[10.5px] text-muted",children:a.position_title??a.unit_name??"Pengampu bidang"})]}),(0,b.jsx)(p,{person:a}),d?(0,b.jsx)(c.default,{href:d.appHref,className:"text-[10.5px] font-semibold text-primary-700",children:"Buka"}):null]},a.membership_id)})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(h.k,{title:"Belum ada pengampu bidang",body:"Personel akan muncul ketika keanggotaan aktif dihubungkan dengan unit bidang."})})]})]})]}),(0,b.jsxs)(h.N,{className:"mt-5",children:[(0,b.jsx)(h.Y,{title:"Anggota aktif lainnya",subtitle:w.length+" orang dengan posisi non-inti atau unit belum ditautkan",action:(0,b.jsxs)(c.default,{href:"/app/pengurus/anggota",className:"text-[11px] font-semibold text-primary-700",children:["Buku Induk ",(0,b.jsx)(d.f,{size:11,className:"inline"})]})}),w.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[760px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Nama"}),(0,b.jsx)("th",{children:"Nomor anggota"}),(0,b.jsx)("th",{children:"Posisi"}),(0,b.jsx)("th",{children:"Unit"}),(0,b.jsx)("th",{children:"Mulai berlaku"}),(0,b.jsx)("th",{children:"Profil publik"})]})}),(0,b.jsx)("tbody",{children:w.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-medium text-ink",children:a.preferred_name??a.full_name}),(0,b.jsx)("td",{className:"font-mono text-[10.5px] text-muted",children:a.member_number??"—"}),(0,b.jsx)("td",{className:"text-ink2",children:a.position_title??"Anggota"}),(0,b.jsx)("td",{className:"text-muted",children:a.unit_name??"Belum ditautkan"}),(0,b.jsx)("td",{className:"whitespace-nowrap text-muted",children:a.valid_from?(0,l.n)(a.valid_from,"short"):"—"}),(0,b.jsx)("td",{children:a.position_title?(0,b.jsx)(p,{person:a}):(0,b.jsx)("span",{className:"text-[10.5px] text-muted2",children:"Tanpa jabatan"})})]},a.membership_id))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(h.k,{title:"Belum ada personel lain tercatat",body:"Buku Induk tidak memiliki keanggotaan aktif lain untuk ditampilkan."})})]}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(h.m,{tone:"warning",title:"Susunan yang sah mengikuti dokumen keputusan",children:"Susunan unit menjelaskan pembagian kerja aplikasi. Penetapan nama pengurus, masa bakti, perubahan jabatan, dan kewenangan tanda tangan tetap mengikuti SK serta keputusan musyawarah yang telah dicatat pada Sekretariat. Sistem tidak menganggap role login sebagai bukti jabatan."})}),(0,b.jsx)(h.I,{title:"Ringkasan struktur organisasi",subtitle:"Angka ringkas dengan arah tindak lanjut — susunan resmi mengikuti dokumen keputusan.",items:[{label:"Unit organisasi aktif",value:q.length,note:"Unit dalam data organisasi",href:"#susunan-unit",action:"Buka unit organisasi"},{label:"Bidang resmi",value:x.length,note:"Unit bertipe bidang",href:"#susunan-unit",action:"Tinjau bidang resmi"},{label:"Personel inti tercatat",value:s.core_count,note:"Jabatan inti yang tercatat tepat",href:"#susunan-unit",action:"Buka Pengurus inti"},{label:"Anggota aktif",value:s.active_count,note:"Keanggotaan valid per hari ini",href:"/app/sekretariat/anggota",action:"Buka Buku Induk"}]})]})}a.s(["default",0,q,"metadata",0,{title:"Struktur & Kepengurusan"}])},13028,function(a){a.n(a.i(1438))}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_struktur_page_tsx_05n--kouwudu9._.js.map