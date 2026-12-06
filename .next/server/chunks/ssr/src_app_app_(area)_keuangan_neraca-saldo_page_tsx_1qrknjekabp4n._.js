module.exports=[87075,a=>{"use strict";var b=a.i(7997),c=a.i(33437),d=a.i(40446),e=a.i(61469),f=a.i(49529);function g(a){let b=Number(a);return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:2}).format(Number.isFinite(b)?b:0)}async function h({asOf:a}){let i=await (0,f.H)("finance:read"),j=(0,e.y)(),k=await j`
    SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date::text AS report_date
  `,l=(0,e._)(k)[0]?.report_date,m=a&&function(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}(a)?a:l??new Date().toISOString().slice(0,10),n=await j`
    WITH posted_totals AS (
      SELECT
        line.account_id,
        sum(line.debit)::numeric(18,2) AS debit_total,
        sum(line.credit)::numeric(18,2) AS credit_total
      FROM v9.finance_journal_lines AS line
      INNER JOIN v9.finance_journals AS journal
        ON journal.id = line.journal_id
        AND journal.organization_id = line.organization_id
      WHERE line.organization_id = ${i.organizationId}
        AND journal.status = 'posted'
        AND journal.journal_date <= ${m}::date
      GROUP BY line.account_id
    )
    SELECT
      account.id::text AS id,
      account.account_code,
      account.account_name,
      account.account_type,
      account.normal_balance,
      COALESCE(posted_totals.debit_total,0)::text AS debit_total,
      COALESCE(posted_totals.credit_total,0)::text AS credit_total,
      GREATEST(COALESCE(posted_totals.debit_total,0)-COALESCE(posted_totals.credit_total,0),0)::text AS debit_balance,
      GREATEST(COALESCE(posted_totals.credit_total,0)-COALESCE(posted_totals.debit_total,0),0)::text AS credit_balance
    FROM v9.finance_accounts AS account
    LEFT JOIN posted_totals ON posted_totals.account_id = account.id
    WHERE account.organization_id = ${i.organizationId}
      AND account.status = 'active'
      AND account.is_postable = true
    ORDER BY account.account_code
    LIMIT 500
  `,o=(0,e._)(n),p=o.reduce((a,b)=>a+Number(b.debit_total),0),q=o.reduce((a,b)=>a+Number(b.credit_total),0),r=o.reduce((a,b)=>a+Number(b.debit_balance),0),s=o.reduce((a,b)=>a+Number(b.credit_balance),0),t=Math.round(100*r)===Math.round(100*s);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(d.K,{eyebrow:"Keuangan",title:"Neraca saldo",description:"Saldo per akun sampai tanggal laporan, hanya dari jurnal yang telah disetujui dan diposting.",actions:(0,b.jsx)(d.t,{tone:t?"success":"warning",children:t?"Seimbang":"Perlu pemeriksaan"})}),(0,b.jsxs)("form",{method:"get",className:"mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white p-4",children:[(0,b.jsxs)("div",{className:"min-w-[180px]",children:[(0,b.jsx)("label",{htmlFor:"trial-as-of",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Posisi per tanggal"}),(0,b.jsx)("input",{id:"trial-as-of",name:"as_of",type:"date",defaultValue:m,className:"sb-input"})]}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-10 text-[11px]",children:"Tampilkan laporan"}),(0,b.jsx)("span",{className:"text-[10px] text-muted2",children:"Jurnal draf/menunggu/ditolak tidak dihitung."})]}),(0,b.jsx)("div",{id:"rincian-neraca",children:(0,b.jsxs)(d.N,{className:"mt-5",children:[(0,b.jsx)(d.Y,{title:"Neraca saldo per akun",subtitle:`Posisi per ${new Intl.DateTimeFormat("id-ID",{dateStyle:"long",timeZone:"UTC"}).format(new Date(`${m}T00:00:00Z`))} \xb7 ${o.length} akun aktif`,action:(0,b.jsx)(c.f,{size:16,className:"text-muted"})}),o.length?(0,b.jsx)("div",{className:"overflow-x-auto",children:(0,b.jsxs)("table",{className:"sb-table min-w-[780px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Kode"}),(0,b.jsx)("th",{children:"Nama akun"}),(0,b.jsx)("th",{children:"Tipe"}),(0,b.jsx)("th",{className:"text-right",children:"Total debit"}),(0,b.jsx)("th",{className:"text-right",children:"Total kredit"}),(0,b.jsx)("th",{className:"text-right",children:"Saldo debit"}),(0,b.jsx)("th",{className:"text-right",children:"Saldo kredit"})]})}),(0,b.jsx)("tbody",{children:o.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-mono text-[10.5px] text-muted2",children:a.account_code}),(0,b.jsx)("td",{className:"text-[11px] font-medium text-ink2",children:a.account_name}),(0,b.jsx)("td",{className:"text-[10px] text-muted",children:a.account_type}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10px]",children:Number(a.debit_total)?g(a.debit_total):"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10px]",children:Number(a.credit_total)?g(a.credit_total):"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10px]",children:Number(a.debit_balance)?g(a.debit_balance):"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10px]",children:Number(a.credit_balance)?g(a.credit_balance):"—"})]},a.id))}),(0,b.jsx)("tfoot",{children:(0,b.jsxs)("tr",{className:"border-t-2 border-line bg-paper font-semibold",children:[(0,b.jsx)("td",{colSpan:3,children:"Total"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:g(p)}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:g(q)}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:g(r)}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:g(s)})]})})]})}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(d.k,{title:"Belum ada akun aktif",body:"Aktifkan akun COA terlebih dahulu sebelum menyusun neraca saldo."})})]})}),(0,b.jsx)("div",{className:"mt-4 rounded-lg border border-line bg-paper p-3 text-[10.5px] leading-relaxed text-muted",children:"Neraca saldo hanya menunjukkan saldo akun berdasarkan jurnal yang terposting. Laporan ini belum mencakup penyesuaian akhir periode, penyusutan otomatis, pajak, atau rekonsiliasi bank."}),(0,b.jsx)(d.I,{title:"Ringkasan neraca saldo",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian per akun ada pada daftar di atas.",items:[{label:"Total pergerakan debit",value:g(p),note:"Akumulasi jurnal terposting",href:"#rincian-neraca",action:"Lihat per akun"},{label:"Total pergerakan kredit",value:g(q),note:"Akumulasi jurnal terposting",href:"#rincian-neraca",action:"Lihat per akun"},{label:"Saldo debit",value:g(r),note:"Posisi saldo per akun",href:"#rincian-neraca",action:"Periksa saldo debit"},{label:"Saldo kredit",value:g(s),note:"Posisi saldo per akun",href:"#rincian-neraca",action:"Periksa saldo kredit"}]})]})}async function i({searchParams:a}){let{as_of:c}=await a;return(0,b.jsx)(h,{asOf:c})}a.s(["default",0,i,"metadata",0,{title:"Neraca Saldo"}],87075)},37181,function(a){a.n(a.i(87075))}];

//# sourceMappingURL=src_app_app_%28area%29_keuangan_neraca-saldo_page_tsx_1qrknjekabp4n._.js.map