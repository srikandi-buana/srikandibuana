module.exports=[64954,a=>{"use strict";var b=a.i(7997),c=a.i(61469),d=a.i(49529),e=a.i(72288),f=a.i(44554),g=a.i(40446),h=a.i(88705),i=a.i(70982),j=a.i(75434);function k(a,b){console.warn(`[${a}] Source unavailable`,b instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(b.name)?b.name:"UnknownError")}async function l(){let a,l=await (0,d.H)("organization:read"),m=(0,e._)(l,"approval:read")||(0,e._)(l,"finance:journal:approve"),n=(0,e._)(l,"finance:journal:approve"),o=(0,e._)(l,"field:organisasi:review"),p=(0,e._)(l,"organization:team:approve"),q=(0,e._)(l,"approval:read")||p,r={...{currentUserId:l.userId,finance:[],memberships:[],workplans:[],canReviewFinance:n,canReviewMembership:o,canApproveWorkplans:p,errors:[]},errors:[]};try{a=(0,c.y)()}catch(a){return k("approval-inbox-connection",a),(0,b.jsx)(j.PersetujuanClient,{data:{...r,errors:["finance","membership","workplan"]}})}let s=[];m&&s.push((async()=>{try{r.finance=(0,c._)(await a`
          SELECT
            journal.id::text AS id,
            journal.reference_no,
            to_char(journal.journal_date, 'YYYY-MM-DD') AS journal_date,
            journal.description,
            journal.source_type,
            journal.total_debit::text AS total_debit,
            journal.total_credit::text AS total_credit,
            COALESCE(person.preferred_name, person.full_name, account.email) AS creator_name,
            journal.created_by::text AS created_by,
            to_char(journal.submitted_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS submitted_at
          FROM v9.finance_journals AS journal
          LEFT JOIN v9.user_accounts AS account
            ON account.id = journal.created_by
          LEFT JOIN v9.people AS person
            ON person.id = account.person_id
          WHERE journal.organization_id = ${l.organizationId}
            AND journal.status = 'submitted'
          ORDER BY journal.submitted_at ASC, journal.created_at ASC
        `).map(a=>({...a,creator_name:a.creator_name??"Pengguna organisasi"}))}catch(a){k("approval-inbox-finance",a),r.errors.push("finance")}})()),o&&s.push((async()=>{try{r.memberships=(0,c._)(await a`
          SELECT
            interest.id::text AS id,
            interest.reference_no,
            interest.applicant_name,
            interest.phone,
            interest.address,
            interest.interest_area,
            interest.experience_level,
            interest.message,
            interest.status,
            interest.email,
            to_char(interest.email_verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS email_verified_at,
            to_char(interest.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS created_at
          FROM v9.membership_interests AS interest
          WHERE interest.organization_id = ${l.organizationId}
            AND interest.status IN ('submitted', 'under_review')
          ORDER BY interest.created_at ASC
        `)}catch(a){k("approval-inbox-membership",a),r.errors.push("membership")}})()),q&&s.push((async()=>{try{r.workplans=(0,c._)(await a`
          SELECT
            workplan.id::text AS id,
            workplan.reference_no,
            workplan.field_key,
            workplan.title,
            workplan.objective,
            to_char(workplan.period_start, 'YYYY-MM-DD') AS period_start,
            to_char(workplan.period_end, 'YYYY-MM-DD') AS period_end,
            COALESCE(person.preferred_name, person.full_name, account.email) AS creator_name,
            to_char(workplan.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS created_at
          FROM v9.field_workplans AS workplan
          LEFT JOIN v9.user_accounts AS account
            ON account.id = workplan.created_by
          LEFT JOIN v9.people AS person
            ON person.id = account.person_id
          WHERE workplan.organization_id = ${l.organizationId}
            AND workplan.status = 'submitted'
          ORDER BY workplan.submitted_at ASC NULLS LAST, workplan.created_at ASC
        `).map(a=>({...a,field_name:f.j[a.field_key]?.shortName??a.field_key,creator_name:a.creator_name??"Koordinator bidang"}))}catch(a){k("approval-inbox-workplan",a),r.errors.push("workplan")}})()),await Promise.all(s);let t=(0,e._)(l,"organization:tasks:write"),u=[],v=[];if(t)try{u=(0,c._)(await a`
        SELECT
          delegation.id::text AS id,
          COALESCE(p1.full_name, a1.email) AS delegator_name,
          COALESCE(p2.full_name, a2.email) AS delegate_name,
          delegation.powers,
          delegation.reason,
          to_char(delegation.valid_from, 'YYYY-MM-DD HH24:MI') AS valid_from,
          to_char(delegation.valid_until, 'YYYY-MM-DD HH24:MI') AS valid_until,
          delegation.revoked_at IS NOT NULL AS revoked
        FROM v9.approval_delegations AS delegation
        INNER JOIN v9.user_accounts AS a1 ON a1.id = delegation.delegator_user_id
        INNER JOIN v9.user_accounts AS a2 ON a2.id = delegation.delegate_user_id
        LEFT JOIN v9.people AS p1 ON p1.id = a1.person_id
        LEFT JOIN v9.people AS p2 ON p2.id = a2.person_id
        WHERE delegation.organization_id = ${l.organizationId}
        ORDER BY delegation.revoked_at IS NOT NULL, delegation.valid_until DESC
        LIMIT 50
      `),v=(0,c._)(await a`
        SELECT account.id::text AS id,
          CONCAT(COALESCE(person.full_name, account.email), ' — ', account.email) AS label
        FROM v9.user_accounts AS account
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        WHERE account.status = 'active'
        ORDER BY label
        LIMIT 200
      `)}catch(a){k("approval-delegations",a)}return(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)(j.PersetujuanClient,{data:r}),t?(0,b.jsxs)("div",{className:"mt-5 space-y-5",children:[(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:"Delegasi persetujuan",subtitle:"Tercatat, beralasan, dan dibatasi rentang waktu (Blueprint 7.4). Delegasi tidak menghapus aturan pengaju ≠ penyetuju."}),u.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[720px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Dari"}),(0,b.jsx)("th",{children:"Kepada"}),(0,b.jsx)("th",{children:"Kekuasaan"}),(0,b.jsx)("th",{children:"Alasan"}),(0,b.jsx)("th",{children:"Berlaku"}),(0,b.jsx)("th",{children:"Status"}),(0,b.jsx)("th",{children:"Aksi"})]})}),(0,b.jsx)("tbody",{children:u.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-medium text-ink",children:a.delegator_name}),(0,b.jsx)("td",{className:"text-ink2",children:a.delegate_name}),(0,b.jsx)("td",{className:"text-[10.5px] text-muted",children:a.powers.join(", ")}),(0,b.jsx)("td",{className:"text-[10.5px] text-muted",children:a.reason}),(0,b.jsxs)("td",{className:"whitespace-nowrap text-[10.5px] text-muted",children:[a.valid_from," – ",a.valid_until]}),(0,b.jsx)("td",{children:a.revoked?(0,b.jsx)("span",{className:"rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-semibold text-muted",children:"Dicabut"}):(0,b.jsx)("span",{className:"rounded-full bg-[var(--sb-success-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--sb-success)]",children:"Berlaku"})}),(0,b.jsx)("td",{children:a.revoked?null:(0,b.jsxs)("form",{action:h.B,className:"space-y-1",children:[(0,b.jsx)("input",{type:"hidden",name:"delegation_id",value:a.id}),(0,b.jsx)("input",{name:"reason",required:!0,minLength:3,maxLength:500,className:"sb-input !h-7 w-[150px] text-[10px]",placeholder:"Alasan pencabutan (wajib)"}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-7 !px-2 text-[10px]",children:"Cabut"})]})})]},a.id))})]})}):(0,b.jsx)("p",{className:"px-4 py-6 text-[11.5px] text-muted",children:"Belum ada delegasi tercatat."})]}),(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:"Catat delegasi baru",subtitle:"Semua isian wajib; kekuasaan dibatasi daftar persetujuan resmi"}),(0,b.jsxs)("form",{action:h.i,className:"grid gap-3 px-4 pb-4 sm:grid-cols-2",children:[(0,b.jsxs)("label",{className:"block text-[11px] font-semibold text-ink2",children:["Dari (pemegang kewenangan)",(0,b.jsxs)("select",{name:"delegator_user_id",required:!0,className:"sb-input mt-1 !h-9 text-[11px]",children:[(0,b.jsx)("option",{value:"",children:"— pilih —"}),v.map(a=>(0,b.jsx)("option",{value:a.id,children:a.label},a.id))]})]}),(0,b.jsxs)("label",{className:"block text-[11px] font-semibold text-ink2",children:["Kepada (penerima delegasi)",(0,b.jsxs)("select",{name:"delegate_user_id",required:!0,className:"sb-input mt-1 !h-9 text-[11px]",children:[(0,b.jsx)("option",{value:"",children:"— pilih —"}),v.map(a=>(0,b.jsx)("option",{value:a.id,children:a.label},a.id))]})]}),(0,b.jsxs)("label",{className:"block text-[11px] font-semibold text-ink2",children:["Mulai berlaku",(0,b.jsx)("input",{type:"datetime-local",name:"valid_from",required:!0,className:"sb-input mt-1 !h-9 text-[11px]"})]}),(0,b.jsxs)("label",{className:"block text-[11px] font-semibold text-ink2",children:["Berakhir",(0,b.jsx)("input",{type:"datetime-local",name:"valid_until",required:!0,className:"sb-input mt-1 !h-9 text-[11px]"})]}),(0,b.jsxs)("fieldset",{className:"sm:col-span-2",children:[(0,b.jsx)("legend",{className:"text-[11px] font-semibold text-ink2",children:"Kekuasaan yang didelegasikan"}),(0,b.jsx)("div",{className:"mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5",children:i.v.map(a=>(0,b.jsxs)("label",{className:"flex items-center gap-1.5 text-[10.5px] text-ink2",children:[(0,b.jsx)("input",{type:"checkbox",name:"powers",value:a}),a]},a))})]}),(0,b.jsxs)("label",{className:"block text-[11px] font-semibold text-ink2 sm:col-span-2",children:["Alasan delegasi (wajib)",(0,b.jsx)("input",{name:"reason",required:!0,minLength:3,maxLength:500,className:"sb-input mt-1 !h-9 text-[11px]",placeholder:"mis. Ketua dinas luar kota pada tanggal …"})]}),(0,b.jsx)("div",{className:"sm:col-span-2",children:(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-9 !px-4 text-[11px]",children:"Catat delegasi"})})]})]})]}):null]})}a.s(["default",0,l,"metadata",0,{title:"Persetujuan"}])},15822,function(a){a.n(a.i(64954))},84801,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call PersetujuanClient() from the server but PersetujuanClient is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/app/app/(area)/pengurus/persetujuan/persetujuan-client.tsx","PersetujuanClient");a.s(["PersetujuanClient",0,b])},75434,a=>{"use strict";var b=a.i(84801);a.n(b)}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_persetujuan_0m-1bocljwl0z._.js.map