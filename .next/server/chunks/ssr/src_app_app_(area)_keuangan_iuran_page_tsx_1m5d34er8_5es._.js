module.exports=[60257,a=>{"use strict";var b=a.i(7997),c=a.i(40446),d=a.i(19447),e=a.i(49529),f=a.i(72288),g=a.i(61469),h=a.i(43116);let i={"allocation-created":{tone:"success",text:"Kontribusi berhasil dialokasikan ke riwayat anggota."},"allocation-corrected":{tone:"success",text:"Koreksi alokasi kontribusi berhasil disimpan dan diaudit."},"allocation-invalid":{tone:"warning",text:"Periksa jurnal, anggota, nominal, dan catatan yang diisi."},"allocation-already-exists":{tone:"warning",text:"Jurnal tersebut sudah memiliki alokasi untuk anggota yang dipilih. Gunakan koreksi pada entri yang ada."},"allocation-exceeds":{tone:"warning",text:"Total alokasi tidak boleh melebihi nilai pendapatan pada jurnal kontribusi terposting."},"allocation-blocked":{tone:"warning",text:"Alokasi tidak dapat dibuat. Pastikan jurnal sudah terposting, bertipe kontribusi, dan keanggotaan berlaku pada tanggal jurnal."},"allocation-correction-blocked":{tone:"warning",text:"Koreksi tidak dapat diterapkan. Periksa status jurnal, keanggotaan, dan sisa nilai yang belum dialokasikan."}};async function j({searchParams:a}){let k=await (0,e.H)("finance:read"),l=(0,f._)(k,"finance:journal:write"),m=a?await a:{},n=m.result?i[m.result]:void 0,o=null,p=[],q=[],r=[],s=!1;try{let a=(0,g.y)(),[b,c,d,e]=await Promise.all([a`
        WITH contribution_journals AS (
          SELECT
            journal.id,
            sum(line.credit - line.debit)::numeric(18,2) AS net_amount
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS line
            ON line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
            AND account.account_type = 'pendapatan'
          WHERE journal.organization_id = ${k.organizationId}
            AND journal.source_type = 'contribution'
            AND journal.status = 'posted'
          GROUP BY journal.id
          HAVING sum(line.credit - line.debit) > 0
        ),
        allocation_summary AS (
          SELECT
            COALESCE(sum(allocation.allocation_amount), 0)::numeric(18,2) AS allocation_total,
            count(*)::int AS allocation_count
          FROM v9.finance_contribution_allocations AS allocation
          WHERE allocation.organization_id = ${k.organizationId}
        )
        SELECT
          COALESCE((SELECT sum(contribution.net_amount) FROM contribution_journals AS contribution), 0)::text AS contribution_total,
          (SELECT count(*)::int FROM contribution_journals) AS entry_count,
          allocation_summary.allocation_total::text AS allocation_total,
          allocation_summary.allocation_count,
          (
            SELECT count(*)::int
            FROM v9.memberships AS membership
            INNER JOIN v9.people AS person
              ON person.id = membership.person_id
              AND person.status = 'active'
            WHERE membership.organization_id = ${k.organizationId}
              AND membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
          ) AS active_members
        FROM allocation_summary
      `,a`
        SELECT
          journal.id::text AS id,
          journal.reference_no,
          journal.journal_date::text AS journal_date,
          journal.description,
          revenue.contribution_amount::text AS contribution_amount,
          COALESCE(allocated.allocated_amount, 0)::text AS allocated_amount,
          (revenue.contribution_amount - COALESCE(allocated.allocated_amount, 0))::text AS available_amount
        FROM v9.finance_journals AS journal
        INNER JOIN LATERAL (
          SELECT sum(line.credit - line.debit)::numeric(18,2) AS contribution_amount
          FROM v9.finance_journal_lines AS line
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
            AND account.account_type = 'pendapatan'
          WHERE line.organization_id = journal.organization_id
            AND line.journal_id = journal.id
        ) AS revenue ON revenue.contribution_amount > 0
        LEFT JOIN LATERAL (
          SELECT sum(allocation.allocation_amount)::numeric(18,2) AS allocated_amount
          FROM v9.finance_contribution_allocations AS allocation
          WHERE allocation.organization_id = journal.organization_id
            AND allocation.journal_id = journal.id
        ) AS allocated ON true
        WHERE journal.organization_id = ${k.organizationId}
          AND journal.source_type = 'contribution'
          AND journal.status = 'posted'
          AND revenue.contribution_amount > COALESCE(allocated.allocated_amount, 0)
        ORDER BY journal.journal_date DESC, journal.created_at DESC
        LIMIT 100
      `,a`
        SELECT
          membership.id::text AS id,
          membership.member_number,
          person.full_name,
          membership.status,
          membership.valid_from::text AS valid_from,
          membership.valid_until::text AS valid_until
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person
          ON person.id = membership.person_id
          AND person.status = 'active'
        WHERE membership.organization_id = ${k.organizationId}
          AND membership.status NOT IN ('pending','archived')
        ORDER BY
          CASE membership.status WHEN 'active' THEN 0 ELSE 1 END,
          person.full_name
        LIMIT 500
      `,a`
        SELECT
          allocation.id::text AS id,
          allocation.journal_id::text AS journal_id,
          journal.reference_no,
          journal.journal_date::text AS journal_date,
          journal.description,
          allocation.membership_id::text AS membership_id,
          membership.member_number,
          person.full_name,
          allocation.allocation_amount::text AS allocation_amount,
          allocation.note,
          allocation.created_at::text AS created_at
        FROM v9.finance_contribution_allocations AS allocation
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = allocation.journal_id
          AND journal.organization_id = allocation.organization_id
          AND journal.status = 'posted'
        INNER JOIN v9.memberships AS membership
          ON membership.id = allocation.membership_id
          AND membership.organization_id = allocation.organization_id
        INNER JOIN v9.people AS person
          ON person.id = membership.person_id
        WHERE allocation.organization_id = ${k.organizationId}
        ORDER BY journal.journal_date DESC, allocation.created_at DESC
        LIMIT 200
      `]);o=(0,g._)(b)[0]??{contribution_total:"0",entry_count:0,allocation_total:"0",allocation_count:0,active_members:0},p=(0,g._)(c),q=(0,g._)(d),r=(0,g._)(e)}catch(a){s=!0,console.warn("[finance-contributions] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let t=n?n.text:void 0;return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(c.K,{eyebrow:"Keuangan · Rincian Kontribusi",title:"Iuran & kontribusi anggota",description:"Telusuri kontribusi sukarela yang sudah terposting dan alokasikan nilainya ke riwayat keanggotaan tanpa membuat tagihan atau kewajiban.",actions:(0,b.jsx)(c.t,{tone:s?"warning":"success",children:s?"Sumber data tidak tersedia":"Terhubung ke jurnal"})}),n?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(c.m,{tone:n.tone,title:"Pembaruan kontribusi",children:t})}):null,s?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(c.m,{tone:"warning",title:"Sumber kontribusi belum dapat dimuat",children:"Database keuangan sedang tidak tersedia. Nilai dan riwayat disembunyikan sampai koneksi pulih."})}):null,l?(0,b.jsxs)(c.N,{className:"mt-5",children:[(0,b.jsx)(c.Y,{title:"Alokasikan kontribusi ke anggota",subtitle:"Pilih jurnal kontribusi yang sudah terposting. Nilai alokasi tidak boleh melebihi sisa nilai pendapatan pada jurnal."}),p.length&&q.length?(0,b.jsxs)("form",{action:d.t,className:"grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4",children:[(0,b.jsxs)("div",{className:"sm:col-span-2",children:[(0,b.jsx)("label",{htmlFor:"contribution-journal",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Jurnal kontribusi terposting"}),(0,b.jsxs)("select",{id:"contribution-journal",name:"journal_id",required:!0,defaultValue:"",className:"sb-input",children:[(0,b.jsx)("option",{value:"",disabled:!0,children:"Pilih jurnal"}),p.map(a=>(0,b.jsxs)("option",{value:a.id,children:[a.reference_no," · ",(0,h.n)(a.journal_date,"short")," · Sisa ",(0,h.p)(Number(a.available_amount))]},a.id))]})]}),(0,b.jsxs)("div",{className:"sm:col-span-2",children:[(0,b.jsx)("label",{htmlFor:"contribution-member",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Anggota penerima alokasi"}),(0,b.jsxs)("select",{id:"contribution-member",name:"membership_id",required:!0,defaultValue:"",className:"sb-input",children:[(0,b.jsx)("option",{value:"",disabled:!0,children:"Pilih anggota"}),q.map(a=>(0,b.jsxs)("option",{value:a.id,children:[a.member_number?a.member_number+" · ":"",a.full_name," · ",a.status]},a.id))]})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"contribution-amount",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Nilai alokasi (Rp)"}),(0,b.jsx)("input",{id:"contribution-amount",name:"allocation_amount",type:"number",min:"0.01",step:"0.01",required:!0,className:"sb-input text-right tabular-nums",placeholder:"0"})]}),(0,b.jsxs)("div",{className:"sm:col-span-2 xl:col-span-3",children:[(0,b.jsx)("label",{htmlFor:"contribution-note",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Catatan / bukti pendukung (opsional)"}),(0,b.jsx)("input",{id:"contribution-note",name:"note",maxLength:1e3,className:"sb-input",placeholder:"Nomor kuitansi atau keterangan penerimaan"})]}),(0,b.jsx)("div",{className:"flex items-end",children:(0,b.jsx)("button",{type:"submit",disabled:s||!p.length||!q.length,className:"sb-btn sb-btn-primary w-full",children:"Simpan alokasi"})})]}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(c.k,{title:q.length?"Tidak ada jurnal kontribusi dengan saldo alokasi":"Belum ada anggota yang dapat dipilih",body:q.length?"Jurnal harus berstatus terposting dan memiliki nilai pendapatan positif yang belum seluruhnya dialokasikan.":"Periksa keanggotaan yang berlaku pada tanggal jurnal sebelum mengalokasikan kontribusi."})})]}):null,(0,b.jsx)("div",{id:"riwayat-alokasi",children:(0,b.jsxs)(c.N,{className:"mt-5",children:[(0,b.jsx)(c.Y,{title:"Riwayat alokasi per anggota",subtitle:`${r.length} catatan terbaru \xb7 maksimal 200`,action:(0,b.jsx)(c.t,{tone:"neutral",children:"Sumber: jurnal terposting"})}),r.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:r.map(a=>(0,b.jsxs)("article",{className:"grid gap-3 px-4 py-3 xl:grid-cols-[1fr_auto]",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] text-muted2",children:a.reference_no}),(0,b.jsx)(c.t,{tone:"success",children:"Terverifikasi dari jurnal"})]}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-semibold text-ink",children:a.full_name}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted2",children:[a.member_number?a.member_number+" · ":"",(0,h.n)(a.journal_date,"short")," · ",a.description]}),a.note?(0,b.jsxs)("div",{className:"mt-1 text-[10.5px] text-muted",children:["Catatan: ",a.note]}):null]}),(0,b.jsxs)("div",{className:"flex flex-wrap items-center justify-between gap-3 xl:justify-end",children:[(0,b.jsxs)("div",{className:"text-right",children:[(0,b.jsx)("div",{className:"text-[9.5px] text-muted",children:"Nilai kontribusi"}),(0,b.jsx)("div",{className:"text-[13px] font-semibold tabular-nums text-ink",children:(0,h.p)(Number(a.allocation_amount))})]}),l?(0,b.jsxs)("details",{className:"min-w-[240px]",children:[(0,b.jsx)("summary",{className:"sb-btn sb-btn-outline !h-8 cursor-pointer !px-3 text-[10px]",children:"Koreksi alokasi"}),(0,b.jsxs)("form",{action:d.K,className:"mt-2 space-y-2 rounded-lg border border-line bg-paper p-3",children:[(0,b.jsx)("input",{type:"hidden",name:"allocation_id",value:a.id}),(0,b.jsx)("label",{className:"block text-[10px] font-semibold text-muted",children:"Anggota"}),(0,b.jsx)("select",{name:"membership_id",required:!0,defaultValue:a.membership_id,className:"sb-input !h-9 text-[10.5px]",children:q.map(a=>(0,b.jsxs)("option",{value:a.id,children:[a.member_number?a.member_number+" · ":"",a.full_name]},a.id))}),(0,b.jsx)("label",{className:"block text-[10px] font-semibold text-muted",children:"Nilai (Rp)"}),(0,b.jsx)("input",{name:"allocation_amount",type:"number",min:"0.01",step:"0.01",required:!0,defaultValue:a.allocation_amount,className:"sb-input !h-9 text-right tabular-nums"}),(0,b.jsx)("label",{className:"block text-[10px] font-semibold text-muted",children:"Alasan koreksi (wajib)"}),(0,b.jsx)("input",{name:"correction_note",required:!0,minLength:3,maxLength:1e3,className:"sb-input !h-9",placeholder:"Jelaskan alasan koreksi"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary w-full",children:"Simpan koreksi"})]})]}):null]})]},a.id))}):(0,b.jsx)("div",{className:"p-5",children:(0,b.jsx)(c.k,{title:"Belum ada alokasi kontribusi",body:"Setelah jurnal kontribusi terposting, pengelola Keuangan dapat mengalokasikan nilainya ke anggota berdasarkan bukti penerimaan."})})]})}),(0,b.jsxs)("div",{className:"mt-4 grid gap-3 md:grid-cols-2",children:[(0,b.jsx)(c.m,{tone:"warning",title:"Iuran wajib belum ditetapkan",children:"Sistem tidak membuat tagihan, tunggakan, tarif, atau tanggal jatuh tempo. Kebijakan iuran hanya dapat diaktifkan setelah diputuskan melalui musyawarah atau keputusan organisasi."}),(0,b.jsx)(c.m,{tone:"info",title:"Pemisahan buku besar dan sub-ledger",children:"Alokasi hanya memberi identitas anggota pada bagian dari jurnal kontribusi yang sudah terposting. Alokasi tidak mengubah saldo buku besar, tidak menerima uang, dan tidak menggantikan bukti pembayaran."})]}),(0,b.jsx)(c.I,{title:"Ringkasan kontribusi",subtitle:"Angka ringkas dengan arah tindak lanjut — alokasi dikelola dari riwayat di atas.",items:[{label:"Kontribusi terposting",value:s?"—":(0,h.p)(Number(o?.contribution_total??0)),note:`${o?.entry_count??0} jurnal sumber kontribusi`,href:"#riwayat-alokasi",action:"Buka riwayat alokasi"},{label:"Sudah dialokasikan",value:s?"—":(0,h.p)(Number(o?.allocation_total??0)),note:`${o?.allocation_count??0} catatan per anggota`,href:"#riwayat-alokasi",action:"Periksa alokasi"},{label:"Belum dialokasikan",value:s?"—":(0,h.p)(Number(o?.contribution_total??0)-Number(o?.allocation_total??0)),note:"Masih berada di buku besar organisasi",href:"#riwayat-alokasi",action:"Alokasikan sekarang"},{label:"Anggota aktif",value:s?"—":o?.active_members??0,note:"Keanggotaan berlaku hari ini",href:"#riwayat-alokasi",action:"Tinjau per anggota"}]})]})}a.s(["default",0,j,"metadata",0,{title:"Iuran & Kontribusi"}])},19702,function(a){a.n(a.i(60257))}];

//# sourceMappingURL=src_app_app_%28area%29_keuangan_iuran_page_tsx_1m5d34er8_5es._.js.map