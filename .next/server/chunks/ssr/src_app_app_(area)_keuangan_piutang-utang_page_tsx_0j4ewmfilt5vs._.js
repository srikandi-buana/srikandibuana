module.exports=[18300,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(40446),e=a.i(61469),f=a.i(49529),g=a.i(43116);async function h(){let a=await (0,f.H)("finance:read"),h=[],i=!1;try{let b=(0,e.y)(),c=await b`
      SELECT
        account.account_code,
        account.account_name,
        account.account_type,
        account.group_label,
        account.normal_balance,
        COALESCE(ledger.debit_total, 0)::text AS debit_total,
        COALESCE(ledger.credit_total, 0)::text AS credit_total,
        CASE
          WHEN account.normal_balance = 'credit'
            THEN COALESCE(ledger.credit_total - ledger.debit_total, 0)
          ELSE COALESCE(ledger.debit_total - ledger.credit_total, 0)
        END::text AS balance,
        COALESCE(ledger.journal_count, 0)::int AS journal_count
      FROM v9.finance_accounts AS account
      LEFT JOIN (
        SELECT
          line.account_id,
          line.organization_id,
          sum(line.debit)::numeric(18,2) AS debit_total,
          sum(line.credit)::numeric(18,2) AS credit_total,
          count(DISTINCT journal.id)::int AS journal_count
        FROM v9.finance_journal_lines AS line
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
          AND journal.status = 'posted'
        WHERE line.organization_id = ${a.organizationId}
        GROUP BY line.account_id, line.organization_id
      ) AS ledger
        ON ledger.account_id = account.id
        AND ledger.organization_id = account.organization_id
      WHERE account.organization_id = ${a.organizationId}
        AND account.status = 'active'
        AND account.is_postable = true
        AND (
          account.account_type = 'kewajiban'
          OR (
            account.account_type = 'aset'
            AND (
              account.group_label ILIKE '%piutang%'
              OR account.account_name ILIKE '%piutang%'
              OR account.group_label ILIKE '%tagihan%'
              OR account.account_name ILIKE '%tagihan%'
            )
          )
        )
        AND NOT (
          account.account_type = 'kewajiban'
          AND (
            account.group_label ILIKE '%pajak%'
            OR account.account_name ILIKE '%pajak%'
          )
        )
      ORDER BY
        CASE WHEN account.account_type = 'aset' THEN 0 ELSE 1 END,
        account.group_label,
        account.account_code
    `;h=(0,e._)(c)}catch(a){i=!0,console.warn("[finance-receivables-payables] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let j=h.filter(a=>"aset"===a.account_type&&/piutang|tagihan/i.test(`${a.group_label} ${a.account_name}`)),k=h.filter(a=>"kewajiban"===a.account_type&&!/pajak/i.test(`${a.group_label} ${a.account_name}`)),l=j.reduce((a,b)=>a+Math.max(0,Number(b.balance)),0),m=k.reduce((a,b)=>a+Math.max(0,Number(b.balance)),0),n=j.reduce((a,b)=>a+b.journal_count,0),o=k.reduce((a,b)=>a+b.journal_count,0);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(d.K,{eyebrow:"Keuangan · Posisi pihak ketiga",title:"Piutang & utang",description:"Posisi akun piutang dan kewajiban berdasarkan saldo normal dari jurnal terposting. Bukan daftar invoice atau penagihan individual.",actions:(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)(d.u,{label:"Rincian Faktur"}),(0,b.jsx)(c.default,{href:"/app/keuangan/neraca-saldo",className:"sb-btn sb-btn-outline",children:"Neraca saldo"})]})}),i?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(d.m,{tone:"warning",title:"Posisi piutang & utang belum dapat dimuat",children:"Koneksi ke buku besar sedang tidak tersedia. Angka disembunyikan sampai koneksi pulih agar gangguan layanan tidak terbaca sebagai saldo nol."})}):null,i||0!==h.length?null:(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(d.m,{tone:"warning",title:"Akun piutang dan kewajiban belum tersedia",children:"Bagan akun organisasi belum memiliki akun aktif 1-1200, 2-1000, atau 2-1100. Tidak ada nilai piutang/utang yang dapat ditampilkan sampai pemetaan akun resmi tersedia."})}),(0,b.jsxs)("div",{id:"rincian-piutang",className:"mt-5 grid items-start gap-4 xl:grid-cols-2",children:[(0,b.jsxs)(d.N,{children:[(0,b.jsx)(d.Y,{title:"Akun piutang",subtitle:"Saldo normal debit · jurnal berstatus posted",action:(0,b.jsx)(d.t,{tone:"info",children:"Piutang"})}),j.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[560px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Kode akun"}),(0,b.jsx)("th",{children:"Nama akun"}),(0,b.jsx)("th",{className:"num",children:"Debit"}),(0,b.jsx)("th",{className:"num",children:"Kredit"}),(0,b.jsx)("th",{className:"num",children:"Saldo normal"})]})}),(0,b.jsx)("tbody",{children:j.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-mono text-[10.5px] text-muted",children:a.account_code}),(0,b.jsx)("td",{className:"text-ink2",children:a.account_name}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,g.p)(Number(a.debit_total))}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,g.p)(Number(a.credit_total))}),(0,b.jsx)("td",{className:"num font-semibold tabular-nums text-ink",children:(0,g.p)(Number(a.balance))})]},a.account_code))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(d.k,{title:"Akun piutang belum tersedia",body:"Aktifkan akun aset dengan kelompok atau nama bertanda Piutang/Tagihan pada Bagan Akun."})})]}),(0,b.jsxs)(d.N,{children:[(0,b.jsx)(d.Y,{title:"Akun kewajiban",subtitle:"Saldo normal kredit · jurnal berstatus posted",action:(0,b.jsx)(d.t,{tone:"warning",children:"Kewajiban"})}),k.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[560px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Kode akun"}),(0,b.jsx)("th",{children:"Nama akun"}),(0,b.jsx)("th",{className:"num",children:"Debit"}),(0,b.jsx)("th",{className:"num",children:"Kredit"}),(0,b.jsx)("th",{className:"num",children:"Saldo normal"})]})}),(0,b.jsx)("tbody",{children:k.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-mono text-[10.5px] text-muted",children:a.account_code}),(0,b.jsx)("td",{className:"text-ink2",children:a.account_name}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,g.p)(Number(a.debit_total))}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:(0,g.p)(Number(a.credit_total))}),(0,b.jsx)("td",{className:"num font-semibold tabular-nums text-ink",children:(0,g.p)(Number(a.balance))})]},a.account_code))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(d.k,{title:"Akun kewajiban belum tersedia",body:"Akun kewajiban yang disahkan dan aktif akan muncul di sini setelah tersedia pada bagan akun."})})]})]}),(0,b.jsxs)("div",{className:"mt-4 grid gap-3 md:grid-cols-2",children:[(0,b.jsx)(d.m,{tone:"info",title:"Belum ada sub-ledger pihak ketiga",children:"Skema saat ini belum mencatat faktur, identitas pemasok/pelanggan per tagihan, tanggal jatuh tempo, penerimaan cicilan, ataupun umur piutang dan utang. Karena itu halaman ini hanya menunjukkan posisi akun buku besar, bukan daftar tagihan yang dapat ditagih atau dibayar."}),(0,b.jsx)(d.m,{tone:"warning",title:"Batas akun pajak",children:"Akun pajak tidak dimasukkan ke ringkasan ini. Kewajiban pajak hanya boleh ditampilkan setelah status perpajakan dan pemetaan akun ditetapkan secara resmi oleh organisasi."})]}),(0,b.jsx)(d.I,{title:"Ringkasan piutang & kewajiban",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian akun ada pada daftar di atas.",items:[{label:"Saldo piutang",value:i||!j.length?"—":(0,g.p)(l),note:j.length?n+" jurnal terposting":"Kategori akun Piutang belum tersedia",href:"#rincian-piutang",action:"Buka rincian piutang"},{label:"Saldo kewajiban",value:i||!k.length?"—":(0,g.p)(m),note:k.length?o+" jurnal terposting":"Akun kewajiban belum tersedia",href:"#rincian-piutang",action:"Buka rincian kewajiban"},{label:"Posisi bersih akun",value:i||!h.length?"—":(0,g.p)(l-m),note:"Piutang dikurangi kewajiban",href:"#rincian-piutang",action:"Periksa posisi akun"}]})]})}a.s(["default",0,h,"metadata",0,{title:"Piutang & Utang"}])},88639,function(a){a.n(a.i(18300))}];

//# sourceMappingURL=src_app_app_%28area%29_keuangan_piutang-utang_page_tsx_0j4ewmfilt5vs._.js.map