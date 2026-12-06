module.exports=[95481,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(82211),f=a.i(29608),g=a.i(91158),h=a.i(40446),i=a.i(19447),j=a.i(26871),k=a.i(61469),l=a.i(49529),m=a.i(72288);let n={draft:"Draf",submitted:"Menunggu persetujuan",approved:"Disetujui",rejected:"Perlu perbaikan",closed:"Ditutup"},o={draft:"neutral",submitted:"warning",approved:"success",rejected:"danger",closed:"info"},p={"budget-created":{tone:"success",text:"Draf anggaran berhasil dibuat. Periksa rincian sebelum diajukan."},"budget-updated":{tone:"success",text:"Perubahan draf anggaran berhasil disimpan."},"budget-submitted":{tone:"success",text:"Anggaran diajukan untuk persetujuan."},"budget-approved":{tone:"success",text:"Anggaran disetujui dan dapat ditautkan ke jurnal."},"budget-rejected":{tone:"warning",text:"Anggaran ditolak dengan catatan pemeriksaan."},"budget-reopened":{tone:"success",text:"Anggaran kembali menjadi draf untuk diperbaiki."},"budget-closed":{tone:"success",text:"Anggaran ditutup. Riwayat dan realisasi tetap tersimpan."},invalid:{tone:"warning",text:"Periksa kembali identitas, periode, dan seluruh rincian anggaran."},"invalid-review":{tone:"warning",text:"Keputusan pemeriksaan atau catatan penolakan tidak valid."},"duplicate-code":{tone:"warning",text:"Kode anggaran sudah digunakan dalam organisasi ini."},"lines-invalid":{tone:"warning",text:"Draf dibuat, tetapi rincian tidak dapat disimpan. Buka draf dan periksa akun beban yang dipilih."},error:{tone:"danger",text:"Anggaran belum dapat disimpan. Periksa koneksi atau log aplikasi."},"update-error":{tone:"danger",text:"Perubahan draf tidak dapat disimpan."},"not-draft-or-account-unavailable":{tone:"warning",text:"Draf bukan milik Anda, sudah berubah status, atau salah satu akun beban tidak aktif."},"submit-error":{tone:"danger",text:"Pengajuan anggaran belum dapat diproses."},"submit-blocked":{tone:"warning",text:"Anggaran tidak dapat diajukan. Pastikan draf memiliki rincian lengkap."},"review-error":{tone:"danger",text:"Pemeriksaan belum dapat diproses."},"review-not-eligible":{tone:"warning",text:"Pemeriksa harus berbeda dari pembuat dan anggaran harus berstatus menunggu persetujuan."},"reopen-error":{tone:"danger",text:"Draf tidak dapat dibuka kembali."},"reopen-not-eligible":{tone:"warning",text:"Hanya pembuat anggaran yang ditolak yang dapat membukanya kembali."},"close-error":{tone:"danger",text:"Anggaran belum dapat ditutup."},"close-blocked":{tone:"warning",text:"Anggaran belum dapat ditutup karena masih ada jurnal draf, menunggu pemeriksaan, disetujui, atau ditolak yang masih tertaut."}};function q(a){let b=Number(a);return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:2}).format(Number.isFinite(b)?b:0)}async function r({searchParams:a}){let s=await (0,l.H)("finance:read"),t=(0,m._)(s,"finance:budget:write"),u=(0,m._)(s,"finance:budget:approve"),v=a?await a:{},w=v.result?p[v.result]:void 0,x=[],y=[],z=[],A=!1;try{let a=(0,k.y)(),[b,c,d]=await Promise.all([a`
        SELECT account.id::text AS id, account.account_code, account.account_name
        FROM v9.finance_accounts AS account
        WHERE account.organization_id = ${s.organizationId}
          AND account.account_type = 'beban'
          AND account.normal_balance = 'debit'
          AND account.status = 'active'
          AND account.is_postable = true
        ORDER BY account.account_code
        LIMIT 200
      `,a`
        SELECT
          budget.id::text AS id,
          budget.budget_code,
          budget.title,
          budget.fiscal_year,
          budget.period_start::text AS period_start,
          budget.period_end::text AS period_end,
          budget.funding_source,
          budget.responsible_label,
          budget.notes,
          budget.status,
          budget.review_note,
          budget.created_by::text AS created_by,
          COALESCE(created_person.full_name, created_account.email) AS created_by_name,
          COALESCE(approved_person.full_name, approved_account.email) AS approved_by_name,
          COALESCE(planned.planned_total, 0)::text AS planned_total,
          COALESCE(actual.actual_total, 0)::text AS actual_total,
          COALESCE(planned.line_count, 0)::int AS line_count,
          COALESCE(pending.pending_journal_count, 0)::int AS pending_journal_count
        FROM v9.finance_budgets AS budget
        LEFT JOIN v9.user_accounts AS created_account ON created_account.id = budget.created_by
        LEFT JOIN v9.people AS created_person ON created_person.id = created_account.person_id
        LEFT JOIN v9.user_accounts AS approved_account ON approved_account.id = budget.approved_by
        LEFT JOIN v9.people AS approved_person ON approved_person.id = approved_account.person_id
        LEFT JOIN LATERAL (
          SELECT
            sum(line.planned_amount)::numeric(18,2) AS planned_total,
            count(*)::int AS line_count
          FROM v9.finance_budget_lines AS line
          WHERE line.organization_id = budget.organization_id
            AND line.budget_id = budget.id
        ) AS planned ON true
        LEFT JOIN LATERAL (
          SELECT sum(journal_line.debit - journal_line.credit)::numeric(18,2) AS actual_total
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS journal_line
            ON journal_line.journal_id = journal.id
            AND journal_line.organization_id = journal.organization_id
          INNER JOIN v9.finance_budget_lines AS budget_line
            ON budget_line.organization_id = journal.organization_id
            AND budget_line.budget_id = journal.budget_id
            AND budget_line.account_id = journal_line.account_id
          WHERE journal.organization_id = budget.organization_id
            AND journal.budget_id = budget.id
            AND journal.status = 'posted'
        ) AS actual ON true
        LEFT JOIN LATERAL (
          SELECT count(*)::int AS pending_journal_count
          FROM v9.finance_journals AS journal
          WHERE journal.organization_id = budget.organization_id
            AND journal.budget_id = budget.id
            AND journal.status <> 'posted'
        ) AS pending ON true
        WHERE budget.organization_id = ${s.organizationId}
        ORDER BY
          CASE budget.status
            WHEN 'submitted' THEN 0
            WHEN 'approved' THEN 1
            WHEN 'draft' THEN 2
            WHEN 'rejected' THEN 3
            ELSE 4
          END,
          budget.period_start DESC,
          budget.created_at DESC
        LIMIT 100
      `,a`
        SELECT
          line.id::text AS id,
          line.budget_id::text AS budget_id,
          line.account_id::text AS account_id,
          account.account_code,
          account.account_name,
          line.description,
          line.planned_amount::text AS planned_amount,
          line.note,
          COALESCE(actual.actual_total, 0)::text AS actual_total
        FROM v9.finance_budget_lines AS line
        INNER JOIN v9.finance_accounts AS account
          ON account.id = line.account_id
          AND account.organization_id = line.organization_id
        LEFT JOIN LATERAL (
          SELECT sum(journal_line.debit - journal_line.credit)::numeric(18,2) AS actual_total
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS journal_line
            ON journal_line.journal_id = journal.id
            AND journal_line.organization_id = journal.organization_id
          WHERE journal.organization_id = line.organization_id
            AND journal.budget_id = line.budget_id
            AND journal.status = 'posted'
            AND journal_line.account_id = line.account_id
        ) AS actual ON true
        WHERE line.organization_id = ${s.organizationId}
        ORDER BY line.budget_id, line.line_number
      `]);x=(0,k._)(b),y=(0,k._)(c),z=(0,k._)(d)}catch(a){A=!0,console.warn("[finance-budgets] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let B=new Map;for(let a of z){let b=B.get(a.budget_id)??[];b.push(a),B.set(a.budget_id,b)}let C=y.filter(a=>"approved"===a.status),D=C.reduce((a,b)=>a+Number(b.planned_total),0),E=C.reduce((a,b)=>a+Number(b.actual_total),0);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(h.K,{eyebrow:"Keuangan",title:"Anggaran, komitmen & dana",description:"Susun plafon belanja per akun biaya, ajukan persetujuan, dan pantau realisasi dari jurnal yang telah terposting.",actions:(0,b.jsx)(h.t,{tone:A?"warning":"success",children:A?"Sumber data tidak tersedia":"Terkoneksi ke jurnal"})}),w?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(h.m,{tone:w.tone,title:"Pembaruan anggaran",children:w.text})}):null,A?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(h.m,{tone:"warning",title:"Data anggaran belum dapat dimuat",children:"Sumber data anggaran atau buku besar sedang tidak tersedia. Nilai rencana dan realisasi disembunyikan sampai koneksi pulih."})}):null,(0,b.jsxs)("div",{className:"grid gap-3 sm:grid-cols-2 xl:grid-cols-4",children:[(0,b.jsxs)(h.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[10px] font-semibold uppercase tracking-wide text-muted",children:"Anggaran disetujui"}),(0,b.jsx)("div",{className:"mt-2 text-[19px] font-semibold tabular-nums text-ink",children:A?"—":C.length}),(0,b.jsx)("div",{className:"mt-1 text-[10px] text-muted",children:"Anggaran aktif untuk pencatatan"})]}),(0,b.jsxs)(h.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[10px] font-semibold uppercase tracking-wide text-muted",children:"Total plafon disetujui"}),(0,b.jsx)("div",{className:"mt-2 text-[17px] font-semibold tabular-nums text-ink",children:A?"—":q(D)}),(0,b.jsx)("div",{className:"mt-1 text-[10px] text-muted",children:"Bukan saldo kas"})]}),(0,b.jsxs)(h.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[10px] font-semibold uppercase tracking-wide text-muted",children:"Realisasi terposting"}),(0,b.jsx)("div",{className:"mt-2 text-[17px] font-semibold tabular-nums text-ink",children:A?"—":q(E)}),(0,b.jsx)("div",{className:"mt-1 text-[10px] text-muted",children:"Jurnal tertaut ke anggaran"})]}),(0,b.jsxs)(h.N,{className:"p-4",children:[(0,b.jsx)("div",{className:"text-[10px] font-semibold uppercase tracking-wide text-muted",children:"Sisa plafon"}),(0,b.jsx)("div",{className:"mt-2 text-[17px] font-semibold tabular-nums text-ink",children:A?"—":q(D-E)}),(0,b.jsx)("div",{className:"mt-1 text-[10px] text-muted",children:"Rencana dikurangi realisasi"})]})]}),t?(0,b.jsxs)(h.N,{className:"mt-5",children:[(0,b.jsx)(h.Y,{title:"Susun anggaran baru",subtitle:"Simpan sebagai draf. Rincian biaya menggunakan akun beban organisasi yang telah diaktifkan."}),(0,b.jsx)(j.FinanceBudgetComposer,{accounts:x})]}):null,(0,b.jsxs)("div",{className:"mt-5 grid gap-4",children:[y.map(a=>{var c,d;let e,f,g,k=B.get(a.id)??[],l=Number(a.planned_total),m=Number(a.actual_total),p=l>0?m/l*100:0,r=t&&"draft"===a.status&&a.created_by===s.userId,v=t&&"rejected"===a.status&&a.created_by===s.userId,w={id:a.id,budget_code:a.budget_code,title:a.title,fiscal_year:a.fiscal_year,period_start:a.period_start,period_end:a.period_end,funding_source:a.funding_source,responsible_label:a.responsible_label,notes:a.notes,lines:k.map(a=>({account_id:a.account_id,description:a.description,planned_amount:a.planned_amount,note:a.note??""}))};return(0,b.jsxs)(h.N,{children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] font-semibold text-muted2",children:a.budget_code}),(0,b.jsx)(h.t,{tone:o[a.status],children:n[a.status]}),(0,b.jsxs)(h.t,{tone:"neutral",children:["TA ",a.fiscal_year]})]}),(0,b.jsx)("h2",{className:"mt-1 text-[14px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted",children:[(0,b.jsx)("span",{children:(c=a.period_start,d=a.period_end,e=new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}),f=new Date(`${c}T00:00:00Z`),g=new Date(`${d}T00:00:00Z`),Number.isNaN(f.getTime())||Number.isNaN(g.getTime())?`${c} – ${d}`:`${e.format(f)} – ${e.format(g)}`)}),a.funding_source?(0,b.jsxs)("span",{children:["Sumber: ",a.funding_source]}):null,a.responsible_label?(0,b.jsxs)("span",{children:["Penanggung jawab: ",a.responsible_label]}):null,(0,b.jsxs)("span",{children:["Dibuat ",a.created_by_name]}),a.approved_by_name?(0,b.jsxs)("span",{children:["Disetujui ",a.approved_by_name]}):null]})]}),"approved"===a.status?(0,b.jsxs)("div",{className:"min-w-[180px] text-right",children:[(0,b.jsx)("div",{className:"text-[9.5px] text-muted",children:"Realisasi / plafon"}),(0,b.jsxs)("div",{className:"mt-1 text-[13px] font-semibold tabular-nums text-ink",children:[q(m)," / ",q(l)]}),(0,b.jsx)("div",{className:"mt-2 h-1.5 overflow-hidden rounded-full bg-line",children:(0,b.jsx)("div",{className:"h-full rounded-full bg-primary-600",style:{width:`${Math.max(0,Math.min(p,100))}%`}})}),(0,b.jsxs)("div",{className:"mt-1 text-[9.5px] text-muted",children:[p.toFixed(1),"% terpakai · sisa ",q(l-m)]})]}):null]}),a.review_note?(0,b.jsx)("div",{className:"border-b border-line px-4 py-3",children:(0,b.jsx)(h.m,{tone:"warning",title:"Catatan pemeriksaan",children:a.review_note})}):null,k.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[760px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Akun beban"}),(0,b.jsx)("th",{children:"Uraian rencana"}),(0,b.jsx)("th",{className:"num",children:"Plafon"}),(0,b.jsx)("th",{className:"num",children:"Realisasi"}),(0,b.jsx)("th",{className:"num",children:"Sisa"})]})}),(0,b.jsx)("tbody",{children:k.map(a=>{let c=Number(a.planned_amount),d=Number(a.actual_total);return(0,b.jsxs)("tr",{children:[(0,b.jsxs)("td",{children:[(0,b.jsx)("div",{className:"font-mono text-[10px] text-muted2",children:a.account_code}),(0,b.jsx)("div",{className:"text-[11px] font-medium text-ink2",children:a.account_name})]}),(0,b.jsxs)("td",{children:[(0,b.jsx)("div",{className:"text-[11px] text-ink2",children:a.description}),a.note?(0,b.jsx)("div",{className:"mt-0.5 text-[10px] text-muted2",children:a.note}):null]}),(0,b.jsx)("td",{className:"num whitespace-nowrap text-[11px] tabular-nums",children:q(c)}),(0,b.jsx)("td",{className:"num whitespace-nowrap text-[11px] tabular-nums",children:q(d)}),(0,b.jsx)("td",{className:`num whitespace-nowrap text-[11px] font-semibold tabular-nums ${c-d<0?"text-danger":"text-ink2"}`,children:q(c-d)})]},a.id)})})]})}):(0,b.jsx)("div",{className:"px-4 py-5",children:(0,b.jsx)(h.k,{title:"Belum ada rincian biaya",body:"Tambahkan akun beban dan plafon sebelum anggaran diajukan."})}),r?(0,b.jsxs)("div",{className:"border-t border-line",children:[(0,b.jsx)(h.Y,{title:"Edit draf",subtitle:"Rincian dan identitas hanya dapat diubah selama berstatus draf."}),(0,b.jsx)(j.FinanceBudgetComposer,{accounts:x,initialBudget:w}),(0,b.jsx)("div",{className:"flex flex-wrap justify-end border-t border-line px-4 py-3",children:(0,b.jsxs)("form",{action:i.F,children:[(0,b.jsx)("input",{type:"hidden",name:"budget_id",value:a.id}),(0,b.jsx)("button",{type:"submit",disabled:!k.length,className:"sb-btn sb-btn-primary !h-8 text-[10px]",children:"Ajukan persetujuan"})]})})]}):null,"submitted"===a.status&&u?(0,b.jsxs)("div",{className:"flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3",children:[(0,b.jsxs)("form",{action:i.y,children:[(0,b.jsx)("input",{type:"hidden",name:"budget_id",value:a.id}),(0,b.jsx)("input",{type:"hidden",name:"decision",value:"approved"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-8 text-[10px]",children:"Setujui anggaran"})]}),(0,b.jsxs)("form",{action:i.y,className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("input",{type:"hidden",name:"budget_id",value:a.id}),(0,b.jsx)("input",{type:"hidden",name:"decision",value:"rejected"}),(0,b.jsx)("input",{name:"review_note",required:!0,minLength:3,maxLength:2e3,className:"sb-input !h-8 min-w-[180px] text-[10px]",placeholder:"Alasan penolakan"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-8 text-[10px]",children:"Tolak"})]})]}):null,v?(0,b.jsx)("div",{className:"flex justify-end border-t border-line px-4 py-3",children:(0,b.jsxs)("form",{action:i.p,children:[(0,b.jsx)("input",{type:"hidden",name:"budget_id",value:a.id}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-8 text-[10px]",children:"Buka kembali draf"})]})}):null,"approved"===a.status&&u?(0,b.jsxs)("div",{className:"flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3",children:[(0,b.jsxs)("div",{className:"text-[10px] text-muted",children:[a.pending_journal_count," jurnal belum terposting masih tertaut"]}),(0,b.jsxs)("form",{action:i.u,children:[(0,b.jsx)("input",{type:"hidden",name:"budget_id",value:a.id}),(0,b.jsx)("button",{type:"submit",disabled:a.pending_journal_count>0,className:"sb-btn sb-btn-outline !h-8 text-[10px]",children:"Tutup anggaran"})]})]}):null]},a.id)}),y.length||A?null:(0,b.jsx)(h.N,{className:"p-5",children:(0,b.jsx)(h.k,{title:"Belum ada anggaran yang tercatat",body:t?"Susun draf anggaran di atas. Tetapkan periode, sumber dana, penanggung jawab, akun beban, dan plafon sesuai hasil musyawarah atau keputusan organisasi.":"Belum ada anggaran yang disusun atau disahkan oleh pengurus yang berwenang.",icon:(0,b.jsx)(e.f,{size:25})})})]}),(0,b.jsxs)("div",{className:"mt-5 grid gap-3 md:grid-cols-2",children:[(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Kontrol realisasi",action:(0,b.jsx)(f.f,{size:15,className:"text-muted2"})}),(0,b.jsxs)("div",{className:"space-y-2 px-4 pb-4 text-[10.5px] leading-relaxed text-muted",children:[(0,b.jsx)("p",{children:"Realisasi diambil hanya dari jurnal yang sudah berstatus terposting dan ditautkan secara eksplisit pada anggaran ini."}),(0,b.jsx)("p",{children:"Jurnal yang belum ditautkan tidak dihitung. Komitmen belanja, pesanan POS, dan permintaan pencairan belum otomatis menjadi realisasi."}),(0,b.jsx)("p",{children:"Untuk menjaga riwayat perubahan, anggaran yang sudah diajukan tidak dapat mengubah periode, sumber dana, penanggung jawab, atau rincian plafonnya."})]})]}),(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Modul keuangan terkait",action:(0,b.jsx)(g.f,{size:15,className:"text-muted2"})}),(0,b.jsxs)("div",{className:"divide-y divide-line",children:[(0,b.jsxs)(c.default,{href:"/app/keuangan/jurnal",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Jurnal & posting ",(0,b.jsx)(d.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/app/keuangan/laporan",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Laporan keuangan ",(0,b.jsx)(d.f,{size:13})]}),(0,b.jsxs)(c.default,{href:"/app/keuangan/bagan-akun",className:"flex items-center justify-between gap-3 px-4 py-3 text-[11.5px] font-semibold text-ink2 hover:bg-paper",children:["Bagan akun ",(0,b.jsx)(d.f,{size:13})]})]})]})]}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(h.m,{tone:"info",title:"Bukan pencatatan kas",children:"Anggaran menunjukkan rencana dan realisasi biaya, bukan jumlah uang di rekening. Saldo kas tetap berasal dari jurnal buku besar pada modul Kas & Bank."})})]})}a.s(["default",0,r,"metadata",0,{title:"Anggaran & Dana"}])},59414,function(a){a.n(a.i(95481))},10388,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call FinanceBudgetComposer() from the server but FinanceBudgetComposer is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/components/finance-budget-composer.tsx","FinanceBudgetComposer");a.s(["FinanceBudgetComposer",0,b])},26871,a=>{"use strict";var b=a.i(10388);a.n(b)}];

//# sourceMappingURL=src_0zebsms-v19jq._.js.map