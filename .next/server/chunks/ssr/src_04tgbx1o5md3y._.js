module.exports=[2078,a=>{"use strict";var b=a.i(7997),c=a.i(37863),d=a.i(8756),e=a.i(49264),f=a.i(33437),g=a.i(40446),h=a.i(61469),i=a.i(49529),j=a.i(72288),k=a.i(19447),l=a.i(28920);let m={draft:"Draf",submitted:"Menunggu pemeriksaan",approved:"Disetujui · siap posting",posted:"Terposting",rejected:"Perlu perbaikan"},n={draft:"neutral",submitted:"warning",approved:"info",posted:"success",rejected:"danger"},o={manual:"Jurnal umum",cash:"Kas",bank:"Bank",contribution:"Kontribusi",grant:"Hibah / dana program",purchase:"Pengadaan",sale:"Penjualan",adjustment:"Penyesuaian",reversal:"Pembalik"},p={"journal-created":{tone:"success",text:"Jurnal draf berhasil disimpan."},"journal-updated":{tone:"success",text:"Perubahan jurnal draf berhasil disimpan."},"reversal-draft-created":{tone:"success",text:"Jurnal pembalik dibuat sebagai draf. Ajukan, periksa, dan posting melalui alur yang sama."},"reversal-already-exists":{tone:"warning",text:"Jurnal pembalik untuk jurnal ini sudah pernah dibuat."},"reversal-not-eligible":{tone:"warning",text:"Jurnal tidak terposting, sudah berupa pembalik, atau tidak memenuhi syarat pembalikan."},"invalid-reversal":{tone:"warning",text:"Tanggal dan alasan jurnal pembalik wajib diisi dengan benar."},"reversal-error":{tone:"danger",text:"Jurnal pembalik belum dapat dibuat. Periksa data dan log aplikasi."},"journal-submitted":{tone:"success",text:"Jurnal diajukan untuk pemeriksaan. Isi jurnal tidak dapat diedit sampai ditolak atau diposting."},"journal-approved":{tone:"success",text:"Jurnal disetujui dan siap diposting."},"journal-rejected":{tone:"warning",text:"Jurnal ditolak dengan catatan pemeriksaan. Pembuat dapat membuka kembali draf untuk perbaikan."},"journal-posted":{tone:"success",text:"Jurnal berhasil diposting dan menjadi bagian dari buku besar."},"journal-reopened":{tone:"success",text:"Jurnal yang ditolak kembali menjadi draf."},"journal-not-balanced":{tone:"warning",text:"Total debit dan kredit belum seimbang atau akun belum aktif. Periksa kembali baris jurnal."},"journal-not-draft":{tone:"warning",text:"Jurnal bukan lagi draf, atau pemetaan rekening kas/bank yang dipilih belum aktif."},"review-not-eligible":{tone:"warning",text:"Pemeriksaan tidak dapat dilakukan. Pastikan pemeriksa berbeda dari pembuat dan semua register kas/bank yang digunakan masih aktif."},"journal-not-approved":{tone:"warning",text:"Jurnal belum disetujui, atau register kas/bank terkait sudah tidak aktif sehingga jurnal tidak dapat diposting."},"invalid-lines":{tone:"warning",text:"Tanggal, akun, atau nilai pada baris jurnal tidak valid."},"account-unavailable":{tone:"warning",text:"Salah satu akun tidak aktif atau tidak tersedia untuk organisasi ini."},"posting-blocked":{tone:"danger",text:"Posting ditolak oleh kontrol jurnal. Periksa persetujuan, keseimbangan, status akun, dan aktivasi register kas/bank."},error:{tone:"danger",text:"Sistem tidak dapat menyimpan jurnal. Periksa koneksi atau log aplikasi."}};function q(a){let b=Number(a);return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:2}).format(Number.isFinite(b)?b:0)}async function r({result:a}){let s=await (0,i.H)("finance:read"),t=(0,j._)(s,"finance:journal:write"),u=(0,j._)(s,"finance:journal:approve"),v=(0,j._)(s,"finance:journal:post"),w=(0,h.y)(),[x,y,z,A]=await Promise.all([w`
      SELECT
        count(*) FILTER (WHERE status = 'draft')::int AS draft_count,
        count(*) FILTER (WHERE status = 'submitted')::int AS submitted_count,
        count(*) FILTER (WHERE status = 'approved')::int AS approved_count,
        count(*) FILTER (WHERE status = 'posted')::int AS posted_count,
        count(*) FILTER (WHERE status = 'rejected')::int AS rejected_count,
        COALESCE(sum(total_debit) FILTER (WHERE status = 'posted'),0)::text AS posted_debit,
        COALESCE(sum(total_credit) FILTER (WHERE status = 'posted'),0)::text AS posted_credit
      FROM v9.finance_journals
      WHERE organization_id = ${s.organizationId}
    `,w`
      SELECT account.id::text AS id, account.account_code, account.account_name
      FROM v9.finance_accounts AS account
      WHERE account.organization_id = ${s.organizationId}
        AND account.status = 'active'
        AND account.is_postable = true
        AND NOT EXISTS (
          SELECT 1
          FROM v9.finance_cash_accounts AS cash_account
          WHERE cash_account.organization_id = account.organization_id
            AND cash_account.ledger_account_id = account.id
            AND cash_account.status <> 'active'
        )
      ORDER BY account.account_code
      LIMIT 500
    `,w`
      SELECT budget.id::text AS id, budget.budget_code, budget.title,
        budget.period_start::text AS period_start, budget.period_end::text AS period_end,
        budget.status
      FROM v9.finance_budgets AS budget
      WHERE budget.organization_id = ${s.organizationId}
        AND (
          budget.status = 'approved'
          OR EXISTS (
            SELECT 1
            FROM v9.finance_journals AS draft
            WHERE draft.organization_id = budget.organization_id
              AND draft.budget_id = budget.id
              AND draft.status = 'draft'
              AND draft.created_by = ${s.userId}
          )
        )
      ORDER BY CASE budget.status WHEN 'approved' THEN 0 ELSE 1 END,
        budget.period_start DESC, budget.budget_code
      LIMIT 100
    `,w`
      SELECT
        journal.id::text AS id,
        journal.reference_no,
        journal.journal_date::text AS journal_date,
        journal.description,
        journal.source_type,
        journal.source_reference,
        journal.budget_id::text AS budget_id,
        budget.budget_code AS budget_code,
        budget.title AS budget_title,
        journal.status,
        journal.total_debit::text AS total_debit,
        journal.total_credit::text AS total_credit,
        journal.review_note,
        journal.created_by::text AS created_by,
        COALESCE(created_person.full_name, created_account.email) AS created_by_name,
        COALESCE(approved_person.full_name, approved_account.email) AS approved_by_name,
        COALESCE(posted_person.full_name, posted_account.email) AS posted_by_name,
        EXISTS (
          SELECT 1 FROM v9.finance_journals AS reversal
          WHERE reversal.reversal_of_id = journal.id
            AND reversal.organization_id = journal.organization_id
        ) AS is_reversed,
        (
          SELECT count(*)::int
          FROM v9.finance_journal_lines line
          WHERE line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
        ) AS line_count,
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'line_number', line.line_number,
              'account_id', line.account_id::text,
              'account_code', account.account_code,
              'account_name', account.account_name,
              'memo', line.memo,
              'debit', line.debit::text,
              'credit', line.credit::text
            ) ORDER BY line.line_number
          )
          FROM v9.finance_journal_lines line
          INNER JOIN v9.finance_accounts account
            ON account.id = line.account_id
            AND account.organization_id = line.organization_id
          WHERE line.journal_id = journal.id
            AND line.organization_id = journal.organization_id
        ), '[]'::jsonb) AS lines
      FROM v9.finance_journals AS journal
      LEFT JOIN v9.finance_budgets AS budget
        ON budget.id = journal.budget_id
        AND budget.organization_id = journal.organization_id
      LEFT JOIN v9.user_accounts created_account ON created_account.id = journal.created_by
      LEFT JOIN v9.people created_person ON created_person.id = created_account.person_id
      LEFT JOIN v9.user_accounts approved_account ON approved_account.id = journal.approved_by
      LEFT JOIN v9.people approved_person ON approved_person.id = approved_account.person_id
      LEFT JOIN v9.user_accounts posted_account ON posted_account.id = journal.posted_by
      LEFT JOIN v9.people posted_person ON posted_person.id = posted_account.person_id
      WHERE journal.organization_id = ${s.organizationId}
      ORDER BY journal.journal_date DESC, journal.created_at DESC
      LIMIT 100
    `]),B=(0,h._)(x)[0]??{draft_count:0,submitted_count:0,approved_count:0,posted_count:0,rejected_count:0,posted_debit:"0",posted_credit:"0"},C=(0,h._)(y),D=(0,h._)(z),E=(0,h._)(A),F=a?p[a]:void 0;return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(g.K,{eyebrow:"Keuangan",title:"Jurnal & posting",description:"Catat transaksi dengan prinsip debit-kredit, ajukan pemeriksaan, lalu posting setelah disetujui. Jurnal terposting tidak dapat diubah."}),F?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(g.m,{tone:F.tone,title:"Pembaruan jurnal",children:F.text})}):null,t?(0,b.jsxs)(g.N,{className:"mt-5",children:[(0,b.jsx)(g.Y,{title:"Buat jurnal umum",subtitle:"Draf baru tidak mengubah saldo buku besar sampai jurnal disetujui dan diposting.",action:(0,b.jsx)(c.f,{size:16,className:"text-muted"})}),(0,b.jsx)(l.FinanceJournalComposer,{accounts:C,budgets:D})]}):null,(0,b.jsx)("div",{id:"daftar-jurnal",className:"mt-5",children:(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:"Register jurnal",subtitle:`${E.length} jurnal terbaru \xb7 maksimal 100`,action:(0,b.jsx)(g.t,{tone:"neutral",children:"Buku jurnal"})}),E.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:E.map(a=>{var c;let h,i=Number(a.total_debit)>0&&Math.round(100*Number(a.total_debit))===Math.round(100*Number(a.total_credit)),j=a.lines??[];return(0,b.jsxs)("article",{className:"px-4 py-4",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] font-semibold text-muted2",children:a.reference_no}),(0,b.jsx)(g.t,{tone:n[a.status],children:m[a.status]}),(0,b.jsx)(g.t,{tone:"neutral",children:o[a.source_type]??a.source_type}),a.budget_code?(0,b.jsxs)(g.t,{tone:"info",children:["Anggaran ",a.budget_code]}):null]}),(0,b.jsx)("h3",{className:"mt-1 text-[13px] font-semibold text-ink",children:a.description}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted",children:[(0,b.jsx)("span",{children:(c=a.journal_date,Number.isNaN((h=new Date(`${c}T00:00:00Z`)).getTime())?c:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(h))}),(0,b.jsxs)("span",{children:["Dibuat oleh ",a.created_by_name]}),a.approved_by_name?(0,b.jsxs)("span",{children:["Disetujui ",a.approved_by_name]}):null,a.posted_by_name?(0,b.jsxs)("span",{children:["Diposting ",a.posted_by_name]}):null,a.source_reference?(0,b.jsxs)("span",{children:["Bukti ",a.source_reference]}):null]})]}),(0,b.jsxs)("div",{className:"grid grid-cols-2 gap-3 text-right",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9.5px] text-muted",children:"Debit"}),(0,b.jsx)("div",{className:"text-[11.5px] font-semibold tabular-nums text-ink",children:q(a.total_debit)})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[9.5px] text-muted",children:"Kredit"}),(0,b.jsx)("div",{className:"text-[11.5px] font-semibold tabular-nums text-ink",children:q(a.total_credit)})]})]})]}),(0,b.jsx)("div",{className:"mt-3 overflow-x-auto rounded-lg border border-line",children:(0,b.jsxs)("table",{className:"sb-table min-w-[600px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Akun"}),(0,b.jsx)("th",{children:"Keterangan"}),(0,b.jsx)("th",{className:"text-right",children:"Debit"}),(0,b.jsx)("th",{className:"text-right",children:"Kredit"})]})}),(0,b.jsx)("tbody",{children:j.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsxs)("td",{children:[(0,b.jsx)("span",{className:"font-mono text-[10px] text-muted2",children:a.account_code}),(0,b.jsx)("span",{className:"ml-2 text-[10.5px] font-medium text-ink2",children:a.account_name})]}),(0,b.jsx)("td",{className:"text-[10.5px] text-muted",children:a.memo??"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:Number(a.debit)?q(a.debit):"—"}),(0,b.jsx)("td",{className:"text-right tabular-nums text-[10.5px]",children:Number(a.credit)?q(a.credit):"—"})]},a.line_number))})]})}),a.review_note?(0,b.jsxs)("p",{className:"mt-2 border-l-2 border-line pl-2 text-[10.5px] text-muted",children:["Catatan pemeriksaan: ",a.review_note]}):null,"draft"===a.status&&t&&a.created_by===s.userId?(0,b.jsxs)("details",{className:"mt-3 rounded-lg border border-line bg-paper",children:[(0,b.jsx)("summary",{className:"cursor-pointer px-3 py-2.5 text-[10.5px] font-semibold text-primary-800",children:"Ubah draf jurnal"}),(0,b.jsx)("div",{className:"border-t border-line bg-white",children:(0,b.jsx)(l.FinanceJournalComposer,{accounts:C,budgets:D,initialJournal:{id:a.id,budget_id:a.budget_id,journal_date:a.journal_date,description:a.description,source_type:a.source_type,source_reference:a.source_reference,lines:j.map(a=>({account_id:a.account_id,debit:a.debit,credit:a.credit,memo:a.memo}))}})})]}):null,(0,b.jsxs)("div",{className:"mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3",children:["draft"===a.status&&t?i?(0,b.jsxs)("form",{action:k.X,children:[(0,b.jsx)("input",{type:"hidden",name:"journal_id",value:a.id}),(0,b.jsxs)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-8 !px-3 text-[10px]",children:[(0,b.jsx)(e.f,{size:13})," Ajukan pemeriksaan"]})]}):(0,b.jsx)("span",{className:"text-[10px] font-medium text-amber-700",children:"Belum seimbang · koreksi draf sebelum diajukan"}):null,"submitted"===a.status&&u&&a.created_by!==s.userId?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsxs)("form",{action:k.a,children:[(0,b.jsx)("input",{type:"hidden",name:"journal_id",value:a.id}),(0,b.jsx)("input",{type:"hidden",name:"decision",value:"approved"}),(0,b.jsxs)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-8 !px-3 text-[10px]",children:[(0,b.jsx)(d.f,{size:13})," Setujui"]})]}),(0,b.jsxs)("form",{action:k.a,className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("input",{type:"hidden",name:"journal_id",value:a.id}),(0,b.jsx)("input",{type:"hidden",name:"decision",value:"rejected"}),(0,b.jsx)("input",{name:"review_note",required:!0,minLength:3,maxLength:2e3,className:"sb-input !h-8 min-w-[180px] flex-1 text-[10px]",placeholder:"Alasan penolakan"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-8 !px-3 text-[10px]",children:"Tolak"})]})]}):null,"approved"===a.status&&v?(0,b.jsxs)("form",{action:k.x,children:[(0,b.jsx)("input",{type:"hidden",name:"journal_id",value:a.id}),(0,b.jsxs)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-8 !px-3 text-[10px]",children:[(0,b.jsx)(f.f,{size:13})," Posting ke buku besar"]})]}):null,"posted"===a.status&&"reversal"!==a.source_type&&t&&!a.is_reversed?(0,b.jsxs)("form",{action:k.V,className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("input",{type:"hidden",name:"journal_id",value:a.id}),(0,b.jsx)("input",{name:"journal_date",type:"date",required:!0,className:"sb-input !h-8 w-[145px] text-[10px]","aria-label":"Tanggal jurnal pembalik"}),(0,b.jsx)("input",{name:"reason",required:!0,minLength:3,maxLength:400,className:"sb-input !h-8 min-w-[170px] flex-1 text-[10px]",placeholder:"Alasan pembalikan"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-8 !px-3 text-[10px]",children:"Buat jurnal pembalik"})]}):null,"posted"===a.status&&a.is_reversed?(0,b.jsx)(g.t,{tone:"info",children:"Sudah memiliki jurnal pembalik"}):null,"rejected"===a.status&&t&&a.created_by===s.userId?(0,b.jsxs)("form",{action:k.C,children:[(0,b.jsx)("input",{type:"hidden",name:"journal_id",value:a.id}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-8 !px-3 text-[10px]",children:"Buka kembali draf"})]}):null,(0,b.jsxs)("span",{className:"ml-auto text-[9.5px] text-muted2",children:[a.line_count," baris · ",i?"Seimbang":"Belum seimbang"]})]})]},a.id)})}):(0,b.jsx)("div",{className:"px-5 py-10",children:(0,b.jsx)(g.k,{title:"Belum ada jurnal",body:"Belum ada transaksi keuangan yang dicatat. Tidak ada saldo atau jurnal demo yang ditampilkan."})})]})}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsx)(g.m,{tone:"info",title:"Kontrol posting",children:"Jurnal draf belum memengaruhi buku besar. Pengajuan memerlukan total debit sama dengan kredit. Persetujuan harus dilakukan oleh akun selain pembuat jurnal. Setelah diposting, jurnal dan barisnya terkunci; koreksi dilakukan melalui jurnal pembalik."})}),(0,b.jsx)(g.I,{title:"Ringkasan jurnal",subtitle:"Angka ringkas dengan arah tindak lanjut — buat, periksa, dan posting dari register di atas.",items:[{label:"Jurnal terposting",value:B.posted_count,note:"Masuk ke buku besar",href:"/app/keuangan/buku-besar",action:"Buka buku besar"},{label:"Menunggu pemeriksaan",value:B.submitted_count,note:"Perlu persetujuan berbeda dari pembuat",href:"#daftar-jurnal",action:"Tinjau jurnal"},{label:"Siap posting",value:B.approved_count,note:"Telah disetujui",href:"#daftar-jurnal",action:"Posting jurnal"},{label:"Draf",value:B.draft_count,note:"Belum masuk buku besar",href:"#daftar-jurnal",action:"Selesaikan draf"}]})]})}async function s({searchParams:a}){let{result:c}=await a;return(0,b.jsx)(r,{result:c})}a.s(["default",0,s,"metadata",0,{title:"Jurnal & Posting"}],2078)},13198,function(a){a.n(a.i(2078))},98188,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call FinanceJournalComposer() from the server but FinanceJournalComposer is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/components/finance-journal-composer.tsx","FinanceJournalComposer");a.s(["FinanceJournalComposer",0,b])},28920,a=>{"use strict";var b=a.i(98188);a.n(b)}];

//# sourceMappingURL=src_04tgbx1o5md3y._.js.map