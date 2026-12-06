module.exports=[36513,a=>{"use strict";var b=a.i(7997),c=a.i(95936);a.i(70396);var d=a.i(73727),e=a.i(13743),f=a.i(10734),g=a.i(10760);let h=(0,a.i(1269).f)("receipt-text",[["path",{d:"M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z",key:"q3az6g"}],["path",{d:"M14 8H8",key:"1l3xfs"}],["path",{d:"M16 12H8",key:"1fr5h0"}],["path",{d:"M13 16H8",key:"wsln4y"}]]);var i=a.i(40446),j=a.i(86572),k=a.i(49529),l=a.i(72288),m=a.i(61469),n=a.i(43116);function o(a){let b=new Date(`${a}T00:00:00`);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(b)}let p={cash:"Tunai",bank:"Transfer bank",e_wallet:"Dompet digital"};async function q({params:a}){var r;let s,t,u=await (0,k.H)(),v=(0,l._)(u,"finance:read")||(0,l._)(u,"field:usaha:business:write");v||(0,l._)(u,"pos:sell")||(0,d.redirect)("/app");let{paymentId:w}=await a;/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(w)||(0,d.notFound)();let x=!1;try{let a=(0,m.y)(),b=await a`
      SELECT
        organization.short_name AS organization_name,
        organization.address AS organization_address,
        payment.id::text AS receipt_id,
        payment.reference_no AS receipt_no,
        payment.payment_date::text AS payment_date,
        payment.amount::text AS amount,
        payment.payment_reference,
        payment.note,
        COALESCE(person.full_name, receiver.email) AS received_by,
        cash_account.display_name AS register_name,
        cash_account.account_kind,
        cash_account.institution_name,
        order_row.reference_no AS order_reference,
        order_row.order_date::text AS order_date,
        order_row.customer_name_snapshot AS customer_name,
        order_row.customer_contact_snapshot AS customer_contact,
        order_row.customer_phone_snapshot AS customer_phone,
        order_row.total_amount::text AS total_amount,
        journal.reference_no AS linked_journal_reference,
        payment.linked_at::text AS linked_at
      FROM v9.business_order_payments AS payment
      INNER JOIN v9.organizations AS organization
        ON organization.id = payment.organization_id
      INNER JOIN v9.business_orders AS order_row
        ON order_row.id = payment.order_id
        AND order_row.organization_id = payment.organization_id
        AND order_row.order_channel = 'pos'
      INNER JOIN v9.finance_cash_accounts AS cash_account
        ON cash_account.id = payment.cash_account_id
        AND cash_account.organization_id = payment.organization_id
      INNER JOIN v9.user_accounts AS receiver
        ON receiver.id = payment.received_by
      LEFT JOIN v9.people AS person
        ON person.id = receiver.person_id
      LEFT JOIN v9.finance_journals AS journal
        ON journal.id = payment.finance_journal_id
        AND journal.organization_id = payment.organization_id
      WHERE payment.id = ${w}::uuid
        AND payment.organization_id = ${u.organizationId}
        AND (
          ${v} = true
          OR payment.received_by = ${u.userId}
        )
      LIMIT 1
    `;s=(0,m._)(b)[0]}catch(a){x=!0,console.warn("[pos-payment-receipt] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return s||x||(0,d.notFound)(),(0,b.jsxs)("div",{className:"mx-auto max-w-3xl pb-10",children:[(0,b.jsxs)("div",{className:"no-print mb-4 flex flex-wrap items-center justify-between gap-2",children:[(0,b.jsxs)(c.default,{href:"/app/pos",className:"sb-btn sb-btn-ghost !h-9",children:[(0,b.jsx)(e.f,{size:14})," Kembali ke POS"]}),s?(0,b.jsx)(j.PrintPageButton,{}):null]}),x?(0,b.jsx)(i.m,{tone:"warning",title:"Kuitansi belum dapat dimuat",children:"Sumber penerimaan sedang tidak tersedia. Rincian kuitansi ditahan sampai koneksi pulih."}):s?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("div",{id:"sb-generated-document-print",children:(0,b.jsxs)(i.N,{className:"overflow-hidden",children:[(0,b.jsx)("div",{className:"border-b border-line px-6 py-6 sm:px-8",children:(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-4",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10px] font-semibold uppercase tracking-[0.16em] text-muted2",children:"Bukti penerimaan pembayaran"}),(0,b.jsx)("h1",{className:"mt-2 text-xl font-bold tracking-tight text-ink",children:s.organization_name}),s.organization_address?(0,b.jsx)("p",{className:"mt-1 max-w-md text-[10.5px] leading-relaxed text-muted",children:s.organization_address}):null]}),(0,b.jsxs)("div",{className:"rounded-lg border border-line bg-paper px-3 py-2 text-right",children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Nomor kuitansi"}),(0,b.jsx)("div",{className:"mt-1 font-mono text-[12px] font-semibold text-ink",children:s.receipt_no}),(0,b.jsx)("div",{className:"mt-1 text-[10px] text-muted2",children:o(s.payment_date)})]})]})}),(0,b.jsxs)("div",{className:"px-6 py-6 sm:px-8",children:[(0,b.jsxs)("div",{className:"grid gap-4 sm:grid-cols-2",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Telah diterima dari"}),(0,b.jsx)("div",{className:"mt-1 text-[14px] font-semibold text-ink",children:s.customer_name}),s.customer_contact?(0,b.jsx)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:s.customer_contact}):null,s.customer_phone?(0,b.jsx)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:s.customer_phone}):null]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Untuk pesanan"}),(0,b.jsx)("div",{className:"mt-1 font-mono text-[12px] font-semibold text-ink",children:s.order_reference}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:["Tanggal pesanan ",o(s.order_date)]}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:["Nilai pesanan ",(0,n.p)(Number(s.total_amount))]})]})]}),(0,b.jsxs)("div",{className:"mt-6 rounded-xl border border-line bg-paper p-4 sm:p-5",children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Jumlah yang diterima"}),(0,b.jsx)("div",{className:"mt-2 text-2xl font-bold tabular-nums tracking-tight text-ink",children:(0,n.p)(Number(s.amount))}),(0,b.jsxs)("div",{className:"mt-4 grid gap-3 border-t border-line pt-3 sm:grid-cols-2",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Metode penerimaan"}),(0,b.jsx)("div",{className:"mt-1 text-[11px] font-semibold text-ink2",children:p[s.account_kind]}),(0,b.jsxs)("div",{className:"text-[10px] text-muted",children:[s.register_name,s.institution_name?` \xb7 ${s.institution_name}`:""]})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Referensi pembayaran"}),(0,b.jsx)("div",{className:"mt-1 text-[11px] font-semibold text-ink2",children:s.payment_reference||"Tidak dicantumkan"})]})]}),s.note?(0,b.jsxs)("div",{className:"mt-3 border-t border-line pt-3",children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Catatan"}),(0,b.jsx)("p",{className:"mt-1 whitespace-pre-wrap text-[10.5px] text-ink2",children:s.note})]}):null]}),(0,b.jsxs)("div",{className:"mt-5 grid gap-4 sm:grid-cols-2",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Diterima oleh"}),(0,b.jsx)("div",{className:"mt-1 text-[11px] font-semibold text-ink2",children:s.received_by})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9px] font-semibold uppercase tracking-wide text-muted2",children:"Status pembukuan"}),s.linked_journal_reference?(0,b.jsxs)("div",{className:"mt-1 flex items-center gap-1.5 text-[10.5px] font-semibold text-success-700",children:[(0,b.jsx)(f.f,{size:13})," Terhubung ke jurnal ",s.linked_journal_reference]}):(0,b.jsxs)("div",{className:"mt-1 flex items-center gap-1.5 text-[10.5px] font-semibold text-warning-700",children:[(0,b.jsx)(g.f,{size:13})," Belum ditautkan ke jurnal"]}),s.linked_at?(0,b.jsxs)("div",{className:"mt-1 text-[9.5px] text-muted2",children:["Ditautkan ",Number.isNaN((t=new Date(r=s.linked_at)).getTime())?r:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}).format(t)]}):null]})]})]}),(0,b.jsx)("div",{className:"border-t border-line px-6 py-4 sm:px-8",children:(0,b.jsxs)("div",{className:"flex items-start gap-2 text-[10px] leading-relaxed text-muted",children:[(0,b.jsx)(h,{size:14,className:"mt-0.5 shrink-0"}),(0,b.jsx)("p",{children:"Kuitansi ini merupakan bukti penerimaan internal atas pesanan POS. Kuitansi bukan faktur pajak dan tidak dengan sendirinya mengubah saldo buku besar. Pengakuan pada laporan keuangan mengikuti jurnal penjualan yang telah diperiksa dan diposting oleh Bendahara."})]})})]})}),(0,b.jsx)("p",{className:"no-print mt-3 text-center text-[9.5px] text-muted2",children:"Gunakan fitur cetak browser untuk menyimpan atau mencetak bukti penerimaan ini."})]}):null]})}a.s(["default",0,q,"metadata",0,{title:"Kuitansi Pembayaran POS"}],36513)},12970,function(a){a.n(a.i(36513))}];

//# sourceMappingURL=src_app_app_%28area%29_pos_penerimaan_%5BpaymentId%5D_page_tsx_1u2iqxx_094pr._.js.map