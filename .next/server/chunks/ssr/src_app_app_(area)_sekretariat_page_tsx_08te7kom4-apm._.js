module.exports=[88547,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(88729),f=a.i(84674),g=a.i(14269),h=a.i(86126),i=a.i(40446),j=a.i(84913),k=a.i(31301),l=a.i(99123),m=a.i(61469),n=a.i(49529),o=a.i(72288),p=a.i(43116);let q={baru:"Baru",diproses:"Diproses",selesai:"Selesai"},r={baru:"warning",diproses:"info",selesai:"success"},s={pengurus:"Rapat pengurus",bidang:"Rapat bidang",anggota:"Rapat anggota"};async function t(){let a=await (0,n.H)("secretariat:read"),t=(0,o._)(a,"secretariat:letters:write"),u=null,v=[],w=[],x=[],y=!1;try{let b=(0,m.y)(),[c,d,e,f]=await Promise.all([b`
        SELECT
          (
            SELECT count(*)::int
            FROM v9.secretariat_letters
            WHERE organization_id = ${a.organizationId}
              AND direction = 'masuk'
              AND status <> 'selesai'
          ) AS inbound_pending_count,
          (
            SELECT count(*)::int
            FROM v9.secretariat_documents
            WHERE organization_id = ${a.organizationId}
              AND status = 'final'
          ) AS final_document_count,
          (
            SELECT count(*)::int
            FROM v9.secretariat_documents
            WHERE organization_id = ${a.organizationId}
              AND status = 'final'
              AND visibility = 'publik'
          ) AS public_document_count,
          (
            SELECT count(*)::int
            FROM v9.secretariat_documents
            WHERE organization_id = ${a.organizationId}
              AND status = 'draft'
          ) AS draft_document_count,
          (
            SELECT count(*)::int
            FROM v9.secretariat_meetings
            WHERE organization_id = ${a.organizationId}
              AND status = 'scheduled'
              AND meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND meeting_date <= (now() AT TIME ZONE 'Asia/Jakarta')::date + 7
          ) AS upcoming_meeting_count
      `,b`
        SELECT
          id::text AS id,
          reference_no,
          number,
          subject,
          counterpart,
          letter_date::text AS letter_date,
          status,
          assignee_label
        FROM v9.secretariat_letters
        WHERE organization_id = ${a.organizationId}
          AND direction = 'masuk'
        ORDER BY letter_date DESC, created_at DESC
        LIMIT 6
      `,b`
        SELECT
          meeting.id::text AS id,
          meeting.reference_no,
          meeting.title,
          meeting.meeting_type,
          meeting.meeting_date::text AS meeting_date,
          meeting.time_label,
          meeting.location,
          latest_minutes.status AS minutes_status,
          COALESCE(attendance.hadir_count, 0)::int AS attendance_count
        FROM v9.secretariat_meetings AS meeting
        LEFT JOIN LATERAL (
          SELECT minutes.status
          FROM v9.secretariat_minutes AS minutes
          WHERE minutes.meeting_id = meeting.id
          ORDER BY minutes.revision_no DESC
          LIMIT 1
        ) AS latest_minutes ON true
        LEFT JOIN LATERAL (
          SELECT count(*) FILTER (WHERE attendee.attendance_status = 'hadir') AS hadir_count
          FROM v9.secretariat_meeting_attendance AS attendee
          WHERE attendee.meeting_id = meeting.id
        ) AS attendance ON true
        WHERE meeting.organization_id = ${a.organizationId}
          AND meeting.status = 'scheduled'
          AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
        ORDER BY meeting.meeting_date ASC, meeting.created_at ASC
        LIMIT 5
      `,b`
        SELECT
          id::text AS id,
          reference_no,
          title,
          category,
          document_date::text AS document_date,
          visibility,
          status
        FROM v9.secretariat_documents
        WHERE organization_id = ${a.organizationId}
          AND status <> 'arsip'
        ORDER BY document_date DESC, created_at DESC
        LIMIT 5
      `]);u=(0,m._)(c)[0]??null,v=(0,m._)(d),w=(0,m._)(e),x=(0,m._)(f)}catch(a){y=!0,console.warn("[secretariat-dashboard] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(j.AppBanner,{...k.F.sekretariat,facts:u?[`${u.inbound_pending_count} surat masuk perlu tindak lanjut`,`${u.final_document_count} dokumen final`,`${u.upcoming_meeting_count} rapat dalam 7 hari`,`${u.draft_document_count} draf dokumen`]:["Data Sekretariat belum tersedia"],actions:[{href:"/app/sekretariat/surat",label:"Registrasi surat",primary:!0},{href:"/app/sekretariat/dokumen",label:"Dokumen & arsip"}]}),y?(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(i.m,{tone:"warning",title:"Data Sekretariat belum dapat dimuat",children:"Koneksi ke sumber data organisasi sedang tidak tersedia. Ringkasan dan daftar di halaman ini disembunyikan sementara agar tidak menampilkan angka contoh sebagai catatan resmi. Muat ulang halaman setelah koneksi pulih."})}):null,u?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsxs)("div",{className:"mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.9fr)]",children:[(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Surat masuk terbaru",subtitle:`${v.length} catatan terbaru dari register surat`,action:(0,b.jsxs)(c.default,{href:"/app/sekretariat/surat",className:"text-[11.5px] font-semibold text-primary-700",children:["Semua surat ",(0,b.jsx)(d.f,{size:12,className:"inline"})]})}),v.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:v.map(a=>(0,b.jsxs)("article",{className:"flex flex-wrap items-start justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("span",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no}),(0,b.jsx)(i.t,{tone:r[a.status],children:q[a.status]})]}),(0,b.jsx)("h2",{className:"mt-1 text-[12.5px] font-semibold text-ink",children:a.subject}),(0,b.jsxs)("p",{className:"mt-1 text-[10.5px] text-muted",children:[a.counterpart," · ",a.number||"Nomor surat belum dicatat"," · ",(0,p.n)(a.letter_date,"short")]}),(0,b.jsxs)("p",{className:"mt-1 text-[10.5px] text-muted2",children:["Penanggung jawab: ",a.assignee_label]})]}),t&&"selesai"!==a.status?(0,b.jsxs)("form",{action:l.c,className:"shrink-0",children:[(0,b.jsx)("input",{type:"hidden",name:"id",value:a.id}),(0,b.jsx)("input",{type:"hidden",name:"next",value:"baru"===a.status?"diproses":"selesai"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-8 !px-3 text-[10.5px]",children:"baru"===a.status?"Proses":"Selesaikan"})]}):null]},a.id))}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Belum ada surat masuk",body:"Surat yang diregistrasi pada modul Sekretariat akan muncul di sini."})})]}),(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Rapat & agenda mendatang",subtitle:"Agenda tersimpan dan status notulen terakhir",action:(0,b.jsxs)(c.default,{href:"/app/sekretariat/rapat",className:"text-[11.5px] font-semibold text-primary-700",children:["Semua rapat ",(0,b.jsx)(d.f,{size:12,className:"inline"})]})}),w.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:w.map(a=>(0,b.jsxs)("article",{className:"px-4 py-3",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-2",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no}),(0,b.jsx)("h2",{className:"mt-1 text-[12.5px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("p",{className:"mt-1 text-[10.5px] text-muted",children:[(0,p.n)(a.meeting_date,"short"),a.time_label?` \xb7 ${a.time_label}`:"",a.location?` \xb7 ${a.location}`:""]})]}),(0,b.jsx)(i.t,{tone:"info",children:s[a.meeting_type]})]}),(0,b.jsxs)("div",{className:"mt-2 flex flex-wrap items-center justify-between gap-2",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted2",children:[(0,b.jsxs)(i.t,{tone:"neutral",children:[a.attendance_count," hadir tercatat"]}),(0,b.jsx)(i.t,{tone:"final"===a.minutes_status?"success":"draft"===a.minutes_status?"warning":"neutral",children:"final"===a.minutes_status?"Notulen final":"draft"===a.minutes_status?"Notulen draf":"Notulen belum dibuat"})]}),(0,b.jsx)(c.default,{href:`/app/sekretariat/notulen?meeting_id=${a.id}`,className:"text-[10.5px] font-semibold text-primary-700",children:"Buka notulen"})]})]},a.id))}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Belum ada agenda mendatang",body:"Agenda yang disimpan di modul Rapat & Undangan akan tampil di sini."})})]})]}),(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Register dokumen terbaru",subtitle:"Status dan klasifikasi akses dari arsip organisasi",action:(0,b.jsxs)(c.default,{href:"/app/sekretariat/dokumen",className:"text-[11.5px] font-semibold text-primary-700",children:["Buka arsip ",(0,b.jsx)(d.f,{size:12,className:"inline"})]})}),x.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:x.map(a=>(0,b.jsxs)("article",{className:"px-4 py-3",children:[(0,b.jsx)("div",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no}),(0,b.jsx)("h2",{className:"mt-1 text-[12px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted2",children:[(0,b.jsx)("span",{children:a.category}),(0,b.jsx)("span",{children:"·"}),(0,b.jsx)("span",{children:(0,p.n)(a.document_date,"short")}),(0,b.jsx)(i.t,{tone:"publik"===a.visibility?"info":"terbatas"===a.visibility?"warning":"neutral",children:a.visibility}),(0,b.jsx)(i.T,{status:"final"===a.status?"Final":"Draf"})]})]},a.id))}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Belum ada dokumen",body:"Dokumen yang diregistrasi akan muncul di panel ini."})}),(0,b.jsx)("div",{className:"border-t border-line p-3",children:(0,b.jsxs)(c.default,{href:"/app/sekretariat/dokumen",className:"sb-btn sb-btn-outline !h-8 w-full !px-3 text-[10.5px]",children:["Kelola dokumen ",(0,b.jsx)(d.f,{size:12})]})})]}),(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Ruang kerja Sekretariat",action:(0,b.jsx)(h.f,{size:15,className:"text-muted2"})}),(0,b.jsxs)("div",{className:"divide-y divide-line",children:[(0,b.jsxs)(c.default,{href:"/app/sekretariat/rapat",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Rapat & undangan ",(0,b.jsx)(d.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/app/sekretariat/notulen",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Notulen & putusan ",(0,b.jsx)(d.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/app/sekretariat/agenda",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Agenda organisasi ",(0,b.jsx)(e.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/studio/website",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Website Studio ",(0,b.jsx)(f.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/app/sekretariat/surat",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Surat & ekspedisi ",(0,b.jsx)(g.f,{size:13})]})]})]})]})]}),(0,b.jsx)(i.I,{title:"Ringkasan Sekretariat",subtitle:"Angka ringkas dengan arah tindak lanjut — buka modul terkait untuk menindaklanjuti.",items:[{label:"Surat masuk perlu tindak lanjut",value:u.inbound_pending_count,note:"Status baru atau diproses",href:"/app/sekretariat/surat",action:"Proses surat masuk"},{label:"Dokumen final",value:u.final_document_count,note:`${u.public_document_count} dapat diakses publik`,href:"/app/sekretariat/dokumen",action:"Buka register dokumen"},{label:"Rapat 7 hari ke depan",value:u.upcoming_meeting_count,note:"Agenda rapat yang sudah tersimpan",href:"/app/sekretariat/rapat",action:"Buka agenda rapat"},{label:"Draf dokumen",value:u.draft_document_count,note:"Belum difinalkan",href:"/app/sekretariat/dokumen",action:"Finalkan draf dokumen"}]})]}):null]})}a.s(["default",0,t,"metadata",0,{title:"Sekretariat"}])},67600,function(a){a.n(a.i(88547))}];

//# sourceMappingURL=src_app_app_%28area%29_sekretariat_page_tsx_08te7kom4-apm._.js.map