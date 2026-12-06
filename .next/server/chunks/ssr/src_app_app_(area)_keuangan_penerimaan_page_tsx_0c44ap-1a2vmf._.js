module.exports=[85164,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(40446),e=a.i(61469),f=a.i(49529),g=a.i(72288),h=a.i(19447);let i={draft:"Draf",submitted:"Menunggu pemeriksaan",approved:"Siap posting",posted:"Terposting",rejected:"Perlu perbaikan"},j={"payment-linked":{tone:"success",text:"Kuitansi berhasil ditautkan ke jurnal penjualan yang sudah terposting dan cocok."},"payment-link-invalid":{tone:"warning",text:"Pilih kuitansi dan jurnal yang valid."},"payment-link-mismatch":{tone:"warning",text:"Jurnal tidak cocok. Pastikan sumber Penjualan, referensi kuitansi, jumlah debit kas/bank, dan nilai kredit sama."},"payment-link-stale":{tone:"warning",text:"Kuitansi sudah ditautkan atau jurnal tidak lagi memenuhi syarat. Muat ulang halaman."}},k={manual:"Jurnal umum",cash:"Kas",bank:"Bank",contribution:"Kontribusi",grant:"Hibah / program",purchase:"Pengadaan",sale:"Penjualan",adjustment:"Penyesuaian",reversal:"Jurnal pembalik"};function l(a){let b=Number(a);return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:2}).format(Number.isFinite(b)?b:0)}function m(a){let b=new Date(`${a}T00:00:00Z`);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(b)}async function n({searchParams:a}){let o=await (0,f.H)("finance:read"),p=(0,g._)(o,"finance:journal:write"),q=a?await a:{},r=q.result?j[q.result]:void 0,s=null,t=[],u=[],v=!1;try{let a=(0,e.y)(),[b,c,d]=await Promise.all([a`
        WITH cash_receipts AS (
          SELECT
            journal.id,
            journal.status,
            COALESCE(sum(line.debit), 0)::numeric(18,2) AS amount
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS line
            ON line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE journal.organization_id = ${o.organizationId}
            AND EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS cash_account
              WHERE cash_account.organization_id = account.organization_id
                AND cash_account.ledger_account_id = account.id
                AND cash_account.status IN ('active', 'inactive')
            )
            AND line.debit > 0
            AND EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS counterpart_line
              WHERE counterpart_line.organization_id = journal.organization_id
                AND counterpart_line.journal_id = journal.id
                AND counterpart_line.credit > 0
                AND NOT EXISTS (
                  SELECT 1
                  FROM v9.finance_cash_accounts AS counterpart_register
                  WHERE counterpart_register.organization_id = counterpart_line.organization_id
                    AND counterpart_register.ledger_account_id = counterpart_line.account_id
                )
            )
          GROUP BY journal.id, journal.status
        )
        SELECT
          count(*)::int AS transaction_count,
          count(*) FILTER (WHERE status = 'posted')::int AS posted_count,
          count(*) FILTER (WHERE status = 'submitted')::int AS submitted_count,
          count(*) FILTER (WHERE status = 'approved')::int AS approved_count,
          COALESCE(sum(amount) FILTER (WHERE status = 'posted'), 0)::text AS posted_total
        FROM cash_receipts
      `,a`
        SELECT
          journal.id::text AS id,
          journal.reference_no,
          journal.journal_date::text AS journal_date,
          journal.description,
          journal.source_type,
          journal.source_reference,
          journal.status,
          receipt.amount::text AS amount,
          counterpart.accounts AS counterpart_accounts
        FROM v9.finance_journals AS journal
        INNER JOIN LATERAL (
          SELECT COALESCE(sum(line.debit), 0)::numeric(18,2) AS amount
          FROM v9.finance_journal_lines AS line
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
            AND EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS cash_account
              WHERE cash_account.organization_id = account.organization_id
                AND cash_account.ledger_account_id = account.id
                AND cash_account.status IN ('active', 'inactive')
            )
            AND line.debit > 0
            AND EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS counterpart_line
              WHERE counterpart_line.organization_id = journal.organization_id
                AND counterpart_line.journal_id = journal.id
                AND counterpart_line.credit > 0
                AND NOT EXISTS (
                  SELECT 1
                  FROM v9.finance_cash_accounts AS counterpart_register
                  WHERE counterpart_register.organization_id = counterpart_line.organization_id
                    AND counterpart_register.ledger_account_id = counterpart_line.account_id
                )
            )
        ) AS receipt ON receipt.amount > 0
        LEFT JOIN LATERAL (
          SELECT string_agg(
            DISTINCT account.account_code || ' · ' || account.account_name,
            ', '
          ) AS accounts
          FROM v9.finance_journal_lines AS line
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
            AND line.credit > 0
            AND NOT EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS counterpart_register
              WHERE counterpart_register.organization_id = account.organization_id
                AND counterpart_register.ledger_account_id = account.id
            )
        ) AS counterpart ON true
        WHERE journal.organization_id = ${o.organizationId}
        ORDER BY journal.journal_date DESC, journal.created_at DESC
        LIMIT 100
      `,a`
        SELECT
          payment.id::text AS id,
          payment.reference_no,
          payment.payment_date::text AS payment_date,
          payment.amount::text AS amount,
          payment.payment_reference,
          payment.note,
          order_row.reference_no AS order_reference,
          order_row.customer_name_snapshot AS customer_name,
          cash_account.display_name AS register_name,
          cash_account.account_kind,
          COALESCE(person.full_name, received_account.email) AS received_by_name,
          COALESCE((
            SELECT json_agg(jsonb_build_object(
              'id', journal.id::text,
              'reference_no', journal.reference_no
            ) ORDER BY journal.created_at DESC)
            FROM v9.finance_journals AS journal
            WHERE journal.organization_id = payment.organization_id
              AND journal.source_type = 'sale'
              AND journal.source_reference = payment.reference_no
              AND journal.status = 'posted'
              AND journal.total_debit = payment.amount
              AND journal.total_credit = payment.amount
              AND (
                SELECT COALESCE(sum(line.debit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND line.account_id = cash_account.ledger_account_id
              ) = payment.amount
              AND (
                SELECT COALESCE(sum(line.debit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND EXISTS (
                    SELECT 1
                    FROM v9.finance_cash_accounts AS register
                    WHERE register.organization_id = line.organization_id
                      AND register.ledger_account_id = line.account_id
                  )
              ) = payment.amount
              AND (
                SELECT COALESCE(sum(line.credit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND EXISTS (
                    SELECT 1
                    FROM v9.finance_cash_accounts AS register
                    WHERE register.organization_id = line.organization_id
                      AND register.ledger_account_id = line.account_id
                  )
              ) = 0
              AND (
                SELECT COALESCE(sum(line.credit), 0)::numeric(18,2)
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = payment.organization_id
                  AND line.journal_id = journal.id
                  AND NOT EXISTS (
                    SELECT 1
                    FROM v9.finance_cash_accounts AS register
                    WHERE register.organization_id = line.organization_id
                      AND register.ledger_account_id = line.account_id
                  )
              ) = payment.amount
          ), '[]'::json)::text AS journal_options
        FROM v9.business_order_payments AS payment
        INNER JOIN v9.business_orders AS order_row
          ON order_row.id = payment.order_id
          AND order_row.organization_id = payment.organization_id
          AND order_row.field_key = payment.field_key
        INNER JOIN v9.finance_cash_accounts AS cash_account
          ON cash_account.id = payment.cash_account_id
          AND cash_account.organization_id = payment.organization_id
        INNER JOIN v9.user_accounts AS received_account
          ON received_account.id = payment.received_by
        LEFT JOIN v9.people AS person
          ON person.id = received_account.person_id
        WHERE payment.organization_id = ${o.organizationId}
          AND payment.finance_journal_id IS NULL
        ORDER BY payment.payment_date DESC, payment.created_at DESC
        LIMIT 100
      `]);s=(0,e._)(b)[0]??null,t=(0,e._)(c),u=(0,e._)(d)}catch(a){v=!0,console.warn("[finance-receipts] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(d.K,{eyebrow:"Keuangan",title:"Penerimaan",description:"Daftar jurnal yang mendebit akun kas atau bank organisasi. Nilai penerimaan yang diakui sebagai realisasi hanya berasal dari jurnal terposting.",actions:(0,b.jsx)(d.t,{tone:"neutral",children:"Baca dari buku jurnal"})}),r?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(d.m,{tone:r.tone,title:"Penautan kuitansi POS",children:r.text})}):null,v?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(d.m,{tone:"warning",title:"Data penerimaan belum dapat dimuat",children:"Sumber jurnal keuangan sedang tidak tersedia. Nilai transaksi disembunyikan sampai koneksi pulih agar gangguan layanan tidak dianggap sebagai saldo nol."})}):null,s?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsxs)(d.N,{className:"mt-4",children:[(0,b.jsx)(d.Y,{title:"Kuitansi POS belum dibukukan",subtitle:`${u.length} kuitansi menunggu penautan ke jurnal \xb7 belum masuk total penerimaan buku besar`,action:(0,b.jsxs)(d.t,{tone:u.length?"warning":"success",children:[u.length," belum ditautkan"]})}),u.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:u.map(a=>{let e=[];try{let b=JSON.parse(a.journal_options);Array.isArray(b)&&(e=b.filter(a=>!!a&&"object"==typeof a&&"string"==typeof a.id&&"string"==typeof a.reference_no))}catch{e=[]}return(0,b.jsxs)("article",{className:"grid gap-3 px-4 py-3 xl:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)]",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] text-muted2",children:a.reference_no}),(0,b.jsx)(d.t,{tone:"warning",children:"Belum dibukukan"})]}),(0,b.jsxs)("div",{className:"mt-1 text-[12px] font-semibold text-ink",children:[a.order_reference," · ",a.customer_name]}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted2",children:[m(a.payment_date)," · ",a.register_name," · ","cash"===a.account_kind?"Tunai":"bank"===a.account_kind?"Bank":"Dompet digital"]}),(0,b.jsxs)("div",{className:"mt-1 text-[10px] text-muted2",children:["Diterima oleh ",a.received_by_name]}),a.payment_reference?(0,b.jsxs)("div",{className:"mt-1 text-[10px] text-muted2",children:["Referensi pembayaran: ",a.payment_reference]}):null,a.note?(0,b.jsxs)("div",{className:"mt-1 text-[10.5px] text-muted",children:["Catatan: ",a.note]}):null,(0,b.jsxs)("div",{className:"mt-2 flex flex-wrap items-center justify-between gap-2",children:[(0,b.jsx)("div",{className:"text-[13px] font-semibold tabular-nums text-ink",children:l(a.amount)}),(0,b.jsx)(c.default,{href:`/app/pos/penerimaan/${a.id}`,className:"text-[10px] font-semibold text-primary-700 hover:underline",children:"Lihat kuitansi"})]})]}),(0,b.jsx)("div",{className:"rounded-lg border border-line bg-paper p-3",children:p?e.length?(0,b.jsxs)("form",{action:h.v,className:"space-y-2",children:[(0,b.jsx)("input",{type:"hidden",name:"payment_id",value:a.id}),(0,b.jsx)("label",{htmlFor:`payment-journal-${a.id}`,className:"block text-[10px] font-semibold text-muted",children:"Jurnal Penjualan terposting yang cocok"}),(0,b.jsxs)("select",{id:`payment-journal-${a.id}`,name:"journal_id",required:!0,defaultValue:"",className:"sb-input !h-9 text-[10.5px]",children:[(0,b.jsx)("option",{value:"",disabled:!0,children:"Pilih nomor jurnal"}),e.map(a=>(0,b.jsx)("option",{value:a.id,children:a.reference_no},a.id))]}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-8 w-full text-[10px]",children:"Tautkan jurnal terposting"}),(0,b.jsx)("p",{className:"text-[9.5px] leading-relaxed text-muted2",children:"Database akan memeriksa sumber Penjualan, referensi kuitansi, nilai, dan register kas/bank sebelum menautkan."})]}):(0,b.jsxs)("div",{className:"text-[10.5px] leading-relaxed text-muted",children:["Belum ditemukan jurnal Penjualan yang sudah terposting dengan referensi kuitansi ini. Buat jurnal melalui Jurnal & Posting menggunakan sumber ",(0,b.jsx)("strong",{children:"Penjualan"})," dan referensi kuitansi persis seperti nomor di atas.",(0,b.jsx)(c.default,{href:"/app/keuangan/jurnal",className:"mt-2 inline-flex font-semibold text-primary-700",children:"Buka Jurnal & Posting"})]}):(0,b.jsx)("p",{className:"text-[10.5px] leading-relaxed text-muted",children:"Akses penautan jurnal memerlukan hak tulis Jurnal & Posting pada modul Keuangan."})})]},a.id)})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(d.k,{title:"Tidak ada kuitansi POS yang belum dibukukan",body:"Kuitansi yang belum ditautkan ke jurnal akan muncul di sini. Nilainya tidak dicampur ke total penerimaan terposting."})})]}),(0,b.jsx)("div",{id:"daftar-penerimaan",children:(0,b.jsxs)(d.N,{className:"mt-4",children:[(0,b.jsx)(d.Y,{title:"Daftar penerimaan",subtitle:`${t.length} jurnal terbaru dengan mutasi debit kas/bank`}),t.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[900px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Nomor / tanggal"}),(0,b.jsx)("th",{children:"Keterangan"}),(0,b.jsx)("th",{children:"Sumber"}),(0,b.jsx)("th",{children:"Akun lawan"}),(0,b.jsx)("th",{className:"num",children:"Nilai"}),(0,b.jsx)("th",{children:"Status"})]})}),(0,b.jsx)("tbody",{children:t.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsxs)("td",{className:"whitespace-nowrap",children:[(0,b.jsx)("div",{className:"font-mono text-[10.5px] text-muted",children:a.reference_no}),(0,b.jsx)("div",{className:"mt-0.5 text-[10px] text-muted2",children:m(a.journal_date)})]}),(0,b.jsxs)("td",{className:"max-w-[260px]",children:[(0,b.jsx)("div",{className:"font-medium text-ink",children:a.description}),a.source_reference?(0,b.jsxs)("div",{className:"mt-0.5 text-[10px] text-muted2",children:["Referensi ",a.source_reference]}):null]}),(0,b.jsx)("td",{className:"text-muted",children:k[a.source_type]??a.source_type}),(0,b.jsx)("td",{className:"max-w-[220px] text-muted",children:a.counterpart_accounts??"—"}),(0,b.jsx)("td",{className:"num whitespace-nowrap font-medium",children:l(a.amount)}),(0,b.jsx)("td",{children:(0,b.jsx)(d.T,{status:i[a.status]})})]},a.id))})]})}):(0,b.jsx)("div",{className:"px-5 py-10",children:(0,b.jsx)(d.k,{title:"Belum ada penerimaan tercatat",body:"Jurnal dengan mutasi debit kas/bank akan muncul di sini setelah disimpan. Nilai penerimaan baru masuk ke total setelah jurnal diposting."})})]})}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(d.m,{tone:"info",title:"Pemisahan kuitansi dan buku besar",children:"Kuitansi POS membuktikan uang diterima dan disimpan di register penerimaan. Kuitansi belum menjadi jurnal atau saldo buku besar sampai Bendahara menautkannya ke jurnal Penjualan yang telah terposting. Nilai pada ringkasan penerimaan hanya berasal dari jurnal terposting."})}),(0,b.jsx)(d.I,{title:"Ringkasan penerimaan",subtitle:"Angka ringkas dengan arah tindak lanjut — proses dari daftar penerimaan di atas.",items:[{label:"Penerimaan terposting",value:l(s.posted_total),note:"Kas/bank dari jurnal terposting",href:"#daftar-penerimaan",action:"Buka daftar penerimaan"},{label:"Jumlah transaksi",value:s.transaction_count,note:"Semua status · maksimal 100 ditampilkan",href:"#daftar-penerimaan",action:"Telusuri transaksi"},{label:"Sudah terposting",value:s.posted_count,note:"Masuk ke buku besar",href:"#daftar-penerimaan",action:"Periksa jurnal terposting"},{label:"Menunggu proses",value:s.submitted_count+s.approved_count,note:`${s.submitted_count} diperiksa \xb7 ${s.approved_count} siap posting`,href:"#daftar-penerimaan",action:"Proses sekarang"}]})]}):null]})}a.s(["default",0,n,"metadata",0,{title:"Penerimaan"}])},35136,function(a){a.n(a.i(85164))}];

//# sourceMappingURL=src_app_app_%28area%29_keuangan_penerimaan_page_tsx_0c44ap-1a2vmf._.js.map