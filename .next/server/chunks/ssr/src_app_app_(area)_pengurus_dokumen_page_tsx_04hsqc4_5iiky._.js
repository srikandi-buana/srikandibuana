module.exports=[49131,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(29608),f=a.i(40446),g=a.i(61469),h=a.i(49529),i=a.i(72288),j=a.i(43116);let k={publik:"Publik",internal:"Internal",terbatas:"Terbatas"},l={draft:"Draf",final:"Final",arsip:"Arsip"};async function m(){let a=await (0,h.H)("organization:read"),m=(0,i._)(a,"secretariat:read"),n=null,o=[],p=!1;try{let b=(0,g.y)(),[c,d]=await Promise.all([b`
        SELECT
          count(*)::int AS total_count,
          count(*) FILTER (WHERE status = 'final')::int AS final_count,
          count(*) FILTER (WHERE status = 'draft')::int AS draft_count,
          count(*) FILTER (WHERE status = 'final' AND visibility = 'publik')::int AS public_count,
          count(*) FILTER (WHERE status = 'arsip')::int AS archived_count
        FROM v9.secretariat_documents
        WHERE organization_id = ${a.organizationId}
          AND (
            (${m} = true AND status <> 'arsip')
            OR (${m} = false AND status = 'final' AND visibility = 'publik')
          )
      `,b`
        SELECT
          document.id::text AS id,
          document.reference_no,
          document.number,
          document.title,
          document.category,
          document.document_date::text AS document_date,
          document.owner_label,
          document.visibility,
          document.status,
          document.description,
          latest_file.revision_no AS file_revision,
          latest_file.file_name,
          latest_file.mime_type
        FROM v9.secretariat_documents AS document
        LEFT JOIN LATERAL (
          SELECT file.revision_no, file.file_name, file.mime_type
          FROM v9.secretariat_document_files AS file
          WHERE file.document_id = document.id
          ORDER BY file.revision_no DESC
          LIMIT 1
        ) AS latest_file ON true
        WHERE document.organization_id = ${a.organizationId}
          AND (
            (${m} = true AND document.status <> 'arsip')
            OR (
              ${m} = false
              AND document.status = 'final'
              AND document.visibility = 'publik'
            )
          )
        ORDER BY document.document_date DESC, document.created_at DESC
        LIMIT 200
      `]);n=(0,g._)(c)[0]??null,o=(0,g._)(d)}catch(a){p=!0,console.warn("[pengurus-documents] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(f.K,{eyebrow:"Pengurus Harian",title:"Dokumen organisasi",description:"Dokumen yang tersimpan pada register Sekretariat, dengan klasifikasi akses sesuai kewenangan akun.",actions:m?(0,b.jsxs)(c.default,{href:"/app/sekretariat/dokumen",className:"sb-btn sb-btn-outline",children:["Kelola arsip ",(0,b.jsx)(d.f,{size:13})]}):(0,b.jsxs)(f.t,{tone:"neutral",children:[(0,b.jsx)(e.f,{size:11,className:"mr-1 inline"})," Baca dokumen publik"]})}),p?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(f.m,{tone:"warning",title:"Register dokumen belum dapat dimuat",children:"Koneksi ke register Sekretariat sedang tidak tersedia. Daftar dokumen contoh tidak ditampilkan."})}):null,n?(0,b.jsxs)(b.Fragment,{children:[m?null:(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(f.m,{tone:"info",title:"Tampilan dokumen publik",children:"Akun ini hanya menampilkan dokumen berstatus final dan berklasifikasi publik. Dokumen internal atau terbatas tidak disertakan pada hasil maupun angka ringkasan."})}),(0,b.jsx)("div",{id:"register-dokumen",children:(0,b.jsxs)(f.N,{className:"mt-4",children:[(0,b.jsx)(f.Y,{title:"Register dokumen",subtitle:m?`${o.length} dokumen terbaru yang dapat dilihat akun ini`:`${o.length} dokumen publik final`,action:(0,b.jsx)(f.t,{tone:"neutral",children:"Sumber Sekretariat"})}),o.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[820px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Nomor / tanggal"}),(0,b.jsx)("th",{children:"Judul dokumen"}),(0,b.jsx)("th",{children:"Kategori"}),(0,b.jsx)("th",{children:"Pemilik"}),(0,b.jsx)("th",{children:"Akses"}),(0,b.jsx)("th",{children:"Status"}),(0,b.jsx)("th",{children:"Berkas"})]})}),(0,b.jsx)("tbody",{children:o.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsxs)("td",{className:"whitespace-nowrap",children:[(0,b.jsx)("div",{className:"font-mono text-[10px] text-muted",children:a.number??a.reference_no}),(0,b.jsx)("div",{className:"mt-0.5 text-[9.5px] text-muted2",children:(0,j.n)(a.document_date,"short")})]}),(0,b.jsxs)("td",{className:"max-w-[260px]",children:[(0,b.jsx)("div",{className:"font-medium text-ink",children:a.title}),a.description?(0,b.jsx)("div",{className:"mt-0.5 line-clamp-2 text-[10px] text-muted",children:a.description}):null]}),(0,b.jsx)("td",{className:"text-muted",children:a.category}),(0,b.jsx)("td",{className:"text-muted",children:a.owner_label}),(0,b.jsx)("td",{children:(0,b.jsx)(f.t,{tone:"publik"===a.visibility?"success":"terbatas"===a.visibility?"warning":"neutral",children:k[a.visibility]})}),(0,b.jsx)("td",{children:(0,b.jsx)(f.t,{tone:"final"===a.status?"success":"warning",children:l[a.status]})}),(0,b.jsx)("td",{className:"text-[10px] text-muted",children:a.file_name?(0,b.jsxs)("span",{children:[a.file_name,a.file_revision?` \xb7 v${a.file_revision}`:""]}):"Belum ada berkas"})]},a.id))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(f.k,{title:"Belum ada dokumen yang dapat ditampilkan",body:m?"Dokumen akan muncul setelah diregistrasi pada modul Sekretariat.":"Belum ada dokumen final berklasifikasi publik pada register organisasi."})})]})}),m?(0,b.jsx)(f.I,{title:"Ringkasan dokumen",subtitle:"Angka ringkas dengan arah tindak lanjut — register lengkap ada pada daftar di atas.",items:[{label:"Dokumen aktif",value:n.total_count,note:"Draf dan final",href:"#register-dokumen",action:"Buka register"},{label:"Final",value:n.final_count,note:"Telah difinalkan",href:"#register-dokumen",action:"Lihat dokumen final"},{label:"Draf",value:n.draft_count,note:"Menunggu pemeriksaan",href:"#register-dokumen",action:"Periksa draf"},{label:"Publik",value:n.public_count,note:"Final dan dapat diakses publik",href:"/dokumen",action:"Lihat versi publik"}]}):null]}):null,(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(f.m,{tone:"warning",title:"Klasifikasi akses tetap berlaku",children:"Dokumen internal dan terbatas tidak disajikan melalui halaman umum Pengurus. Akun dengan kewenangan Sekretariat dapat membuka register lengkap dan mengikuti kontrol akses pada modul pemilik dokumen."})})]})}a.s(["default",0,m,"metadata",0,{title:"Dokumen Organisasi"}])},13376,function(a){a.n(a.i(49131))}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_dokumen_page_tsx_04hsqc4_5iiky._.js.map