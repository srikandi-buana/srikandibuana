module.exports=[49990,a=>{"use strict";var b=a.i(7997),c=a.i(68131),d=a.i(40446),e=a.i(61469),f=a.i(49529),g=a.i(43116);async function h(){let a=await (0,f.H)("member:self"),h=[],i=0,j=!1;try{let b=(0,e.y)(),c=await b`
      SELECT
        allocation.id::text AS id,
        journal.reference_no,
        journal.journal_date::text AS journal_date,
        journal.description,
        membership.member_number,
        allocation.allocation_amount::text AS allocation_amount,
        allocation.note
      FROM v9.user_accounts AS account
      INNER JOIN v9.memberships AS membership
        ON membership.person_id = account.person_id
        AND membership.organization_id = ${a.organizationId}
      INNER JOIN v9.finance_contribution_allocations AS allocation
        ON allocation.membership_id = membership.id
        AND allocation.organization_id = membership.organization_id
      INNER JOIN v9.finance_journals AS journal
        ON journal.id = allocation.journal_id
        AND journal.organization_id = allocation.organization_id
        AND journal.status = 'posted'
      WHERE account.id = ${a.userId}
      ORDER BY journal.journal_date DESC, allocation.created_at DESC
      LIMIT 200
    `;i=(h=(0,e._)(c)).reduce((a,b)=>a+Number(b.allocation_amount),0)}catch(a){j=!0,console.warn("[member-contributions] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(d.K,{eyebrow:"Portal Anggota",title:"Kontribusi saya",description:"Riwayat kontribusi yang telah dialokasikan ke keanggotaan Anda oleh pengelola Keuangan berdasarkan jurnal organisasi yang sudah terposting.",actions:(0,b.jsx)(d.t,{tone:j?"warning":"success",children:j?"Sumber data tidak tersedia":"Data terhubung"})}),j?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(d.m,{tone:"warning",title:"Riwayat kontribusi belum dapat dimuat",children:"Koneksi ke buku besar sedang tidak tersedia. Nilai dan catatan pribadi disembunyikan sampai sumber data pulih."})}):null,(0,b.jsx)("div",{id:"riwayat-kontribusi",children:(0,b.jsxs)(d.N,{className:"mt-5",children:[(0,b.jsx)(d.Y,{title:"Riwayat kontribusi",subtitle:"Bukan tagihan atau daftar tunggakan iuran"}),h.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:h.map(a=>(0,b.jsxs)("article",{className:"flex flex-wrap items-start justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] text-muted2",children:a.reference_no}),(0,b.jsx)(d.t,{tone:"success",children:"Jurnal terposting"})]}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-semibold text-ink",children:a.description}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted2",children:[(0,g.n)(a.journal_date,"short"),a.member_number?` \xb7 ${a.member_number}`:""]}),a.note?(0,b.jsxs)("div",{className:"mt-1 text-[10.5px] text-muted",children:["Catatan: ",a.note]}):null]}),(0,b.jsxs)("div",{className:"text-right",children:[(0,b.jsx)("div",{className:"text-[9.5px] text-muted",children:"Nilai kontribusi"}),(0,b.jsx)("div",{className:"text-[13px] font-semibold tabular-nums text-ink",children:(0,g.p)(Number(a.allocation_amount))})]})]},a.id))}):(0,b.jsx)("div",{className:"p-5",children:(0,b.jsx)(d.k,{title:j?"Data belum tersedia":"Belum ada kontribusi yang dialokasikan",body:j?"Riwayat tidak dapat dimuat saat ini.":"Catatan akan muncul setelah pengelola Keuangan menghubungkan kontribusi yang telah tercatat di buku besar dengan keanggotaan Anda. Tidak ada nilai perkiraan yang ditampilkan.",icon:(0,b.jsx)(c.f,{size:24})})})]})}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(d.m,{tone:"info",title:"Kontribusi tidak sama dengan iuran wajib",children:"Sistem belum menetapkan tarif, kewajiban, tunggakan, atau tanggal jatuh tempo. Halaman ini hanya menampilkan alokasi kontribusi yang sudah diverifikasi melalui jurnal organisasi."})}),(0,b.jsx)(d.I,{title:"Ringkasan kontribusi anggota",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian per catatan ada pada riwayat di atas.",items:[{label:"Total kontribusi tercatat",value:j?"—":(0,g.p)(i),note:"Hanya alokasi dari jurnal terposting",href:"#riwayat-kontribusi",action:"Buka riwayat kontribusi"},{label:"Catatan kontribusi",value:j?"—":h.length,note:"Maksimal 200 entri terbaru",href:"#riwayat-kontribusi",action:"Periksa catatan kontribusi"}]})]})}a.s(["default",0,h,"metadata",0,{title:"Kontribusi Saya"}])},52067,function(a){a.n(a.i(49990))}];

//# sourceMappingURL=src_app_app_%28area%29_anggota_kontribusi_page_tsx_1y60idr1ggnna._.js.map