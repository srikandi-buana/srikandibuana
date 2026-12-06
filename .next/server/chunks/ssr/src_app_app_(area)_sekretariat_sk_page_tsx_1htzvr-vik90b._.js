module.exports=[82427,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(61469),e=a.i(49529),f=a.i(40446),g=a.i(43116);async function h(){let a=await (0,e.H)("secretariat:read"),h=null,i=[],j=[],k=null,l=[],m=!1;try{let b=(0,d.y)(),[c,e,f,g,m]=await Promise.all([b`
        SELECT legal_name, short_name, status, legal_status
        FROM v9.organizations
        WHERE id = ${a.organizationId}
        LIMIT 1
      `,b`
        SELECT
          document.id::text AS id,
          document.reference_no,
          document.number,
          document.title,
          document.document_date::text AS document_date,
          document.owner_label,
          document.visibility,
          document.status
        FROM v9.secretariat_documents AS document
        WHERE document.organization_id = ${a.organizationId}
          AND lower(document.category) = 'sk'
        ORDER BY document.document_date DESC, document.created_at DESC
        LIMIT 100
      `,b`
        SELECT
          application.field_key,
          application.name,
          application.short_name,
          application.route,
          application.is_enabled,
          application.mandate
        FROM v9.field_applications AS application
        WHERE application.organization_id = ${a.organizationId}
        ORDER BY application.display_order, application.name
      `,b`
        SELECT
          count(*) FILTER (WHERE lower(category) = 'sk')::int AS sk_count,
          count(*) FILTER (WHERE status = 'final')::int AS final_count,
          count(*)::int AS total_count
        FROM v9.secretariat_documents
        WHERE organization_id = ${a.organizationId}
      `,b`
        SELECT
          meeting.id::text AS id,
          meeting.reference_no,
          meeting.title,
          meeting.meeting_date::text AS meeting_date,
          latest_minutes.status AS minutes_status,
          COALESCE(decision_count.count, 0)::int AS decision_count
        FROM v9.secretariat_meetings AS meeting
        LEFT JOIN LATERAL (
          SELECT minutes.id, minutes.status
          FROM v9.secretariat_minutes AS minutes
          WHERE minutes.meeting_id = meeting.id
          ORDER BY minutes.revision_no DESC
          LIMIT 1
        ) AS latest_minutes ON true
        LEFT JOIN LATERAL (
          SELECT count(*)::int AS count
          FROM v9.secretariat_meeting_decisions AS decision
          WHERE decision.minutes_id = latest_minutes.id
        ) AS decision_count ON true
        WHERE meeting.organization_id = ${a.organizationId}
          AND meeting.status = 'completed'
          AND latest_minutes.status = 'final'
          AND COALESCE(decision_count.count, 0) > 0
        ORDER BY meeting.meeting_date DESC, meeting.created_at DESC
        LIMIT 20
      `]);h=(0,d._)(c)[0]??null,i=(0,d._)(e),j=(0,d._)(f),k=(0,d._)(g)[0]??null,l=(0,d._)(m)}catch(a){m=!0,console.warn("[secretariat-sk] Source unavailable",a instanceof Error?a.name:"UnknownError")}let n=h?.legal_status?.trim()||"Belum tercatat dalam data organisasi",o=j.filter(a=>a.is_enabled);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(f.K,{eyebrow:"Sekretariat",title:"Struktur & surat keputusan",description:"Register SK, identitas organisasi, bidang terdaftar, dan keputusan rapat yang telah difinalkan.",actions:(0,b.jsx)(c.default,{href:"/app/pengurus/struktur",className:"sb-btn sb-btn-outline",children:"Susunan pengurus"})}),m?(0,b.jsx)(f.m,{tone:"danger",title:"Register belum dapat dimuat",children:"Informasi SK dan struktur tidak ditampilkan sebagai data kosong. Periksa koneksi layanan data lalu coba kembali."}):(0,b.jsxs)(b.Fragment,{children:[(0,b.jsxs)("div",{id:"register-sk",className:"mt-5 grid gap-4 lg:grid-cols-[1.05fr_1fr]",children:[(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Surat keputusan",subtitle:"Dokumen kategori SK yang tercatat pada Sekretariat"}),i.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:i.map(a=>(0,b.jsxs)("li",{className:"px-4 py-3",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-2",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[13px] font-semibold text-ink",children:a.title}),(0,b.jsx)("div",{className:"mt-0.5 font-mono text-[10.5px] text-muted2",children:a.number??a.reference_no})]}),(0,b.jsx)(f.t,{tone:"publik"===a.visibility?"success":"info",children:a.visibility})]}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted",children:[(0,b.jsx)("span",{children:(0,g.n)(a.document_date,"long")}),(0,b.jsx)("span",{children:"·"}),(0,b.jsxs)("span",{children:["Pemilik ",a.owner_label]}),(0,b.jsx)("span",{children:"·"}),(0,b.jsx)(f.T,{status:a.status})]})]},a.id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(f.k,{title:"Belum ada SK tercatat",body:"Dokumen akan muncul setelah Sekretariat meregistrasi SK pada arsip organisasi."})}),(0,b.jsx)("div",{className:"border-t border-line px-4 py-2.5",children:(0,b.jsx)(c.default,{href:"/app/sekretariat/dokumen",className:"text-[11.5px] font-semibold text-primary-700",children:"Buka register dokumen →"})})]}),(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Identitas organisasi",subtitle:"Data organisasi aktif"}),(0,b.jsxs)("div",{className:"space-y-2 px-4 py-3",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"sb-label mb-1",children:"Nama organisasi"}),(0,b.jsx)("div",{className:"text-[13px] font-semibold text-ink",children:h?.legal_name??"Belum tercatat"}),h?.short_name?(0,b.jsx)("div",{className:"text-[11px] text-muted",children:h.short_name}):null]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"sb-label mb-1",children:"Status badan hukum"}),(0,b.jsx)("div",{className:"text-[12.5px] text-ink2",children:n})]}),(0,b.jsxs)("div",{className:"flex items-center gap-2",children:[(0,b.jsx)("span",{className:"sb-label",children:"Status organisasi"}),(0,b.jsx)(f.T,{status:h?.status??"Tidak tersedia"})]})]})]}),(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Bidang terdaftar",subtitle:"Unit dan aplikasi bidang organisasi"}),o.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:o.map(a=>(0,b.jsxs)("li",{className:"px-4 py-2.5",children:[(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,b.jsx)("div",{className:"text-[12.5px] font-medium text-ink",children:a.short_name||a.name}),(0,b.jsx)(f.t,{tone:"success",children:"Aktif"})]}),a.mandate?(0,b.jsx)("p",{className:"mt-1 text-[10.5px] leading-relaxed text-muted",children:a.mandate}):null]},a.field_key))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(f.k,{title:"Belum ada bidang aktif",body:"Status bidang mengikuti data organisasi."})})]})]})]}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Rapat penetapan",subtitle:"Rapat selesai dengan notulen final dan keputusan tercatat",action:(0,b.jsx)(c.default,{href:"/app/sekretariat/rapat",className:"text-[11.5px] font-semibold text-primary-700",children:"Rapat →"})}),l.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:l.map(a=>(0,b.jsxs)("li",{className:"flex flex-wrap items-center justify-between gap-2 px-4 py-2.5",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[12.5px] font-medium text-ink",children:a.title}),(0,b.jsxs)("div",{className:"text-[10.5px] text-muted2",children:[a.reference_no," · ",(0,g.n)(a.meeting_date,"short")]})]}),(0,b.jsxs)(f.t,{tone:"success",children:[a.decision_count," keputusan"]})]},a.id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(f.k,{title:"Belum ada keputusan rapat final",body:"Keputusan akan muncul setelah notulen rapat difinalkan dan butir keputusan diregistrasi."})})]})}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsxs)(f.m,{tone:"info",title:"Status kelembagaan mengikuti dokumen yang tercatat",children:[n,". Halaman ini tidak menetapkan atau menyimpulkan status hukum organisasi di luar data dan dokumen resmi yang diregistrasi."]})}),(0,b.jsx)(f.I,{title:"Ringkasan dokumen keputusan",subtitle:"Angka ringkas dengan arah tindak lanjut — register SK ada pada daftar di atas.",items:[{label:"SK tercatat",value:String(k?.sk_count??0),note:"Register dokumen kategori SK",href:"#register-sk",action:"Buka register SK"},{label:"Dokumen final",value:String(k?.final_count??0),note:String(k?.total_count??0)+" dokumen di register",href:"/app/sekretariat/dokumen",action:"Buka register dokumen"},{label:"Bidang diaktifkan",value:String(o.length),note:"Berdasarkan field_applications",href:"/app/pengurus/pengaturan",action:"Buka pengaturan organisasi"}]})]})]})}a.s(["default",0,h,"metadata",0,{title:"Struktur & SK"}])},34752,function(a){a.n(a.i(82427))}];

//# sourceMappingURL=src_app_app_%28area%29_sekretariat_sk_page_tsx_1htzvr-vik90b._.js.map