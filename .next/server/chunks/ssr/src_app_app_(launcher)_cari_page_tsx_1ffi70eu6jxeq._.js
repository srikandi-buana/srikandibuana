module.exports=[36372,a=>{"use strict";var b=a.i(7997),c=a.i(95936);a.i(70396);var d=a.i(73727),e=a.i(11981);let f=[{label:"Jurnal keuangan",meta:"Keuangan · buku besar",href:"/app/keuangan/jurnal",words:"jurnal keuangan buku besar akuntansi transaksi"},{label:"Buku besar",meta:"Keuangan · akun & saldo",href:"/app/keuangan/buku-besar",words:"buku besar ledger akun saldo"},{label:"Kas & bank",meta:"Keuangan · rekening dan saldo",href:"/app/keuangan/kas-bank",words:"kas bank rekening saldo setoran mutasi"},{label:"Anggaran",meta:"Keuangan · kesiapan anggaran",href:"/app/keuangan/anggaran",words:"anggaran budget rencana alokasi"},{label:"Persetujuan",meta:"Pengurus · antrean keputusan",href:"/app/pengurus/persetujuan",words:"persetujuan approval setuju keputusan menunggu"},{label:"Agenda & rapat",meta:"Pengurus · jadwal",href:"/app/pengurus/rapat",words:"agenda rapat jadwal pertemuan notulen"},{label:"Dokumen keputusan",meta:"Sekretariat · arsip",href:"/app/sekretariat/dokumen",words:"dokumen surat arsip keputusan sk"},{label:"Data anggota",meta:"Bidang · organisasi dan keanggotaan",href:"/app/bidang/organisasi/data",words:"anggota data keanggotaan profil"},{label:"Lahan & petak",meta:"Bidang · pertanian",href:"/app/bidang/pertanian/data",words:"lahan petak pertanian komoditas panen"},{label:"Produk & stok",meta:"Bidang · usaha",href:"/app/bidang/usaha/data",words:"produk stok usaha inventaris barang"},{label:"Data pelatihan",meta:"Bidang · pemberdayaan",href:"/app/bidang/pelatihan/data",words:"pelatihan peserta kelas materi"},{label:"Kasir POS",meta:"POS · pesanan draf",href:"/app/pos",words:"pos kasir penjualan pesanan"},{label:"Notifikasi",meta:"Beranda · layanan belum aktif",href:"/app/notifikasi",words:"notifikasi pemberitahuan pesan"},{label:"Studio Pengelola",meta:"Platform · konfigurasi",href:"/studio",words:"studio pengelola konfigurasi website tema"}];[...e.b.map(a=>({group:"Menu",label:a.short,meta:a.audience,href:a.href,hay:`${a.name} ${a.short} ${a.audience} ${a.description} aplikasi`.toLowerCase()})),...f.map(a=>({group:"Menu",label:a.label,meta:a.meta,href:a.href,hay:`${a.label} ${a.meta} ${a.words}`.toLowerCase()}))];var g=a.i(15543),h=a.i(49529),i=a.i(72288),j=a.i(61469);function k(a,b){let c=b.map(b=>({group:a,label:b.label,meta:b.meta,href:b.href,hay:`${b.label} ${b.meta}`.toLocaleLowerCase("id-ID")}));return c.length?{group:a,hits:c}:null}async function l(a,b){let c=b.trim().replace(/\s+/g," ").slice(0,80);if(c.length<2)return[];let d=`%${c}%`,e=(0,j.y)(),f=!a.field||(0,i._)(a,"organization:read")||(0,i._)(a,"field:read")?null:a.field,g=[];if((0,i._)(a,"organization:read")||(0,i._)(a,"membership:activate")||(0,i._)(a,"field:organisasi:read")){let b=(0,i._)(a,"membership:activate")?"/app/sekretariat/anggota":(0,i._)(a,"field:organisasi:read")?"/app/bidang/organisasi/data":"/app/pengurus/anggota";g.push(e`
        SELECT
          person.full_name AS label,
          concat_ws(' · ', NULLIF(membership.member_number, ''), membership.status) AS meta,
          ${b} AS href
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person ON person.id = membership.person_id
        WHERE membership.organization_id = ${a.organizationId}
          AND membership.status IN ('pending', 'active')
          AND (
            person.full_name ILIKE ${d}
            OR COALESCE(person.preferred_name, '') ILIKE ${d}
            OR COALESCE(membership.member_number, '') ILIKE ${d}
          )
        ORDER BY person.full_name
        LIMIT 6
      `.then(a=>k("Anggota",(0,j._)(a))))}if(((0,i._)(a,"organization:read")||(0,i._)(a,"field:read")||a.field&&(0,i._)(a,`field:${a.field}:read`))&&g.push(e`
        SELECT
          title AS label,
          concat_ws(' · ', reference_no, field_key, status) AS meta,
          ('/app/bidang/' || field_key) AS href
        FROM v9.field_programs
        WHERE organization_id = ${a.organizationId}
          AND (${f}::text IS NULL OR field_key = ${f})
          AND (title ILIKE ${d} OR reference_no ILIKE ${d})
        ORDER BY updated_at DESC, title
        LIMIT 6
      `.then(a=>k("Program",(0,j._)(a)))),(0,i._)(a,"organization:read")||(0,i._)(a,"catalog:read")||(0,i._)(a,"field:usaha:read")){let b=(0,i._)(a,"pos:sell")&&!(0,i._)(a,"field:usaha:read")?"/app/pos":"/app/bidang/usaha/data";g.push(e`
        SELECT
          product_name AS label,
          concat_ws(' · ', reference_no, sku, status) AS meta,
          ${b} AS href
        FROM v9.business_products
        WHERE organization_id = ${a.organizationId}
          AND (${(0,i._)(a,"organization:read")||(0,i._)(a,"field:usaha:read")} = true
            OR (status = 'active' AND publication_status = 'published'))
          AND status <> 'archived'
          AND (product_name ILIKE ${d} OR sku ILIKE ${d} OR reference_no ILIKE ${d})
        ORDER BY updated_at DESC, product_name
        LIMIT 6
      `.then(a=>k("Produk",(0,j._)(a))))}if(((0,i._)(a,"organization:read")||(0,i._)(a,"field:read")||a.field&&(0,i._)(a,`field:${a.field}:read`))&&g.push(e`
        SELECT
          plot.plot_code AS label,
          concat_ws(' · ', plot.commodity, plot.village, plot.status) AS meta,
          '/app/bidang/pertanian/data' AS href
        FROM v9.agriculture_plots AS plot
        WHERE plot.organization_id = ${a.organizationId}
          AND (${f}::text IS NULL OR plot.field_key = ${f})
          AND (
            plot.plot_code ILIKE ${d}
            OR plot.owner_label ILIKE ${d}
            OR plot.commodity ILIKE ${d}
            OR plot.village ILIKE ${d}
          )
        ORDER BY plot.updated_at DESC, plot.plot_code
        LIMIT 6
      `.then(a=>k("Lahan",(0,j._)(a)))),(0,i._)(a,"documents:read")){let b=(0,i._)(a,"organization:read")||(0,i._)(a,"documents:publish");g.push(e`
        SELECT
          title AS label,
          concat_ws(' · ', reference_no, category, status) AS meta,
          ${b?"/app/sekretariat/dokumen":"/dokumen"} AS href
        FROM v9.secretariat_documents
        WHERE organization_id = ${a.organizationId}
          AND (
            (status = 'final' AND visibility = 'publik')
            OR (
              ${b}
              AND status <> 'arsip'
            )
          )
          AND (title ILIKE ${d} OR reference_no ILIKE ${d} OR number ILIKE ${d})
        ORDER BY updated_at DESC, title
        LIMIT 6
      `.then(a=>k("Dokumen",(0,j._)(a))))}return(0,i._)(a,"finance:read")&&g.push(e`
        SELECT
          reference_no AS label,
          concat_ws(' · ', journal_date::text, description, status) AS meta,
          '/app/keuangan/jurnal' AS href
        FROM v9.finance_journals
        WHERE organization_id = ${a.organizationId}
          AND (reference_no ILIKE ${d} OR description ILIKE ${d})
        ORDER BY journal_date DESC, created_at DESC
        LIMIT 6
      `.then(a=>k("Jurnal",(0,j._)(a)))),(await Promise.all(g)).filter(a=>null!==a)}var m=a.i(40446);async function n({searchParams:a}){let i=await (0,h.k)();i||(0,d.redirect)("/masuk");let{q:j}=await a,k=(j??"").trim().replace(/\s+/g," ").slice(0,80),o=k.toLocaleLowerCase("id-ID"),p=[...e.b.filter(a=>(0,g.G)(i,a.key)).map(a=>({group:"Aplikasi",label:a.name,meta:a.audience,href:a.href,hay:`${a.name} ${a.short} ${a.audience} ${a.description}`.toLocaleLowerCase("id-ID")})),...f.filter(a=>(0,g.b)(i,a.href)).map(a=>({group:"Menu",label:a.label,meta:a.meta,href:a.href,hay:`${a.label} ${a.meta} ${a.words}`.toLocaleLowerCase("id-ID")}))],q=o.length>=2?p.filter(a=>a.hay.includes(o)).filter((a,b,c)=>c.findIndex(b=>b.href===a.href)===b).slice(0,40):[],r=[],s=!1;if(k.length>=2)try{r=await l(i,k)}catch(a){s=!0,console.warn("[workspace-search-page] Operational index unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let t=[...["Aplikasi","Menu"].map(a=>({group:a,hits:q.filter(b=>b.group===a)})).filter(a=>a.hits.length>0),...r.map(a=>({group:a.group,hits:a.hits}))],u=t.reduce((a,b)=>a+b.hits.length,0);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(m.K,{eyebrow:"Pencarian workspace",title:k?`Hasil untuk “${k}”`:"Cari aplikasi, menu, dan data",description:"Hasil pencarian menampilkan tujuan kerja dan rekaman operasional sesuai hak akses serta lingkup akun Anda."}),(0,b.jsxs)("form",{className:"mb-4 flex flex-wrap gap-2",action:"/app/cari",children:[(0,b.jsx)("input",{name:"q",defaultValue:k,maxLength:80,className:"sb-input min-w-0 flex-1",placeholder:"Cari nama anggota, program, produk, dokumen, jurnal, atau menu…","aria-label":"Kata kunci"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary",children:"Cari"})]}),(0,b.jsx)(m.m,{tone:"info",title:"Pencarian mengikuti kewenangan akun",children:"Rekaman operasional hanya diambil dari database organisasi dan hanya ditampilkan pada domain yang dapat diakses akun Anda."}),s?(0,b.jsx)("div",{className:"mt-3",children:(0,b.jsx)(m.m,{tone:"warning",title:"Data operasional sementara tidak tersedia",children:"Tujuan aplikasi dan menu tetap dapat dicari. Rekaman operasional belum berhasil dimuat; coba kembali beberapa saat lagi."})}):null,k.length>=2?t.length?(0,b.jsxs)(m.N,{className:"mt-4",children:[(0,b.jsx)(m.Y,{title:"Semua hasil",subtitle:`${u} hasil dalam ${t.length} kelompok`}),(0,b.jsx)("div",{className:"divide-y divide-line",children:t.map(a=>(0,b.jsxs)("section",{"aria-label":`Hasil ${a.group}`,children:[(0,b.jsxs)("h2",{className:"bg-paper px-4 py-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted2",children:[a.group," · ",a.hits.length]}),(0,b.jsx)("ul",{className:"divide-y divide-line",children:a.hits.map(d=>(0,b.jsx)("li",{children:(0,b.jsxs)(c.default,{href:d.href,className:"flex items-center justify-between gap-3 px-4 py-2.5 transition hover:bg-paper",children:[(0,b.jsxs)("span",{className:"min-w-0",children:[(0,b.jsx)("span",{className:"block truncate text-[12.5px] font-medium text-ink",children:d.label}),(0,b.jsx)("span",{className:"block truncate text-[10.5px] text-muted2",children:d.meta})]}),(0,b.jsx)(m.t,{tone:"neutral",children:a.group})]})},a.group+d.href+d.label))})]},a.group))})]}):s?(0,b.jsx)(m.N,{className:"mt-4 p-6",children:(0,b.jsx)(m.k,{title:"Hasil menu belum ditemukan",body:"Data operasional sedang terganggu. Coba gunakan kata kunci lain setelah layanan pulih."})}):(0,b.jsx)(m.N,{className:"mt-4 p-6",children:(0,b.jsx)(m.k,{title:`Tidak ada hasil untuk “${k}”`,body:"Coba kata kunci lain, atau periksa ejaan."})}):(0,b.jsx)(m.N,{className:"mt-4 p-6",children:(0,b.jsx)(m.k,{title:"Mulai mencari",body:"Ketik minimal dua karakter untuk mencari aplikasi, menu, dan rekaman operasional yang diizinkan."})})]})}a.s(["default",0,n,"metadata",0,{title:"Pencarian"}],36372)},90770,function(a){a.n(a.i(36372))}];

//# sourceMappingURL=src_app_app_%28launcher%29_cari_page_tsx_1ffi70eu6jxeq._.js.map