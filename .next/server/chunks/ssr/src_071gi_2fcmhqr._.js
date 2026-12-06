module.exports=[70445,a=>{"use strict";var b=a.i(7997),c=a.i(66680),d=a.i(95936),e=a.i(92737),f=a.i(82211),g=a.i(29608),h=a.i(18563),i=a.i(40446),j=a.i(84913),k=a.i(31301),l=a.i(34788),m=a.i(25046),n=a.i(61469),o=a.i(49529),p=a.i(72288),q=a.i(43116);let r={draft:"Draf",confirmed:"Dikonfirmasi",processing:"Diproses",ready:"Siap diserahkan",fulfilled:"Terpenuhi",cancelled:"Dibatalkan"},s={draft:"neutral",confirmed:"info",processing:"warning",ready:"info",fulfilled:"success",cancelled:"danger"},t={"order-created":{tone:"success",title:"Draf pesanan berhasil disimpan",body:"Pesanan tersimpan di register Usaha dengan kanal POS. Ini belum merupakan pembayaran: saldo kas belum berubah, stok belum dicadangkan atau dikurangi, dan jurnal keuangan belum dibuat."},"invalid-items":{tone:"warning",title:"Rincian pesanan perlu diperiksa",body:"Pilih pelanggan, produk, dan jumlah yang valid. Setiap produk hanya boleh dicantumkan satu kali dalam satu pesanan."},"customer-product-or-warehouse-unavailable":{tone:"warning",title:"Data pesanan tidak tersedia",body:"Pelanggan, produk, gudang, atau aplikasi Usaha belum aktif. Tidak ada draf pesanan yang dibuat."},error:{tone:"danger",title:"Pesanan belum tersimpan",body:"Sistem tidak dapat menyimpan pesanan. Periksa koneksi atau hubungi administrator. Jangan mengulang transaksi sebelum memastikan apakah draf sudah tercatat."},invalid:{tone:"warning",title:"Data pesanan tidak valid",body:"Periksa kembali pilihan pelanggan, produk, dan gudang."},"payment-recorded":{tone:"success",title:"Kuitansi pembayaran berhasil dicatat",body:"Uang diterima tercatat pada register kas/bank. Saldo buku besar belum berubah sampai Bendahara menautkan jurnal penjualan yang sudah terposting."},"payment-invalid":{tone:"warning",title:"Data penerimaan tidak valid",body:"Periksa jumlah, register, dan referensi pembayaran."},"payment-duplicate":{tone:"warning",title:"Permintaan penerimaan sudah diproses",body:"Form yang sama sudah pernah dikirim. Muat ulang halaman untuk melihat kuitansi yang tercatat."},"payment-exceeds-balance":{tone:"warning",title:"Jumlah pembayaran melebihi sisa pesanan",body:"Sistem menolak kelebihan pembayaran. Periksa kembali jumlah yang diterima dan riwayat kuitansi."},"payment-register-unavailable":{tone:"warning",title:"Register penerimaan tidak tersedia",body:"Pilih register ber-IDR yang aktif pada Kas & Bank."},"payment-order-or-register-unavailable":{tone:"warning",title:"Penerimaan belum tersimpan",body:"Pastikan pesanan sudah terpenuhi, register aktif, dan jumlah belum melebihi sisa pesanan."},"payment-blocked":{tone:"danger",title:"Kuitansi belum dapat disimpan",body:"Sumber data menolak penerimaan. Muat ulang halaman dan periksa kembali pesanan."}};function u(a){let b=new Date(a);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}).format(b)}async function v({searchParams:a}){let w=await (0,o.H)("pos:sell"),x=(0,p._)(w,"field:usaha:read"),y=await a,z=[],A=[],B=[],C=[],D=[],E=[],F=!1,G=!1;try{let a=(0,n.y)(),[b,c,d,e,f,g,h]=await Promise.all([a`
        SELECT is_enabled
        FROM v9.field_applications
        WHERE organization_id = ${w.organizationId}
          AND field_key = 'usaha'
        LIMIT 1
      `,a`
        SELECT id::text AS id, reference_no, customer_name, phone
        FROM v9.business_customers
        WHERE organization_id = ${w.organizationId}
          AND field_key = 'usaha'
          AND status = 'active'
        ORDER BY customer_name
        LIMIT 300
      `,a`
        SELECT
          id::text AS id,
          sku,
          product_name,
          unit_label,
          selling_price::text AS selling_price,
          track_stock,
          product_kind,
          publication_status
        FROM v9.business_products
        WHERE organization_id = ${w.organizationId}
          AND field_key = 'usaha'
          AND status = 'active'
        ORDER BY product_name
        LIMIT 500
      `,a`
        SELECT id::text AS id, warehouse_code, warehouse_name
        FROM v9.business_warehouses
        WHERE organization_id = ${w.organizationId}
          AND field_key = 'usaha'
          AND status = 'active'
        ORDER BY warehouse_name
        LIMIT 100
      `,a`
        SELECT
          order_row.id::text AS id,
          order_row.reference_no,
          order_row.customer_name_snapshot,
          order_row.order_date::text AS order_date,
          order_row.status,
          order_row.total_amount::text AS total_amount,
          COALESCE(payment_summary.paid_total, 0)::text AS paid_total,
          order_row.created_at::text AS created_at
        FROM v9.business_orders AS order_row
        LEFT JOIN LATERAL (
          SELECT sum(payment.amount)::numeric(18,2) AS paid_total
          FROM v9.business_order_payments AS payment
          WHERE payment.organization_id = order_row.organization_id
            AND payment.order_id = order_row.id
        ) AS payment_summary ON true
        WHERE order_row.organization_id = ${w.organizationId}
          AND order_row.field_key = 'usaha'
          AND order_row.order_channel = 'pos'
          AND order_row.created_by = ${w.userId}
        ORDER BY order_row.created_at DESC
        LIMIT 12
      `,a`
        SELECT id::text AS id, account_kind, display_name, institution_name
        FROM v9.finance_cash_accounts
        WHERE organization_id = ${w.organizationId}
          AND status = 'active'
          AND currency_code = 'IDR'
        ORDER BY CASE account_kind WHEN 'cash' THEN 0 WHEN 'bank' THEN 1 ELSE 2 END, display_name
        LIMIT 100
      `,a`
        SELECT
          payment.id::text AS id,
          payment.order_id::text AS order_id,
          payment.reference_no,
          payment.payment_date::text AS payment_date,
          payment.amount::text AS amount,
          payment.payment_reference,
          payment.note,
          cash_account.account_kind,
          cash_account.display_name AS register_name,
          journal.reference_no AS linked_journal_reference,
          payment.created_at::text AS created_at
        FROM v9.business_order_payments AS payment
        INNER JOIN v9.business_orders AS order_row
          ON order_row.id = payment.order_id
          AND order_row.organization_id = payment.organization_id
          AND order_row.order_channel = 'pos'
          AND order_row.created_by = ${w.userId}
        INNER JOIN v9.finance_cash_accounts AS cash_account
          ON cash_account.id = payment.cash_account_id
          AND cash_account.organization_id = payment.organization_id
        LEFT JOIN v9.finance_journals AS journal
          ON journal.id = payment.finance_journal_id
          AND journal.organization_id = payment.organization_id
        WHERE payment.organization_id = ${w.organizationId}
          AND payment.order_id IN (
            SELECT recent.id
            FROM v9.business_orders AS recent
            WHERE recent.organization_id = ${w.organizationId}
              AND recent.field_key = 'usaha'
              AND recent.order_channel = 'pos'
              AND recent.created_by = ${w.userId}
            ORDER BY recent.created_at DESC
            LIMIT 12
          )
        ORDER BY payment.created_at DESC
        LIMIT 100
      `]);F=(0,n._)(b)[0]?.is_enabled??!1,z=(0,n._)(c),A=(0,n._)(d),B=(0,n._)(e),C=(0,n._)(f),E=(0,n._)(g),D=(0,n._)(h)}catch(a){G=!0,console.warn("[pos] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let H=y?.result?t[y.result]:void 0,I=F&&z.length>0&&A.length>0&&(A.every(a=>!a.track_stock)||B.length>0);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(j.AppBanner,{...k.F.pos,badge:(0,b.jsxs)("span",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)(i.t,{tone:"info",children:"Pesanan POS"}),(0,b.jsx)(i.u,{label:"Posting otomatis ke buku besar"})]}),facts:[z.length+" pelanggan aktif",A.length+" produk aktif",B.length+" gudang aktif",C.length+" pesanan kasir terbaru"],actions:x?[{href:"/app/bidang/usaha/data",label:"Produk Usaha"},{href:"/app/bidang/usaha/persediaan",label:"Persediaan"}]:[]}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(i.m,{tone:"info",title:(0,b.jsxs)("span",{className:"inline-flex flex-wrap items-center gap-2",children:[(0,b.jsx)(i.u,{label:"Posting otomatis"})," Kuitansi pembayaran terpisah dari jurnal penjualan"]}),children:"Setelah pesanan terpenuhi, kasir dapat mencatat penerimaan penuh atau cicilan ke register kas/bank aktif. Kuitansi tidak mengubah saldo buku besar. Bendahara tetap membuat, memeriksa, dan memposting jurnal penjualan sebelum penerimaan diakui pada laporan keuangan."})}),H?(0,b.jsx)("div",{className:"mt-3",children:(0,b.jsx)(i.m,{tone:H.tone,title:H.title,children:H.body})}):null,G?(0,b.jsx)("div",{className:"mt-3",children:(0,b.jsx)(i.m,{tone:"danger",title:"Data POS belum dapat dimuat",children:"Koneksi ke daftar produk dan register pesanan sedang tidak tersedia. Form transaksi dinonaktifkan agar gangguan sumber data tidak dianggap sebagai daftar produk yang benar-benar kosong."})}):null,(0,b.jsxs)("div",{className:"mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)]",children:[(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Buat draf pesanan",subtitle:"Pilih pelanggan, barang, jumlah, dan gudang pemenuhan bila produk mengelola stok.",action:(0,b.jsx)(h.f,{size:16,className:"text-muted2"})}),G?(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Form belum tersedia",body:"Muat ulang setelah sumber data POS pulih."})}):F?z.length&&A.length?I?(0,b.jsx)(l.BusinessOrderComposer,{customers:z,products:A,warehouses:B,defaultChannel:"pos"}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Gudang aktif belum tersedia",body:"Pilih atau aktifkan gudang pada aplikasi Usaha sebelum membuat pesanan barang yang mengelola stok."})}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:z.length?"Belum ada produk aktif":"Belum ada pelanggan aktif",body:"Pengurus Bidang Usaha perlu menyiapkan register pelanggan dan daftar produk sebelum kasir dapat membuat pesanan."})}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Bidang Usaha belum diaktifkan",body:"Pengurus organisasi perlu mengaktifkan aplikasi Bidang Usaha sebelum POS dapat mencatat pesanan."})})]}),(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Alur setelah pesanan dibuat",action:(0,b.jsx)(g.f,{size:15,className:"text-muted2"})}),(0,b.jsxs)("ol",{className:"space-y-3 px-4 py-4 text-[11.5px]",children:[(0,b.jsxs)("li",{className:"flex gap-2.5",children:[(0,b.jsx)("span",{className:"grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper font-bold text-ink2",children:"1"}),(0,b.jsxs)("span",{children:[(0,b.jsx)("strong",{className:"text-ink",children:"Kasir mencatat draf."}),(0,b.jsx)("span",{className:"mt-0.5 block text-muted",children:"Harga dan nama produk disalin sebagai snapshot pesanan."})]})]}),(0,b.jsxs)("li",{className:"flex gap-2.5",children:[(0,b.jsx)("span",{className:"grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper font-bold text-ink2",children:"2"}),(0,b.jsxs)("span",{children:[(0,b.jsx)("strong",{className:"text-ink",children:"Bidang Usaha mengonfirmasi."}),(0,b.jsx)("span",{className:"mt-0.5 block text-muted",children:"Sistem memeriksa saldo stok dan mencadangkan barang secara transaksional."})]})]}),(0,b.jsxs)("li",{className:"flex gap-2.5",children:[(0,b.jsx)("span",{className:"grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper font-bold text-ink2",children:"3"}),(0,b.jsxs)("span",{children:[(0,b.jsx)("strong",{className:"text-ink",children:"Petugas mencatat pemenuhan."}),(0,b.jsx)("span",{className:"mt-0.5 block text-muted",children:"Mutasi persediaan penjualan dicatat tanpa pengurangan parsial."})]})]}),(0,b.jsxs)("li",{className:"flex gap-2.5",children:[(0,b.jsx)("span",{className:"grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper font-bold text-ink2",children:"4"}),(0,b.jsxs)("span",{children:[(0,b.jsx)("strong",{className:"text-ink",children:"Bendahara mencatat penerimaan."}),(0,b.jsx)("span",{className:"mt-0.5 block text-muted",children:"Penerimaan kas dan jurnal penjualan tetap menunggu alur pembayaran yang disahkan."})]})]})]}),(0,b.jsx)("div",{className:"border-t border-line px-4 py-3",children:x?(0,b.jsxs)(d.default,{href:"/app/bidang/usaha/pesanan",className:"flex items-center justify-between gap-2 text-[11px] font-semibold text-primary-700",children:["Register pesanan Bidang Usaha ",(0,b.jsx)(e.f,{size:13})]}):(0,b.jsx)("p",{className:"text-[10.5px] leading-relaxed text-muted2",children:"Akses register lengkap tersedia bagi petugas Bidang Usaha yang berwenang."})})]}),(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Batas kewenangan POS"}),(0,b.jsxs)("div",{className:"space-y-2 px-4 py-3",children:[(0,b.jsx)("p",{className:"text-[11px] leading-relaxed text-muted",children:"Akun kasir hanya dapat membuat draf kanal POS dan melihat draf yang dibuat oleh akunnya sendiri. Konfirmasi stok, pemenuhan, dan pencatatan keuangan berada pada petugas dengan kewenangan masing-masing."}),(0,b.jsx)(i.t,{tone:"success",children:"Dibatasi per akun & organisasi"})]})]})]})]}),(0,b.jsxs)(i.N,{className:"mt-5",children:[(0,b.jsx)(i.Y,{title:"Pesanan yang dibuat akun ini",subtitle:"Hanya pesanan dengan kanal POS yang dibuat oleh akun kasir yang sedang masuk",action:(0,b.jsxs)(i.t,{tone:"neutral",children:[C.length," terbaru"]})}),C.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:C.map(a=>(0,b.jsxs)("article",{className:"flex flex-wrap items-center justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] text-muted2",children:a.reference_no}),(0,b.jsx)(i.t,{tone:s[a.status],children:r[a.status]})]}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-semibold text-ink",children:a.customer_name_snapshot}),(0,b.jsx)("div",{className:"mt-0.5 text-[10px] text-muted2",children:u(a.created_at)})]}),(0,b.jsxs)("div",{className:"text-right",children:[(0,b.jsx)("div",{className:"text-[12px] font-semibold tabular-nums text-ink",children:(0,q.p)(Number(a.total_amount))}),(0,b.jsxs)("div",{className:"mt-0.5 text-[9.5px] text-muted2",children:["Sudah diterima ",(0,q.p)(Number(a.paid_total))]}),(0,b.jsxs)("div",{className:"text-[9.5px] text-muted2",children:["Sisa ",(0,q.p)(Math.max(0,Number(a.total_amount)-Number(a.paid_total)))]})]}),"fulfilled"===a.status?(0,b.jsxs)("div",{className:"mt-3 w-full basis-full",children:[D.filter(b=>b.order_id===a.id).length?(0,b.jsxs)("div",{className:"mb-2 rounded-lg border border-line",children:[(0,b.jsx)("div",{className:"border-b border-line px-3 py-2 text-[10px] font-semibold text-ink2",children:"Riwayat kuitansi"}),(0,b.jsx)("div",{className:"divide-y divide-line",children:D.filter(b=>b.order_id===a.id).map(a=>(0,b.jsxs)("div",{className:"flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[10px]",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)(d.default,{href:`/app/pos/penerimaan/${a.id}`,className:"font-mono font-semibold text-primary-700 hover:underline",children:a.reference_no}),(0,b.jsx)("div",{className:"text-[9px] text-muted2",children:u(a.created_at)}),(0,b.jsxs)("div",{className:"text-ink2",children:[a.register_name," · ","cash"===a.account_kind?"Tunai":"bank"===a.account_kind?"Bank":"Dompet digital"]}),a.payment_reference?(0,b.jsxs)("div",{className:"text-muted2",children:["Ref. ",a.payment_reference]}):null]}),(0,b.jsxs)("div",{className:"text-right",children:[(0,b.jsx)("div",{className:"font-semibold tabular-nums text-ink",children:(0,q.p)(Number(a.amount))}),(0,b.jsx)(i.t,{tone:a.linked_journal_reference?"success":"warning",children:a.linked_journal_reference?`Jurnal ${a.linked_journal_reference}`:"Belum dibukukan"})]})]},a.id))})]}):null,(0,b.jsx)(m.BusinessOrderPaymentForm,{orderId:a.id,remaining:Math.max(0,Number(a.total_amount)-Number(a.paid_total)),cashAccounts:E,idempotencyKey:(0,c.randomUUID)()})]}):null]},a.id))}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Belum ada pesanan POS",body:"Draf yang dibuat melalui halaman ini akan muncul di sini setelah berhasil disimpan.",icon:(0,b.jsx)(f.f,{size:23})})})]})]})}a.s(["default",0,v,"metadata",0,{title:"POS · Pesanan Kasir"}])},88031,function(a){a.n(a.i(70445))},66573,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call BusinessOrderPaymentForm() from the server but BusinessOrderPaymentForm is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/components/business-order-payment-form.tsx","BusinessOrderPaymentForm");a.s(["BusinessOrderPaymentForm",0,b])},25046,a=>{"use strict";var b=a.i(66573);a.n(b)}];

//# sourceMappingURL=src_071gi_2fcmhqr._.js.map