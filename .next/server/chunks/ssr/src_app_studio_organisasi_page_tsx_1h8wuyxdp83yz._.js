module.exports=[10727,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(46840),f=a.i(77331),g=a.i(40446),h=a.i(61469),i=a.i(49529),j=a.i(43116);let k={executive:"Pengurus harian",secretariat:"Sekretariat",finance:"Keuangan",field:"Bidang",support:"Pendukung"};function l(a,b){return"proposed"===a.status?{label:"Usulan menunggu pengesahan",tone:"warning"}:a.valid_from>b?{label:"Belum berlaku",tone:"neutral"}:a.valid_until&&a.valid_until<b?{label:"Masa tugas berakhir",tone:"neutral"}:{label:"Disahkan · berlaku",tone:"success"}}async function m(){let a,m=await (0,i.L)(["platform_admin","organization_admin"]),n=null,o=[],p=[],q=[],r=!1;try{let a=(0,h.y)(),[b,c,d,e]=await Promise.all([a`
        SELECT legal_name, short_name, status, legal_status, address
        FROM v9.organizations
        WHERE id = ${m.organizationId}
        LIMIT 1
      `,a`
        SELECT
          unit.id::text AS id,
          unit.unit_key,
          unit.name,
          unit.unit_type,
          COALESCE(application.mandate, unit.mandate) AS mandate,
          unit.is_active,
          application.is_enabled,
          application.route,
          unit.sort_order
        FROM v9.organization_units AS unit
        LEFT JOIN v9.field_applications AS application
          ON application.unit_id = unit.id
          AND application.organization_id = unit.organization_id
        WHERE unit.organization_id = ${m.organizationId}
        ORDER BY unit.sort_order, unit.name
        LIMIT 100
      `,a`
        SELECT
          membership.id::text AS membership_id,
          person.full_name,
          person.preferred_name,
          membership.member_number,
          membership.position_title,
          membership.valid_from::text AS valid_from,
          membership.valid_until::text AS valid_until,
          unit.name AS unit_name,
          unit.unit_type
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person
          ON person.id = membership.person_id
          AND person.status = 'active'
        LEFT JOIN v9.organization_units AS unit
          ON unit.id = membership.unit_id
          AND unit.organization_id = membership.organization_id
        WHERE membership.organization_id = ${m.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
        ORDER BY
          CASE WHEN membership.position_title IS NULL THEN 1 ELSE 0 END,
          membership.position_title,
          person.full_name
        LIMIT 500
      `,a`
        SELECT
          assignment.id::text AS id,
          assignment.field_key,
          application.short_name AS field_name,
          person.full_name AS person_name,
          membership.member_number,
          assignment.role_label,
          assignment.scope_label,
          assignment.appointment_reference,
          assignment.appointed_on::text AS appointed_on,
          assignment.valid_from::text AS valid_from,
          assignment.valid_until::text AS valid_until,
          assignment.status,
          assignment.approved_at::text AS approved_at
        FROM v9.field_team_assignments AS assignment
        INNER JOIN v9.memberships AS membership
          ON membership.id = assignment.membership_id
          AND membership.organization_id = assignment.organization_id
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
        INNER JOIN v9.people AS person
          ON person.id = membership.person_id
          AND person.status = 'active'
        INNER JOIN v9.field_applications AS application
          ON application.organization_id = assignment.organization_id
          AND application.field_key = assignment.field_key
        WHERE assignment.organization_id = ${m.organizationId}
          AND assignment.status IN ('proposed','active')
        ORDER BY
          CASE assignment.status WHEN 'active' THEN 1 ELSE 2 END,
          assignment.field_key,
          assignment.valid_from DESC,
          person.full_name
        LIMIT 500
      `]);n=(0,h._)(b)[0]??null,o=(0,h._)(c),p=(0,h._)(d),q=(0,h._)(e)}catch(a){r=!0,console.warn("[organization-studio] Registry unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let s=o.filter(a=>a.is_active),t=o.filter(a=>"field"===a.unit_type),u=t.filter(a=>!0===a.is_enabled),v=(a=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date).map(a=>[a.type,a.value]))).year+"-"+a.month+"-"+a.day,w=q.filter(a=>"active"===a.status&&a.valid_from<=v&&(!a.valid_until||a.valid_until>=v)),x=q.filter(a=>"proposed"===a.status);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(g.K,{eyebrow:"Organization Studio",title:"Unit & struktur organisasi",description:"Sumber data organisasi, unit resmi, keanggotaan aktif, dan penugasan bidang yang telah dicatat. Halaman ini bersifat baca-saja; keputusan pengangkatan tetap mengikuti dokumen organisasi.",actions:(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)(g.t,{tone:"success",children:"Data aktif"}),(0,b.jsx)(g.u,{label:"Editor tata kelola"})]})}),r?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(g.m,{tone:"danger",title:"Data organisasi belum dapat dimuat",children:"Unit, anggota, dan penugasan disembunyikan sampai database pulih. Susunan contoh tidak digunakan sebagai pengganti."})}):null,r||n?null:(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(g.m,{tone:"warning",title:"Organisasi belum ditemukan",children:"Akun ini tidak memiliki organisasi aktif tercatat."})}),n?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)(g.N,{className:"mb-4 p-4",children:(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-3",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[10px] font-bold uppercase tracking-[0.12em] text-muted",children:"Organisasi terhubung"}),(0,b.jsx)("h2",{className:"mt-1 text-[15px] font-semibold text-ink",children:n.legal_name}),(0,b.jsx)("p",{className:"mt-1 text-[11px] text-muted",children:n.address??"Alamat belum tercatat"})]}),(0,b.jsxs)("div",{className:"flex flex-wrap gap-1.5",children:[(0,b.jsx)(g.t,{tone:"active"===n.status?"success":"warning",children:n.status}),(0,b.jsx)(g.t,{tone:"neutral",children:n.legal_status})]})]})}),(0,b.jsxs)("div",{id:"data-organisasi",className:"mt-5 grid items-start gap-4 xl:grid-cols-[1fr_1.2fr]",children:[(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:"Unit organisasi",subtitle:o.length+" unit tersimpan pada data organisasi"}),o.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:o.map(a=>(0,b.jsxs)("li",{className:"flex items-start gap-3 px-4 py-3",children:[(0,b.jsx)("span",{className:"mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-paper text-muted2",children:"field"===a.unit_type?(0,b.jsx)(f.f,{size:16}):(0,b.jsx)(e.f,{size:16})}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-1.5",children:[(0,b.jsx)("span",{className:"text-[12px] font-semibold text-ink",children:a.name}),(0,b.jsx)(g.t,{tone:"neutral",children:k[a.unit_type]}),(0,b.jsx)(g.t,{tone:a.is_active?"success":"warning",children:a.is_active?"Unit aktif":"Unit nonaktif"}),"field"===a.unit_type?(0,b.jsx)(g.t,{tone:a.is_enabled?"success":"warning",children:a.is_enabled?"Aplikasi aktif":"Aplikasi nonaktif"}):null]}),a.mandate?(0,b.jsx)("p",{className:"mt-1 text-[10.5px] leading-relaxed text-muted",children:a.mandate}):(0,b.jsx)("p",{className:"mt-1 text-[10.5px] text-muted2",children:"Mandat unit belum dicatat."}),(0,b.jsx)("div",{className:"mt-1 font-mono text-[9.5px] text-muted2",children:a.unit_key})]}),a.route?(0,b.jsxs)(c.default,{href:a.route,className:"mt-1 shrink-0 text-[10.5px] font-semibold text-primary-700",children:["Buka ",(0,b.jsx)(d.f,{size:11,className:"inline"})]}):null]},a.id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(g.k,{title:"Belum ada unit tercatat",body:"Unit akan tampil setelah dicatat pada data organisasi."})})]}),(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:"Penugasan tim bidang",subtitle:"Status berasal dari alur penugasan resmi, bukan posisi login"}),q.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:q.map(a=>(0,b.jsxs)("article",{className:"px-4 py-3",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-2",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[12px] font-semibold text-ink",children:a.person_name}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:[a.field_name," · ",a.role_label]})]}),(0,b.jsx)(g.t,{tone:l(a,v).tone,children:l(a,v).label})]}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted2",children:[(0,b.jsx)("span",{children:a.appointment_reference??"Nomor keputusan belum dicatat"}),(0,b.jsxs)("span",{children:[(0,j.n)(a.valid_from,"short"),a.valid_until?" – "+(0,j.n)(a.valid_until,"short"):" – tanpa tanggal akhir"]}),a.scope_label?(0,b.jsx)("span",{children:a.scope_label}):null]})]},a.id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(g.k,{title:"Belum ada penugasan bidang",body:"Usulan atau penugasan yang disahkan akan muncul setelah dicatat pada modul Manajemen Tim."})})]}),(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:"Status keanggotaan personel",subtitle:p.length+" anggota dengan masa berlaku saat ini"}),p.length?(0,b.jsx)("div",{className:"max-h-[420px] divide-y divide-line overflow-y-auto",children:p.map(a=>(0,b.jsxs)("div",{className:"flex items-center gap-3 px-4 py-2.5",children:[(0,b.jsx)(g.E,{name:a.preferred_name??a.full_name,size:32}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"text-[11.5px] font-semibold text-ink",children:a.preferred_name??a.full_name}),(0,b.jsx)("div",{className:"text-[10px] text-muted",children:a.position_title??a.unit_name??"Anggota"})]}),(0,b.jsx)("span",{className:"font-mono text-[9.5px] text-muted2",children:a.member_number??"—"})]},a.membership_id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(g.k,{title:"Belum ada keanggotaan aktif",body:"Buku Induk akan tampil setelah data keanggotaan tercatat dan berlaku."})})]})]})]}),(0,b.jsxs)("div",{className:"mt-5 grid gap-4 lg:grid-cols-2",children:[(0,b.jsx)(g.m,{tone:"warning",title:"Status organisasi berbeda dari status aplikasi",children:"Unit organisasi yang aktif adalah bagian dari data kelembagaan. Mengaktifkan atau menonaktifkan aplikasi bidang tidak mengesahkan, membubarkan, atau mengubah status unit secara hukum."}),(0,b.jsx)(g.m,{tone:"info",title:(0,b.jsxs)("span",{className:"inline-flex flex-wrap items-center gap-2",children:[(0,b.jsx)(g.u,{label:"Editor tata kelola"})," Batas kewenangan Studio"]}),children:"Halaman ini tidak mengedit unit, jabatan, periode, atau penugasan. Pengangkatan dan perubahan susunan membutuhkan keputusan resmi, persetujuan berwenang, pencatatan audit, serta pengujian alur sebelum tombol perubahan diaktifkan."})]})]}):null,(0,b.jsx)(g.I,{title:"Ringkasan data organisasi",subtitle:"Angka ringkas dengan arah tindak lanjut — periksa datanya pada daftar di atas.",items:[{label:"Unit aktif",value:s.length,note:o.length+" unit pada data organisasi",href:"#data-organisasi",action:"Buka daftar unit"},{label:"Aplikasi bidang aktif",value:u.length,note:t.length+" unit bertipe bidang",href:"#data-organisasi",action:"Tinjau aplikasi bidang"},{label:"Keanggotaan aktif",value:p.length,note:"Valid pada tanggal hari ini",href:"#data-organisasi",action:"Periksa status keanggotaan"},{label:"Penugasan disahkan",value:w.length,note:x.length+" usulan belum disahkan",href:"#data-organisasi",action:"Tinjau penugasan tim"}]})]})}a.s(["default",0,m,"metadata",0,{title:"Organization Studio"}])},92243,function(a){a.n(a.i(10727))}];

//# sourceMappingURL=src_app_studio_organisasi_page_tsx_1h8wuyxdp83yz._.js.map