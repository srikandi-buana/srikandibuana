module.exports=[10716,a=>{"use strict";var b=a.i(7997),c=a.i(95936);a.i(70396);var d=a.i(73727),e=a.i(56092),f=a.i(95550),g=a.i(61469),h=a.i(60515),i=a.i(66497),j=a.i(43116),k=a.i(40446);let l=[{value:"",label:"Semua"},{value:"laporan",label:"Laporan"},{value:"sk",label:"SK"},{value:"sop",label:"SOP"},{value:"surat",label:"Surat"},{value:"notulen",label:"Notulen"},{value:"publikasi",label:"Publikasi"}];async function m({searchParams:a}){(await (0,e.f)()).features.documents||(0,d.notFound)();let{kategori:n}=await a,o=l.some(a=>a.value===n)?n??"":"",p=await (0,h.f)("public-documents",async()=>{let a=(0,g.y)(),b=await a`
        SELECT
          document.id::text AS id,
          document.reference_no,
          document.number,
          document.title,
          document.category,
          document.document_date::text AS document_date,
          document.owner_label,
          latest_file.file_name,
          latest_file.size_bytes
        FROM v9.secretariat_documents AS document
        INNER JOIN LATERAL (
          SELECT file.file_name, file.size_bytes
          FROM v9.secretariat_document_files AS file
          WHERE file.document_id = document.id
          ORDER BY file.revision_no DESC
          LIMIT 1
        ) AS latest_file ON true
        WHERE document.status = 'final'
          AND document.visibility = 'publik'
          AND (
            ${o} = ''
            OR lower(document.category) = ${o}
          )
        ORDER BY document.document_date DESC, document.created_at DESC
        LIMIT 200
      `;return(0,g._)(b)},[]);if(p.unavailable)return(0,b.jsxs)("div",{className:"sb-shell py-12",children:[(0,b.jsx)("div",{className:"sb-label mb-2",children:"Transparansi"}),(0,b.jsx)("h1",{className:"font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]",children:"Dokumen publik."}),(0,b.jsx)("p",{className:"mt-2 max-w-2xl text-[13.5px] text-muted",children:"Dokumen publik yang telah difinalkan dan disetujui dapat diakses di halaman ini."}),(0,b.jsx)(i.f,{resource:"Dokumen publik",retryHref:"/dokumen"})]});let q=p.data;return(0,b.jsxs)("div",{className:"sb-shell py-12",children:[(0,b.jsx)("div",{className:"sb-label mb-2",children:"Transparansi"}),(0,b.jsx)("h1",{className:"font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]",children:"Dokumen publik."}),(0,b.jsx)("p",{className:"mt-2 max-w-2xl text-[13.5px] text-muted",children:"Hanya dokumen resmi yang sudah final dan memang dibuka untuk umum yang tersedia untuk diunduh. Dokumen internal dan terbatas tidak kami tampilkan."}),(0,b.jsx)("div",{className:"mt-6 flex flex-wrap gap-2",children:l.map(a=>(0,b.jsx)(c.default,{href:a.value?`/dokumen?kategori=${a.value}`:"/dokumen",className:`sb-chip ${o===a.value?"!border-primary-600 !bg-primary-50 !text-primary-800":""}`,children:a.label},a.value||"all"))}),(0,b.jsxs)(k.N,{className:"mt-6",children:[(0,b.jsx)(k.Y,{title:"Daftar dokumen",subtitle:`${q.length} dokumen tersedia untuk publik`,action:(0,b.jsx)(k.t,{tone:"success",children:"Final & publik"})}),q.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[760px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Nomor / referensi"}),(0,b.jsx)("th",{children:"Judul"}),(0,b.jsx)("th",{children:"Kategori"}),(0,b.jsx)("th",{children:"Tanggal"}),(0,b.jsx)("th",{children:"Berkas"})]})}),(0,b.jsx)("tbody",{children:q.map(a=>{var d;return(0,b.jsxs)("tr",{children:[(0,b.jsxs)("td",{children:[(0,b.jsx)("div",{className:"font-mono text-[11px] text-muted",children:a.number??"—"}),(0,b.jsx)("div",{className:"mt-1 font-mono text-[9.5px] text-muted2",children:a.reference_no})]}),(0,b.jsxs)("td",{children:[(0,b.jsx)("div",{className:"font-medium text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 text-[10.5px] text-muted",children:["Pemilik: ",a.owner_label]})]}),(0,b.jsx)("td",{children:(0,b.jsx)(k.t,{tone:"neutral",children:a.category})}),(0,b.jsx)("td",{className:"whitespace-nowrap text-muted",children:(0,j.n)(a.document_date)}),(0,b.jsxs)("td",{children:[(0,b.jsxs)(c.default,{href:`/api/secretariat/documents/${a.id}/file`,className:"inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary-700",children:[(0,b.jsx)(f.f,{size:12})," Unduh"]}),(0,b.jsxs)("div",{className:"mt-1 text-[10px] text-muted2",children:[a.file_name," · ",(d=a.size_bytes)>=1048576?`${(d/1048576).toFixed(1)} MiB`:`${Math.ceil(d/1024)} KiB`]})]})]},a.id)})})]})}):(0,b.jsx)("div",{className:"px-5 py-12",children:(0,b.jsx)(k.k,{title:"Belum ada dokumen publik",body:"Dokumen akan tampil setelah Sekretariat meresmikannya untuk umum."})})]}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsxs)(k.m,{tone:"info",title:"Permintaan dokumen",children:["Untuk permintaan dokumen di luar daftar ini, ajukan melalui"," ",(0,b.jsx)(c.default,{href:"/kontak?tujuan=informasi",className:"font-semibold underline",children:"halaman kontak"}),". Permintaan Anda akan ditinjau oleh pengurus sesuai aturan organisasi."]})})]})}a.s(["default",0,m,"dynamic",0,"force-dynamic","metadata",0,{title:"Dokumen Publik",description:"Dokumen publik KWT Srikandi Buana yang telah difinalkan dan disetujui untuk diakses."}])},10183,function(a){a.n(a.i(10716))}];

//# sourceMappingURL=src_app_%28public%29_dokumen_page_tsx_1qkpp3033g49e._.js.map