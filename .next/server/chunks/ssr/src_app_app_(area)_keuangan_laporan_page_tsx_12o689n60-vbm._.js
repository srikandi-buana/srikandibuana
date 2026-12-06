module.exports=[16731,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(40446),f=a.i(61469),g=a.i(49529),h=a.i(43116);function i(a){if(!a||!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function j(a){let b=new Date(`${a}T00:00:00Z`);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(b)}async function k({searchParams:a}){let l,m=await (0,g.H)("finance:read"),n=await a,o=(l=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date).map(a=>[a.type,a.value]))).year+"-"+l.month+"-"+l.day,p=o.slice(0,7)+"-01",q=n?.start,r=n?.end,s=i(q)?q:p,t=i(r)?r:o,u=s<=t,v=null,w=[],x=[],y=!1;if(u)try{let a=(0,f.y)(),[b,c]=await Promise.all([a`
          WITH account_activity AS (
            SELECT
              account.id,
              account.account_type,
              account.normal_balance,
              COALESCE(sum(line.debit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${s}::date AND ${t}::date
              ), 0)::numeric(18,2) AS period_debit,
              COALESCE(sum(line.credit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${s}::date AND ${t}::date
              ), 0)::numeric(18,2) AS period_credit,
              COALESCE(sum(line.debit) FILTER (WHERE journal.id IS NOT NULL), 0)::numeric(18,2) AS closing_debit,
              COALESCE(sum(line.credit) FILTER (WHERE journal.id IS NOT NULL), 0)::numeric(18,2) AS closing_credit
            FROM v9.finance_accounts AS account
            LEFT JOIN v9.finance_journal_lines AS line
              ON line.account_id = account.id
              AND line.organization_id = account.organization_id
            LEFT JOIN v9.finance_journals AS journal
              ON journal.id = line.journal_id
              AND journal.organization_id = line.organization_id
              AND journal.status = 'posted'
              AND journal.journal_date <= ${t}::date
            WHERE account.organization_id = ${m.organizationId}
              AND account.status = 'active'
            GROUP BY account.id, account.account_type, account.normal_balance
          ),
          normalized AS (
            SELECT *,
              CASE WHEN normal_balance = 'credit'
                THEN period_credit - period_debit
                ELSE period_debit - period_credit
              END AS period_balance,
              CASE WHEN normal_balance = 'credit'
                THEN closing_credit - closing_debit
                ELSE closing_debit - closing_credit
              END AS closing_balance
            FROM account_activity
          )
          SELECT
            count(*)::int AS account_count,
            (
              SELECT count(*)::int
              FROM v9.finance_journals
              WHERE organization_id = ${m.organizationId}
                AND status = 'posted'
                AND journal_date BETWEEN ${s}::date AND ${t}::date
            ) AS posted_journal_count,
            COALESCE(sum(period_debit), 0)::text AS total_debit,
            COALESCE(sum(period_credit), 0)::text AS total_credit,
            COALESCE(sum(period_balance) FILTER (WHERE account_type = 'pendapatan'), 0)::text AS revenue_total,
            COALESCE(sum(period_balance) FILTER (WHERE account_type = 'beban'), 0)::text AS expense_total,
            (
              COALESCE(sum(period_balance) FILTER (WHERE account_type = 'pendapatan'), 0)
              - COALESCE(sum(period_balance) FILTER (WHERE account_type = 'beban'), 0)
            )::text AS surplus,
            COALESCE(sum(closing_balance) FILTER (WHERE account_type = 'aset'), 0)::text AS asset_balance,
            COALESCE(sum(closing_balance) FILTER (WHERE account_type = 'kewajiban'), 0)::text AS liability_balance,
            COALESCE(sum(closing_balance) FILTER (WHERE account_type = 'ekuitas'), 0)::text AS equity_balance
          FROM normalized
        `,a`
          SELECT
            account.account_code,
            account.account_name,
            account.normal_balance,
            COALESCE(sum(line.debit) FILTER (
              WHERE journal.id IS NOT NULL
                AND journal.journal_date BETWEEN ${s}::date AND ${t}::date
            ), 0)::text AS debit_total,
            COALESCE(sum(line.credit) FILTER (
              WHERE journal.id IS NOT NULL
                AND journal.journal_date BETWEEN ${s}::date AND ${t}::date
            ), 0)::text AS credit_total,
            CASE WHEN account.normal_balance = 'credit'
              THEN COALESCE(sum(line.credit - line.debit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${s}::date AND ${t}::date
              ), 0)
              ELSE COALESCE(sum(line.debit - line.credit) FILTER (
                WHERE journal.id IS NOT NULL
                  AND journal.journal_date BETWEEN ${s}::date AND ${t}::date
              ), 0)
            END::text AS activity_balance
          FROM v9.finance_accounts AS account
          LEFT JOIN v9.finance_journal_lines AS line
            ON line.account_id = account.id
            AND line.organization_id = account.organization_id
          LEFT JOIN v9.finance_journals AS journal
            ON journal.id = line.journal_id
            AND journal.organization_id = line.organization_id
            AND journal.status = 'posted'
            AND journal.journal_date BETWEEN ${s}::date AND ${t}::date
          WHERE account.organization_id = ${m.organizationId}
            AND account.status = 'active'
            AND account.account_type IN ('pendapatan', 'beban')
          GROUP BY account.id, account.account_code, account.account_name, account.normal_balance
          ORDER BY account.account_code
        `]);v=(0,f._)(b)[0]??null;let d=(0,f._)(c);w=d.filter(a=>a.account_code.startsWith("4-")),x=d.filter(a=>a.account_code.startsWith("5-"))}catch(a){y=!0,console.warn("[finance-reports] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let z=!!(v&&v.account_count>0),A=v?Number(v.revenue_total):0,B=v?Number(v.expense_total):0,C=A-B;return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(e.K,{eyebrow:"Keuangan",title:"Laporan keuangan",description:"Ringkasan pendapatan, beban, dan posisi saldo dari jurnal yang sudah terposting. Angka dihitung ulang berdasarkan periode yang dipilih.",actions:(0,b.jsx)(e.t,{tone:"warning",children:"Draf · perlu pengesahan"})}),(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsxs)(e.m,{tone:"info",title:"Dasar laporan",children:["Hanya jurnal dengan status ",(0,b.jsx)("strong",{children:"posted"})," yang dihitung. Draf, jurnal yang menunggu pemeriksaan, ditolak, atau dibatalkan tidak masuk ke laporan. Laporan ini adalah bahan kerja internal, bukan laporan keuangan resmi yang telah disahkan."]})}),(0,b.jsxs)(e.N,{className:"mb-4 p-4",children:[(0,b.jsxs)("form",{method:"get",className:"flex flex-wrap items-end gap-3",children:[(0,b.jsxs)("div",{className:"min-w-[160px] flex-1",children:[(0,b.jsx)("label",{htmlFor:"report-start",className:"mb-1 block text-[10.5px] font-semibold text-muted",children:"Tanggal awal"}),(0,b.jsx)("input",{id:"report-start",name:"start",type:"date",defaultValue:s,className:"sb-input"})]}),(0,b.jsxs)("div",{className:"min-w-[160px] flex-1",children:[(0,b.jsx)("label",{htmlFor:"report-end",className:"mb-1 block text-[10.5px] font-semibold text-muted",children:"Tanggal akhir"}),(0,b.jsx)("input",{id:"report-end",name:"end",type:"date",defaultValue:t,className:"sb-input"})]}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-10",children:"Terapkan periode"}),(0,b.jsx)(c.default,{href:"/app/keuangan/laporan",className:"sb-btn sb-btn-outline !h-10",children:"Periode berjalan"})]}),(0,b.jsxs)("div",{className:"mt-2 text-[10.5px] text-muted2",children:["Periode ",j(s)," sampai ",j(t)," · Waktu Asia/Jakarta"]})]}),u?null:(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(e.m,{tone:"warning",title:"Rentang tanggal tidak valid",children:"Tanggal awal tidak boleh melewati tanggal akhir. Silakan pilih ulang periode laporan."})}),y?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(e.m,{tone:"warning",title:"Sumber laporan belum dapat dimuat",children:"Database keuangan sedang tidak tersedia. Nilai laporan disembunyikan sampai koneksi pulih."})}):null,u&&!y&&v&&0===v.account_count?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(e.m,{tone:"warning",title:"Bagan akun belum tersedia",children:"Belum ada akun aktif pada bagan akun organisasi. Laporan tidak akan menampilkan nilai contoh atau membuat saldo dari transaksi yang belum mempunyai akun resmi."})}):null,u&&!y&&v&&z?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsxs)("div",{id:"rincian-periode",className:"mt-5 grid items-start gap-4 xl:grid-cols-2",children:[(0,b.jsxs)(e.N,{children:[(0,b.jsx)(e.Y,{title:"Pendapatan",subtitle:w.length+" akun aktif · mutasi dalam periode"}),w.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[520px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Kode"}),(0,b.jsx)("th",{children:"Nama akun"}),(0,b.jsx)("th",{className:"num",children:"Debit"}),(0,b.jsx)("th",{className:"num",children:"Kredit"}),(0,b.jsx)("th",{className:"num",children:"Bersih"})]})}),(0,b.jsx)("tbody",{children:w.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-mono text-[10px] text-muted",children:a.account_code}),(0,b.jsx)("td",{className:"text-ink2",children:a.account_name}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,h.p)(Number(a.debit_total))}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,h.p)(Number(a.credit_total))}),(0,b.jsx)("td",{className:"num font-semibold tabular-nums text-ink",children:(0,h.p)(Number(a.activity_balance))})]},a.account_code))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(e.k,{title:"Belum ada akun pendapatan",body:"Akun pendapatan aktif akan tampil setelah dicatat pada bagan akun organisasi."})}),(0,b.jsxs)("div",{className:"border-t border-line px-4 py-3 text-right text-[11.5px] font-semibold text-ink",children:["Total ",(0,h.p)(A)]})]}),(0,b.jsxs)(e.N,{children:[(0,b.jsx)(e.Y,{title:"Beban",subtitle:x.length+" akun aktif · mutasi dalam periode"}),x.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[520px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Kode"}),(0,b.jsx)("th",{children:"Nama akun"}),(0,b.jsx)("th",{className:"num",children:"Debit"}),(0,b.jsx)("th",{className:"num",children:"Kredit"}),(0,b.jsx)("th",{className:"num",children:"Bersih"})]})}),(0,b.jsx)("tbody",{children:x.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-mono text-[10px] text-muted",children:a.account_code}),(0,b.jsx)("td",{className:"text-ink2",children:a.account_name}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,h.p)(Number(a.debit_total))}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,h.p)(Number(a.credit_total))}),(0,b.jsx)("td",{className:"num font-semibold tabular-nums text-ink",children:(0,h.p)(Number(a.activity_balance))})]},a.account_code))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(e.k,{title:"Belum ada akun beban",body:"Akun beban aktif akan tampil setelah dicatat pada bagan akun organisasi."})}),(0,b.jsxs)("div",{className:"border-t border-line px-4 py-3 text-right text-[11.5px] font-semibold text-ink",children:["Total ",(0,h.p)(B)]})]})]}),(0,b.jsxs)("div",{className:"mt-4 grid gap-3 md:grid-cols-2",children:[(0,b.jsxs)(e.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted",children:"Saldo akun aset"}),(0,b.jsx)("div",{className:"mt-1 text-[18px] font-semibold tabular-nums text-ink",children:(0,h.p)(Number(v.asset_balance))}),(0,b.jsxs)("p",{className:"mt-1 text-[10.5px] text-muted2",children:["Saldo normal sampai ",j(t)]})]}),(0,b.jsxs)(e.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted",children:"Saldo akun kewajiban & ekuitas"}),(0,b.jsx)("div",{className:"mt-1 text-[18px] font-semibold tabular-nums text-ink",children:(0,h.p)(Number(v.liability_balance)+Number(v.equity_balance))}),(0,b.jsx)("p",{className:"mt-1 text-[10.5px] text-muted2",children:"Tidak termasuk surplus/defisit yang belum ditutup ke saldo laba"})]})]}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(e.m,{tone:"warning",title:"Batas laporan ini",children:"Saldo aset, kewajiban, dan ekuitas di atas adalah posisi akun buku besar. Kebijakan tutup buku, saldo laba, klasifikasi dana terbatas, serta lampiran laporan formal belum diaktifkan sebagai proses pelaporan yang disahkan. Gunakan Neraca Saldo sebagai kontrol debit-kredit."})}),(0,b.jsxs)("div",{className:"mt-4 flex flex-wrap gap-2",children:[(0,b.jsxs)(c.default,{href:"/app/keuangan/neraca-saldo",className:"sb-btn sb-btn-outline !h-9",children:["Neraca saldo ",(0,b.jsx)(d.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/app/keuangan/buku-besar",className:"sb-btn sb-btn-outline !h-9",children:["Buku besar ",(0,b.jsx)(d.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/app/keuangan/jurnal",className:"sb-btn sb-btn-outline !h-9",children:["Jurnal & posting ",(0,b.jsx)(d.f,{size:13})]})]}),(0,b.jsx)(e.I,{title:"Ringkasan laporan periode",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian per akun ada pada tabel di atas.",items:[{label:"Pendapatan periode",value:(0,h.p)(A),note:"Akun pendapatan · jurnal posted",href:"#rincian-periode",action:"Buka rincian pendapatan"},{label:"Beban periode",value:(0,h.p)(B),note:"Akun beban · jurnal posted",href:"#rincian-periode",action:"Buka rincian beban"},{label:"Surplus / defisit",value:(0,h.p)(C),note:"Pendapatan dikurangi beban",href:"/app/keuangan/neraca-saldo",action:"Kontrol neraca saldo"},{label:"Jurnal terposting",value:v.posted_journal_count,note:"Dalam rentang periode",href:"/app/keuangan/jurnal",action:"Buka jurnal & posting"}]})]}):null]})}a.s(["default",0,k,"metadata",0,{title:"Laporan Keuangan"}])},53527,function(a){a.n(a.i(16731))}];

//# sourceMappingURL=src_app_app_%28area%29_keuangan_laporan_page_tsx_12o689n60-vbm._.js.map