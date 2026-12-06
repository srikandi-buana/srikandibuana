module.exports=[251,a=>{"use strict";var b=a.i(7997),c=a.i(30375);let d=(0,a.i(1269).f)("funnel",[["path",{d:"M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z",key:"sc7q7i"}]]);var e=a.i(40446),f=a.i(61469),g=a.i(49529);function h(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function i(a){let b=Number(a);return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:2}).format(Number.isFinite(b)?b:0)}function j(a){let b=new Date(`${a}T00:00:00Z`);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(b)}async function k({accountId:a,startDate:l,endDate:m}){let n=await (0,g.H)("finance:read"),o=l&&h(l)?l:"",p=m&&h(m)?m:"",q=!o||!p||o<=p,r=(0,f.y)(),s=await r`
    SELECT id::text AS id, account_code, account_name, account_type, normal_balance
    FROM v9.finance_accounts
    WHERE organization_id = ${n.organizationId}
      AND status = 'active'
      AND is_postable = true
    ORDER BY account_code
    LIMIT 500
  `,t=(0,f._)(s),u=t.find(b=>b.id===a)??t[0];if(!u)return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(e.K,{eyebrow:"Keuangan",title:"Buku Besar",description:"Mutasi dan saldo berjalan setiap akun dari jurnal terposting."}),(0,b.jsx)(e.N,{className:"px-5 py-10",children:(0,b.jsx)(e.k,{title:"Belum ada akun aktif",body:"Tinjau dan aktifkan bagan akun terlebih dahulu. Draf jurnal tidak memengaruhi buku besar."})})]});if(!q)return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(e.K,{eyebrow:"Keuangan",title:"Buku Besar",description:"Mutasi dan saldo berjalan setiap akun dari jurnal terposting."}),(0,b.jsx)(e.N,{className:"p-4 text-[12px] text-amber-700",children:"Tanggal awal tidak boleh melewati tanggal akhir."})]});let[v,w]=await Promise.all([r`
      WITH opening AS (
        SELECT COALESCE(sum(
          CASE WHEN ${u.normal_balance} = 'debit'
            THEN line.debit - line.credit
            ELSE line.credit - line.debit
          END
        ),0)::numeric(18,2) AS balance
        FROM v9.finance_journal_lines line
        INNER JOIN v9.finance_journals journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
        WHERE line.organization_id = ${n.organizationId}
          AND line.account_id = ${u.id}
          AND journal.status = 'posted'
          AND NULLIF(${o}, '') IS NOT NULL
          AND journal.journal_date < NULLIF(${o}, '')::date
      ),
      period_lines AS (
        SELECT line.debit, line.credit
        FROM v9.finance_journal_lines line
        INNER JOIN v9.finance_journals journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
        WHERE line.organization_id = ${n.organizationId}
          AND line.account_id = ${u.id}
          AND journal.status = 'posted'
          AND (NULLIF(${o}, '') IS NULL OR journal.journal_date >= NULLIF(${o}, '')::date)
          AND (NULLIF(${p}, '') IS NULL OR journal.journal_date <= NULLIF(${p}, '')::date)
      )
      SELECT
        opening.balance::text AS opening_balance,
        COALESCE(sum(period_lines.debit),0)::text AS period_debit,
        COALESCE(sum(period_lines.credit),0)::text AS period_credit,
        (
          opening.balance + COALESCE(sum(
            CASE WHEN ${u.normal_balance} = 'debit'
              THEN period_lines.debit - period_lines.credit
              ELSE period_lines.credit - period_lines.debit
            END
          ),0)
        )::text AS closing_balance
      FROM opening
      LEFT JOIN period_lines ON true
      GROUP BY opening.balance
    `,r`
      WITH opening AS (
        SELECT COALESCE(sum(
          CASE WHEN ${u.normal_balance} = 'debit'
            THEN line.debit - line.credit
            ELSE line.credit - line.debit
          END
        ),0)::numeric(18,2) AS balance
        FROM v9.finance_journal_lines line
        INNER JOIN v9.finance_journals journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
        WHERE line.organization_id = ${n.organizationId}
          AND line.account_id = ${u.id}
          AND journal.status = 'posted'
          AND NULLIF(${o}, '') IS NOT NULL
          AND journal.journal_date < NULLIF(${o}, '')::date
      ),
      period_lines AS (
        SELECT
          journal.id,
          journal.reference_no,
          journal.journal_date,
          journal.description,
          journal.source_reference,
          line.line_number,
          line.memo,
          line.debit,
          line.credit
        FROM v9.finance_journal_lines line
        INNER JOIN v9.finance_journals journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
        WHERE line.organization_id = ${n.organizationId}
          AND line.account_id = ${u.id}
          AND journal.status = 'posted'
          AND (NULLIF(${o}, '') IS NULL OR journal.journal_date >= NULLIF(${o}, '')::date)
          AND (NULLIF(${p}, '') IS NULL OR journal.journal_date <= NULLIF(${p}, '')::date)
      )
      SELECT
        period_lines.id::text AS id,
        period_lines.reference_no,
        period_lines.journal_date::text AS journal_date,
        period_lines.description,
        period_lines.source_reference,
        period_lines.line_number,
        period_lines.memo,
        period_lines.debit::text AS debit,
        period_lines.credit::text AS credit,
        (
          opening.balance +
          sum(
            CASE WHEN ${u.normal_balance} = 'debit'
              THEN period_lines.debit - period_lines.credit
              ELSE period_lines.credit - period_lines.debit
            END
          ) OVER (
            ORDER BY period_lines.journal_date, period_lines.reference_no, period_lines.line_number
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
          )
        )::text AS running_balance
      FROM period_lines
      CROSS JOIN opening
      ORDER BY period_lines.journal_date, period_lines.reference_no, period_lines.line_number
      LIMIT 1000
    `]),x=(0,f._)(v)[0]??{opening_balance:"0",period_debit:"0",period_credit:"0",closing_balance:"0"},y=(0,f._)(w);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(e.K,{eyebrow:"Keuangan",title:"Buku Besar",description:"Saldo berjalan dihitung dari jurnal berstatus terposting. Draf, jurnal menunggu, dan jurnal ditolak tidak masuk ke laporan.",actions:(0,b.jsx)(e.t,{tone:"neutral",children:"Baca dari jurnal terposting"})}),(0,b.jsxs)(e.N,{className:"mb-5",children:[(0,b.jsx)(e.Y,{title:"Pilih akun dan periode",action:(0,b.jsx)(d,{size:15,className:"text-muted"})}),(0,b.jsxs)("form",{method:"get",className:"grid gap-3 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto] sm:items-end",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"ledger-account",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Akun"}),(0,b.jsx)("select",{id:"ledger-account",name:"account_id",defaultValue:u.id,className:"sb-input",children:t.map(a=>(0,b.jsxs)("option",{value:a.id,children:[a.account_code," · ",a.account_name]},a.id))})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"ledger-start",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Dari tanggal"}),(0,b.jsx)("input",{id:"ledger-start",name:"start",type:"date",defaultValue:o,className:"sb-input"})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"ledger-end",className:"mb-1 block text-[11px] font-semibold text-ink2",children:"Sampai tanggal"}),(0,b.jsx)("input",{id:"ledger-end",name:"end",type:"date",defaultValue:p,className:"sb-input"})]}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-10 text-[11px]",children:"Terapkan"})]})]}),(0,b.jsx)("div",{id:"rincian-buku-besar",children:(0,b.jsxs)(e.N,{children:[(0,b.jsx)(e.Y,{title:`${u.account_code} \xb7 ${u.account_name}`,subtitle:`${u.account_type.toUpperCase()} \xb7 saldo normal ${"debit"===u.normal_balance?"debit":"kredit"} \xb7 ${y.length} baris terpilih`,action:(0,b.jsx)(c.f,{size:16,className:"text-muted"})}),y.length?(0,b.jsx)("div",{className:"overflow-x-auto",children:(0,b.jsxs)("table",{className:"sb-table min-w-[850px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Tanggal"}),(0,b.jsx)("th",{children:"Nomor jurnal"}),(0,b.jsx)("th",{children:"Uraian"}),(0,b.jsx)("th",{children:"Keterangan"}),(0,b.jsx)("th",{className:"text-right",children:"Debit"}),(0,b.jsx)("th",{className:"text-right",children:"Kredit"}),(0,b.jsx)("th",{className:"text-right",children:"Saldo berjalan"})]})}),(0,b.jsx)("tbody",{children:y.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"whitespace-nowrap text-[10.5px] text-muted",children:j(a.journal_date)}),(0,b.jsx)("td",{className:"font-mono text-[10px] text-muted2",children:a.reference_no}),(0,b.jsxs)("td",{children:[(0,b.jsx)("div",{className:"max-w-[280px] text-[11px] font-medium text-ink2",children:a.description}),a.source_reference?(0,b.jsxs)("div",{className:"text-[9.5px] text-muted2",children:["Bukti ",a.source_reference]}):null]}),(0,b.jsx)("td",{className:"max-w-[180px] text-[10.5px] text-muted",children:a.memo??"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:Number(a.debit)?i(a.debit):"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:Number(a.credit)?i(a.credit):"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px] font-semibold text-ink",children:i(a.running_balance)})]},`${a.id}-${a.line_number}`))})]})}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(e.k,{title:"Belum ada mutasi pada periode ini",body:"Saldo akan muncul setelah jurnal yang menggunakan akun ini disetujui dan diposting."})})]})}),(0,b.jsx)(e.I,{title:"Ringkasan periode",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian baris ada pada daftar di atas.",items:[{label:"Saldo awal",value:i(x.opening_balance),note:o?`Sebelum ${j(o)}`:"Akumulasi sebelum periode",href:"#rincian-buku-besar",action:"Lihat baris periode"},{label:"Debit periode",value:i(x.period_debit),note:"Jurnal terposting",href:"#rincian-buku-besar",action:"Lihat rincian debit"},{label:"Kredit periode",value:i(x.period_credit),note:"Jurnal terposting",href:"#rincian-buku-besar",action:"Lihat rincian kredit"},{label:"Saldo akhir",value:i(x.closing_balance),note:"debit"===u.normal_balance?"Saldo normal debit":"Saldo normal kredit",href:"#rincian-buku-besar",action:"Periksa saldo berjalan"}]})]})}async function l({searchParams:a}){let c=await a;return(0,b.jsx)(k,{accountId:c.account_id,startDate:c.start,endDate:c.end})}a.s(["default",0,l,"metadata",0,{title:"Buku Besar"}],251)},67696,function(a){a.n(a.i(251))}];

//# sourceMappingURL=src_app_app_%28area%29_keuangan_buku-besar_page_tsx_0q61g7l7r-c53._.js.map