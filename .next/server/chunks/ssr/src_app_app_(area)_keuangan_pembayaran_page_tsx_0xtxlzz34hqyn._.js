module.exports=[66240,a=>{"use strict";var b=a.i(7997),c=a.i(40446),d=a.i(61469),e=a.i(49529);let f={draft:"Draf",submitted:"Menunggu pemeriksaan",approved:"Siap posting",posted:"Terposting",rejected:"Perlu perbaikan"},g={manual:"Jurnal umum",cash:"Kas",bank:"Bank",contribution:"Kontribusi",grant:"Hibah / program",purchase:"Pengadaan",sale:"Penjualan",adjustment:"Penyesuaian",reversal:"Jurnal pembalik"};function h(a){let b=Number(a);return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:2}).format(Number.isFinite(b)?b:0)}async function i(){let a=await (0,e.H)("finance:read"),i=null,j=[],k=!1;try{let b=(0,d.y)(),[c,e]=await Promise.all([b`
        WITH cash_payments AS (
          SELECT
            journal.id,
            journal.status,
            COALESCE(sum(line.credit), 0)::numeric(18,2) AS amount
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS line
            ON line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE journal.organization_id = ${a.organizationId}
            AND EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS cash_account
              WHERE cash_account.organization_id = account.organization_id
                AND cash_account.ledger_account_id = account.id
                AND cash_account.status IN ('active', 'inactive')
            )
            AND line.credit > 0
            AND EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS counterpart_line
              WHERE counterpart_line.organization_id = journal.organization_id
                AND counterpart_line.journal_id = journal.id
                AND counterpart_line.debit > 0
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
        FROM cash_payments
      `,b`
        SELECT
          journal.id::text AS id,
          journal.reference_no,
          journal.journal_date::text AS journal_date,
          journal.description,
          journal.source_type,
          journal.source_reference,
          journal.status,
          payment.amount::text AS amount,
          counterpart.accounts AS counterpart_accounts
        FROM v9.finance_journals AS journal
        INNER JOIN LATERAL (
          SELECT COALESCE(sum(line.credit), 0)::numeric(18,2) AS amount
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
            AND line.credit > 0
            AND EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS counterpart_line
              WHERE counterpart_line.organization_id = journal.organization_id
                AND counterpart_line.journal_id = journal.id
                AND counterpart_line.debit > 0
                AND NOT EXISTS (
                  SELECT 1
                  FROM v9.finance_cash_accounts AS counterpart_register
                  WHERE counterpart_register.organization_id = counterpart_line.organization_id
                    AND counterpart_register.ledger_account_id = counterpart_line.account_id
                )
            )
        ) AS payment ON payment.amount > 0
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
            AND line.debit > 0
            AND NOT EXISTS (
              SELECT 1
              FROM v9.finance_cash_accounts AS counterpart_register
              WHERE counterpart_register.organization_id = account.organization_id
                AND counterpart_register.ledger_account_id = account.id
            )
        ) AS counterpart ON true
        WHERE journal.organization_id = ${a.organizationId}
        ORDER BY journal.journal_date DESC, journal.created_at DESC
        LIMIT 100
      `]);i=(0,d._)(c)[0]??null,j=(0,d._)(e)}catch(a){k=!0,console.warn("[finance-payments] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(c.K,{eyebrow:"Keuangan",title:"Pembayaran & pengeluaran",description:"Daftar jurnal yang mengkredit akun kas atau bank organisasi. Realisasi pengeluaran hanya dihitung dari jurnal yang telah disetujui dan diposting.",actions:(0,b.jsx)(c.t,{tone:"neutral",children:"Baca dari buku jurnal"})}),k?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(c.m,{tone:"warning",title:"Data pembayaran belum dapat dimuat",children:"Sumber jurnal keuangan sedang tidak tersedia. Nilai transaksi disembunyikan sampai koneksi pulih agar gangguan layanan tidak dianggap sebagai pengeluaran nol."})}):null,i?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("div",{id:"daftar-pembayaran",children:(0,b.jsxs)(c.N,{className:"mt-4",children:[(0,b.jsx)(c.Y,{title:"Daftar pembayaran",subtitle:`${j.length} jurnal terbaru dengan mutasi kredit kas/bank`}),j.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[900px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Nomor / tanggal"}),(0,b.jsx)("th",{children:"Keterangan"}),(0,b.jsx)("th",{children:"Sumber"}),(0,b.jsx)("th",{children:"Akun lawan"}),(0,b.jsx)("th",{className:"num",children:"Nilai"}),(0,b.jsx)("th",{children:"Status"})]})}),(0,b.jsx)("tbody",{children:j.map(a=>{var d;let e;return(0,b.jsxs)("tr",{children:[(0,b.jsxs)("td",{className:"whitespace-nowrap",children:[(0,b.jsx)("div",{className:"font-mono text-[10.5px] text-muted",children:a.reference_no}),(0,b.jsx)("div",{className:"mt-0.5 text-[10px] text-muted2",children:(d=a.journal_date,Number.isNaN((e=new Date(`${d}T00:00:00Z`)).getTime())?d:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(e))})]}),(0,b.jsxs)("td",{className:"max-w-[260px]",children:[(0,b.jsx)("div",{className:"font-medium text-ink",children:a.description}),a.source_reference?(0,b.jsxs)("div",{className:"mt-0.5 text-[10px] text-muted2",children:["Referensi ",a.source_reference]}):null]}),(0,b.jsx)("td",{className:"text-muted",children:g[a.source_type]??a.source_type}),(0,b.jsx)("td",{className:"max-w-[220px] text-muted",children:a.counterpart_accounts??"—"}),(0,b.jsx)("td",{className:"num whitespace-nowrap font-medium",children:h(a.amount)}),(0,b.jsx)("td",{children:(0,b.jsx)(c.T,{status:f[a.status]})})]},a.id)})})]})}):(0,b.jsx)("div",{className:"px-5 py-10",children:(0,b.jsx)(c.k,{title:"Belum ada pembayaran tercatat",body:"Jurnal dengan mutasi kredit kas/bank akan muncul di sini setelah disimpan. Nilai pembayaran baru mengurangi saldo setelah jurnal diposting."})})]})}),(0,b.jsxs)("div",{className:"mt-4 grid gap-3 md:grid-cols-2",children:[(0,b.jsxs)(c.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[11px] font-bold uppercase tracking-[0.12em] text-muted",children:"Pemisahan tugas"}),(0,b.jsx)("p",{className:"mt-1.5 text-[12px] leading-relaxed text-ink2",children:"Pengaju tidak boleh menjadi penyetuju jurnalnya sendiri. Ambang persetujuan tambahan berdasarkan nilai transaksi masih menunggu keputusan resmi organisasi."})]}),(0,b.jsxs)(c.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[11px] font-bold uppercase tracking-[0.12em] text-muted",children:"Bukti & lampiran"}),(0,b.jsx)("p",{className:"mt-1.5 text-[12px] leading-relaxed text-ink2",children:"Halaman ini membaca jurnal terposting. Alur pembayaran khusus dan relasi lampiran bukti belum menjadi modul transaksi tersendiri pada integrasi saat ini."})]})]}),(0,b.jsx)(c.I,{title:"Ringkasan pembayaran",subtitle:"Angka ringkas dengan arah tindak lanjut — proses dari daftar pembayaran di atas.",items:[{label:"Pembayaran terposting",value:h(i.posted_total),note:"Kas/bank dari jurnal terposting",href:"#daftar-pembayaran",action:"Buka daftar pembayaran"},{label:"Jumlah transaksi",value:i.transaction_count,note:"Semua status · maksimal 100 ditampilkan",href:"#daftar-pembayaran",action:"Telusuri transaksi"},{label:"Sudah terposting",value:i.posted_count,note:"Mengurangi saldo kas/bank",href:"#daftar-pembayaran",action:"Periksa jurnal terposting"},{label:"Menunggu proses",value:i.submitted_count+i.approved_count,note:`${i.submitted_count} diperiksa \xb7 ${i.approved_count} siap posting`,href:"#daftar-pembayaran",action:"Proses sekarang"}]})]}):null]})}a.s(["default",0,i,"metadata",0,{title:"Pembayaran"}])},77476,function(a){a.n(a.i(66240))}];

//# sourceMappingURL=src_app_app_%28area%29_keuangan_pembayaran_page_tsx_0xtxlzz34hqyn._.js.map