module.exports=[88128,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(1269);let e=(0,d.f)("activity",[["path",{d:"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",key:"169zse"}]]);var f=a.i(92737);let g=(0,d.f)("chart-column",[["path",{d:"M3 3v16a2 2 0 0 0 2 2h16",key:"c24i48"}],["path",{d:"M18 17V9",key:"2bz60n"}],["path",{d:"M13 17V5",key:"1frdt8"}],["path",{d:"M8 17v-3",key:"17ska0"}]]);var h=a.i(88729);let i=(0,d.f)("check",[["path",{d:"M20 6 9 17l-5-5",key:"1gmf2c"}]]);var j=a.i(84674),k=a.i(19866),l=a.i(96921),m=a.i(86126),n=a.i(23980),o=a.i(83627),p=a.i(91158),q=a.i(49264),r=a.i(1476),s=a.i(55446),t=a.i(96159),u=a.i(44554),v=a.i(31301),w=a.i(61469),x=a.i(49529),y=a.i(72288),z=a.i(43116),A=a.i(84913),B=a.i(40446);function C(a){let b=new Date(a+"T00:00:00Z");return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",timeZone:"UTC"}).format(b)}function D(a){return a.replace(/[._]/g," ").replace(/\s+/g," ").trim().replace(/\b[a-z]/g,a=>a.toUpperCase())}async function E(){let a=await (0,x.H)("organization:read"),d=(0,y._)(a,"finance:read"),E=(0,y._)(a,"approval:read")||(0,y._)(a,"finance:journal:approve"),F=(0,y._)(a,"field:organisasi:review"),G=(0,y._)(a,"approval:read")||(0,y._)(a,"organization:team:approve"),H=null,I=null,J=[],K=[],L=[],M=[],N=!1;try{let b=(0,w.y)(),[c,e,f,g,h,i]=await Promise.all([b`
          SELECT
            (SELECT count(*)::int FROM v9.memberships AS membership
              INNER JOIN v9.people AS person ON person.id = membership.person_id AND person.status = 'active'
              WHERE membership.organization_id = ${a.organizationId}
                AND membership.status = 'active'
                AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
                AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            ) AS active_members,
            (SELECT count(*)::int FROM v9.membership_interests AS interest
              WHERE interest.organization_id = ${a.organizationId}
                AND interest.status IN ('submitted', 'under_review')
            ) AS pending_membership_interests,
            (SELECT count(*)::int FROM v9.field_tasks AS task
              WHERE task.organization_id = ${a.organizationId}
                AND task.status NOT IN ('selesai', 'dibatalkan')
            ) AS open_tasks,
            (SELECT count(*)::int FROM v9.field_tasks AS task
              WHERE task.organization_id = ${a.organizationId}
                AND task.status NOT IN ('selesai', 'dibatalkan')
                AND task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
            ) AS overdue_tasks,
            (SELECT count(*)::int FROM v9.agriculture_plots AS plot
              WHERE plot.organization_id = ${a.organizationId} AND plot.status = 'active'
            ) AS active_plots,
            (SELECT COALESCE(sum(plot.area_ha), 0)::text FROM v9.agriculture_plots AS plot
              WHERE plot.organization_id = ${a.organizationId} AND plot.status = 'active'
            ) AS active_plot_area_ha,
            (SELECT count(*)::int FROM v9.business_partners AS partner
              WHERE partner.organization_id = ${a.organizationId} AND partner.status = 'active'
            ) AS active_partners,
            (SELECT count(*)::int FROM v9.field_activities AS activity
              WHERE activity.organization_id = ${a.organizationId}
                AND activity.activity_date >= date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta')::date
                AND activity.activity_date < (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta') + interval '1 month')::date
                AND activity.status <> 'cancelled'
            ) AS activities_this_month,
            (SELECT count(*)::int FROM v9.finance_journals AS journal
              WHERE journal.organization_id = ${a.organizationId} AND journal.status = 'submitted'
            ) AS pending_finance,
            (SELECT count(*)::int FROM v9.field_workplans AS workplan
              WHERE workplan.organization_id = ${a.organizationId} AND workplan.status = 'submitted'
            ) AS pending_workplans
        `,d?b`
          SELECT
            COALESCE(sum(line.debit - line.credit) FILTER (WHERE account.account_code = '1-1000'), 0)::text AS cash_balance,
            COALESCE(sum(line.debit - line.credit) FILTER (WHERE account.account_code = '1-1100'), 0)::text AS bank_balance,
            COALESCE(sum(line.credit - line.debit) FILTER (WHERE account.account_type = 'pendapatan'), 0)::text AS revenue_total,
            COALESCE(sum(line.debit - line.credit) FILTER (WHERE account.account_type = 'beban'), 0)::text AS expense_total,
            (COALESCE(sum(line.credit - line.debit) FILTER (WHERE account.account_type = 'pendapatan'), 0)
              - COALESCE(sum(line.debit - line.credit) FILTER (WHERE account.account_type = 'beban'), 0))::text AS surplus,
            count(DISTINCT journal.id)::int AS posted_count,
            (SELECT count(*)::int FROM v9.finance_journals AS draft
              WHERE draft.organization_id = ${a.organizationId} AND draft.status = 'draft') AS draft_count
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS line
            ON line.journal_id = journal.id AND line.organization_id = journal.organization_id
          INNER JOIN v9.finance_accounts AS account
            ON account.id = line.account_id AND account.organization_id = line.organization_id
          WHERE journal.organization_id = ${a.organizationId} AND journal.status = 'posted'
        `:Promise.resolve(null),b`
          SELECT
            field_key,
            count(*)::int AS total_count,
            count(*) FILTER (WHERE status = 'draft')::int AS draft_count,
            count(*) FILTER (WHERE status = 'planned')::int AS planned_count,
            count(*) FILTER (WHERE status = 'active')::int AS active_count,
            count(*) FILTER (WHERE status = 'completed')::int AS completed_count,
            count(*) FILTER (WHERE status = 'paused')::int AS paused_count,
            count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_count
          FROM v9.field_programs
          WHERE organization_id = ${a.organizationId}
          GROUP BY field_key
        `,b`
          SELECT *
          FROM (
            SELECT meeting.id::text AS id, 'rapat'::text AS kind, meeting.title,
              meeting.meeting_date::text AS event_date, meeting.time_label,
              meeting.location AS detail, '/app/sekretariat/rapat'::text AS href
            FROM v9.secretariat_meetings AS meeting
            WHERE meeting.organization_id = ${a.organizationId}
              AND meeting.status = 'scheduled'
              AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
            UNION ALL
            SELECT activity.id::text AS id, 'kegiatan'::text AS kind, activity.title,
              activity.activity_date::text AS event_date,
              to_char(activity.start_time, 'HH24:MI') AS time_label,
              activity.location AS detail, '/app/sekretariat/agenda'::text AS href
            FROM v9.field_activities AS activity
            WHERE activity.organization_id = ${a.organizationId}
              AND activity.status IN ('scheduled', 'in_progress')
              AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
            UNION ALL
            SELECT task.id::text AS id, 'tugas'::text AS kind, task.title,
              task.due_date::text AS event_date, 'Tenggat'::text AS time_label,
              task.assignee_label AS detail, '/app/pengurus/tugas'::text AS href
            FROM v9.field_tasks AS task
            WHERE task.organization_id = ${a.organizationId}
              AND task.status NOT IN ('selesai', 'dibatalkan')
              AND task.due_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND task.due_date <= (now() AT TIME ZONE 'Asia/Jakarta')::date + 14
          ) AS items
          ORDER BY event_date ASC, time_label ASC NULLS LAST
          LIMIT 8
        `,b`
          WITH days AS (
            SELECT generate_series(
              ((now() AT TIME ZONE 'Asia/Jakarta')::date - 29)::timestamp,
              (now() AT TIME ZONE 'Asia/Jakarta')::date::timestamp,
              interval '1 day'
            )::date AS day
          )
          SELECT
            to_char(days.day, 'YYYY-MM-DD') AS day,
            (SELECT count(*)::int FROM v9.field_activities AS activity
              WHERE activity.organization_id = ${a.organizationId} AND activity.activity_date = days.day
            ) AS activity_count,
            (SELECT count(*)::int FROM v9.field_tasks AS task
              WHERE task.organization_id = ${a.organizationId}
                AND (task.created_at AT TIME ZONE 'Asia/Jakarta')::date = days.day
            ) AS task_count,
            (SELECT count(*)::int FROM v9.finance_journals AS journal
              WHERE journal.organization_id = ${a.organizationId}
                AND (journal.created_at AT TIME ZONE 'Asia/Jakarta')::date = days.day
            ) AS journal_count
          FROM days
          ORDER BY days.day
        `,b`
          SELECT
            event.action,
            event.entity_type,
            COALESCE(person.preferred_name, person.full_name, account.email, 'Sistem') AS actor_name,
            event.occurred_at::text AS occurred_at
          FROM v9.audit_events AS event
          LEFT JOIN v9.user_accounts AS account ON account.id = event.actor_user_id
          LEFT JOIN v9.people AS person ON person.id = account.person_id
          WHERE event.organization_id = ${a.organizationId}
          ORDER BY event.occurred_at DESC
          LIMIT 6
        `]);H=(0,w._)(c)[0]??null,I=e?(0,w._)(e)[0]??null:null,J=(0,w._)(f),K=(0,w._)(g),L=(0,w._)(h),M=(0,w._)(i)}catch(a){N=!0,console.warn("[pengurus-dashboard] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let O=a=>J.reduce((b,c)=>b+Number(c[a]??0),0),P=O("total_count"),Q=O("active_count"),R=O("completed_count"),S=O("planned_count"),T=O("paused_count"),U=O("draft_count"),V=O("cancelled_count"),W=L.slice(-14),X={"14d":W.map(a=>C(a.day))},Y=[{key:"kegiatan",label:"Kegiatan",color:"var(--sb-primary)",points:W.map(a=>a.activity_count)},{key:"tugas",label:"Tugas dibuat",color:"#1f6fd0",points:W.map(a=>a.task_count)},{key:"jurnal",label:"Jurnal dibuat",color:"#e8a012",points:W.map(a=>a.journal_count)}],Z=H?(F?H.pending_membership_interests:0)+(E?H.pending_finance:0)+(G?H.pending_workplans:0):0,$=H?[{label:"Anggota Aktif",value:String(H.active_members),delta:F&&H.pending_membership_interests?String(H.pending_membership_interests)+" pendaftar menunggu":void 0,note:"Keanggotaan yang berlaku hari ini",href:"/app/pengurus/anggota",tone:"green",icon:(0,b.jsx)(o.f,{size:15}),watermark:(0,b.jsx)(o.f,{size:62,strokeWidth:1.6})},{label:"Luas Lahan Terdata",value:Number(H.active_plot_area_ha).toLocaleString("id-ID",{maximumFractionDigits:2})+" Ha",note:H.active_plots+" petak pertanian aktif",href:"/app/bidang/pertanian",tone:"blue",icon:(0,b.jsx)(n.f,{size:15}),watermark:(0,b.jsx)(n.f,{size:62,strokeWidth:1.6})},...I?[{label:"Saldo Kas & Bank",value:(0,z.p)(Number(I.cash_balance)+Number(I.bank_balance)),note:"Jurnal terposting saja",href:"/app/keuangan/kas-bank",tone:"amber",icon:(0,b.jsx)(p.f,{size:15}),watermark:(0,b.jsx)(p.f,{size:62,strokeWidth:1.6})}]:[],{label:"Kegiatan Bulan Ini",value:String(H.activities_this_month),note:"Agenda kegiatan terdaftar",href:"/app/sekretariat/agenda",tone:"violet",icon:(0,b.jsx)(h.f,{size:15}),watermark:(0,b.jsx)(h.f,{size:62,strokeWidth:1.6})},{label:"Mitra Aktif",value:String(H.active_partners),note:"Mitra berstatus aktif",href:"/app/bidang/usaha/mitra",tone:"teal",icon:(0,b.jsx)(k.f,{size:15}),watermark:(0,b.jsx)(k.f,{size:62,strokeWidth:1.6})}]:[],_=M.map(a=>{var c;let d,e=a.entity_type.toLowerCase(),f=e.includes("finance")||e.includes("journal")||e.includes("payment"),g=e.includes("secretariat")||e.includes("meeting")||e.includes("document");return{title:D(a.action),meta:D(a.entity_type)+" · "+a.actor_name+" · "+(Number.isNaN((d=new Date(c=a.occurred_at)).getTime())?c:new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}).format(d)),pill:f?"Keuangan":g?"Sekretariat":"Organisasi",pillClass:f?"bg-[var(--sb-accent-50)] text-[var(--sb-accent-700)] ring-[var(--sb-accent-200)]":g?"bg-[var(--sb-surface-2)] text-[#0f3f6d] ring-[var(--sb-border-strong)]":"bg-[var(--sb-primary-50)] text-[var(--sb-primary-800)] ring-[var(--sb-primary-200)]",icon:f?(0,b.jsx)(p.f,{size:13}):g?(0,b.jsx)(j.f,{size:13}):(0,b.jsx)(i,{size:13}),iconClass:f?"bg-[var(--sb-accent-50)] text-[var(--sb-accent-600)]":g?"bg-[var(--sb-surface-2)] text-[#1f6fd0]":"bg-[var(--sb-success-bg)] text-[var(--sb-primary)]"}});return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(A.AppBanner,{...v.F.pengurus,badge:(0,b.jsx)(B.t,{tone:"info",children:"Sumber data organisasi"}),facts:H?[H.active_members+" anggota aktif",Z+" item menunggu pemeriksaan",H.open_tasks+" tugas terbuka",H.overdue_tasks+" tugas melewati tenggat"]:["Ringkasan data belum tersedia"],actions:[{href:"/app/pengurus/persetujuan",label:"Kotak Persetujuan",primary:!0},{href:"/app/pengurus/tugas",label:"Kelola Tugas"}]}),N?(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(B.m,{tone:"warning",title:"Ringkasan organisasi belum dapat dimuat",children:"Sumber data organisasi sedang tidak tersedia. Angka dan grafik disembunyikan sementara agar gangguan koneksi tidak terbaca sebagai saldo atau jumlah nol."})}):null,H?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("div",{className:"mt-3",children:(0,b.jsx)(A.KpiStrip,{items:$})}),(0,b.jsxs)("div",{className:"mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.62fr)_minmax(300px,1fr)]",children:[(0,b.jsxs)("div",{className:"min-w-0 space-y-3",children:[(0,b.jsx)(A.ActivityChart,{title:"Aktivitas Organisasi",subtitle:"Kegiatan, tugas baru, dan jurnal yang tercatat dalam 14 hari terakhir",ranges:[{key:"14d",label:"14 Hari"}],labels:X,series:Y,icon:(0,b.jsx)(e,{size:16})}),(0,b.jsx)(A.RecentCard,{items:_,href:"/app/pengurus/laporan",linkLabel:"Lihat riwayat perubahan"}),(0,b.jsxs)(B.N,{children:[(0,b.jsx)(B.Y,{title:"Kinerja empat bidang",subtitle:"Program yang tercatat pada masing-masing bidang",action:(0,b.jsxs)(c.default,{href:"/app/bidang",className:"text-[11.5px] font-semibold text-primary-700",children:["Semua bidang ",(0,b.jsx)(f.f,{size:12,className:"inline"})]})}),(0,b.jsx)("div",{className:"grid gap-2 p-3 sm:grid-cols-2",children:u.L.map(a=>{let d=J.find(b=>b.field_key===a.slug),e=d?.total_count??0,g=d?.completed_count??0,h=d?.active_count??0,i=e>0?Math.round(g/e*100):0;return(0,b.jsxs)(c.default,{href:a.appHref,className:"group flex min-w-0 items-center gap-3 rounded-[12px] border border-line bg-white p-3 transition hover:border-primary-300 hover:shadow-[var(--sb-shadow)]",children:[(0,b.jsx)("span",{className:"grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white",style:{background:a.accent},children:"organisasi"===a.slug?(0,b.jsx)(o.f,{size:17}):"pertanian"===a.slug?(0,b.jsx)(n.f,{size:17}):"pelatihan"===a.slug?(0,b.jsx)(s.f,{size:17}):(0,b.jsx)(r.f,{size:17})}),(0,b.jsxs)("span",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("span",{className:"flex items-center justify-between gap-1",children:[(0,b.jsx)("span",{className:"truncate text-[12px] font-semibold text-ink",children:a.shortName}),(0,b.jsx)(f.f,{size:12,className:"shrink-0 text-muted2 transition group-hover:translate-x-0.5 group-hover:text-primary-700"})]}),(0,b.jsx)("span",{className:"mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--sb-success-bg)]",children:(0,b.jsx)("span",{className:"block h-full rounded-full",style:{width:i+"%",background:a.accent}})}),(0,b.jsxs)("span",{className:"mt-1 block text-[10px] text-muted2",children:[e," program · ",h," aktif · ",g," selesai"]})]})]},a.fieldId)})})]})]}),(0,b.jsxs)("div",{className:"min-w-0 space-y-3",children:[(0,b.jsx)(A.DonutCard,{title:"Status Program",total:P,centerLabel:"Aktif / selesai",headline:Q+R,segments:[{label:"Aktif",value:Q,color:"var(--sb-primary-500)"},{label:"Selesai",value:R,color:"var(--sb-primary)"},{label:"Direncanakan",value:S,color:"#1f6fd0"},{label:"Ditunda",value:T,color:"#e8a012"},{label:"Draf",value:U,color:"#87949a"},{label:"Dibatalkan",value:V,color:"#c65d5d"}],legendNote:P+" program tercatat"}),(0,b.jsxs)(B.N,{children:[(0,b.jsx)(B.Y,{title:"Agenda & tenggat mendatang",action:(0,b.jsx)(h.f,{size:16,className:"text-muted2"})}),K.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:K.map(a=>(0,b.jsxs)("article",{className:"px-4 py-3",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center justify-between gap-2",children:[(0,b.jsx)(B.t,{tone:"rapat"===a.kind?"info":"tugas"===a.kind?"warning":"success",children:"rapat"===a.kind?"Rapat":"tugas"===a.kind?"Tenggat tugas":"Kegiatan"}),(0,b.jsxs)("span",{className:"text-[10px] font-semibold text-muted2",children:[C(a.event_date),a.time_label?" · "+a.time_label:""]})]}),(0,b.jsx)(c.default,{href:a.href,className:"mt-1.5 block text-[12px] font-semibold text-ink hover:text-primary-700",children:a.title}),a.detail?(0,b.jsx)("p",{className:"mt-0.5 text-[10.5px] text-muted",children:a.detail}):null]},a.kind+a.id))}):(0,b.jsx)("div",{className:"px-4 py-7",children:(0,b.jsx)(B.k,{title:"Belum ada agenda mendatang",body:"Rapat, kegiatan, dan tenggat tugas akan tampil setelah tersimpan."})})]}),(0,b.jsx)(A.QuickAccess,{items:[{label:"Persetujuan",href:"/app/pengurus/persetujuan",icon:(0,b.jsx)(q.f,{size:14}),tone:"green"},{label:"Anggota",href:"/app/pengurus/anggota",icon:(0,b.jsx)(o.f,{size:14}),tone:"blue"},{label:"Forum",href:"/forum",icon:(0,b.jsx)(m.f,{size:14}),tone:"violet"},{label:"Laporan",href:"/app/keuangan/laporan",icon:(0,b.jsx)(g,{size:14}),tone:"violet"},{label:"Keuangan",href:"/app/keuangan",icon:(0,b.jsx)(p.f,{size:14}),tone:"orange"},{label:"Kemitraan",href:"/app/bidang/usaha/mitra",icon:(0,b.jsx)(k.f,{size:14}),tone:"teal"},{label:"Dokumen",href:"/app/sekretariat/dokumen",icon:(0,b.jsx)(j.f,{size:14}),tone:"blue"}]})]})]}),(0,b.jsxs)("div",{className:"mt-3 grid gap-3 lg:grid-cols-3",children:[I?(0,b.jsxs)(B.N,{children:[(0,b.jsx)(B.Y,{title:"Ringkasan keuangan",subtitle:"Semua nilai dari jurnal terposting",action:(0,b.jsxs)(c.default,{href:"/app/keuangan",className:"text-[11px] font-semibold text-primary-700",children:["Buka ",(0,b.jsx)(f.f,{size:11,className:"inline"})]})}),(0,b.jsxs)("dl",{className:"divide-y divide-line text-[11.5px]",children:[(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2 px-4 py-2.5",children:[(0,b.jsx)("dt",{className:"text-muted",children:"Pendapatan"}),(0,b.jsx)("dd",{className:"font-semibold tabular-nums text-[var(--sb-success)]",children:(0,z.p)(Number(I.revenue_total))})]}),(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2 px-4 py-2.5",children:[(0,b.jsx)("dt",{className:"text-muted",children:"Beban"}),(0,b.jsx)("dd",{className:"font-semibold tabular-nums text-[var(--sb-danger)]",children:(0,z.p)(Number(I.expense_total))})]}),(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2 px-4 py-2.5",children:[(0,b.jsx)("dt",{className:"text-muted",children:"Surplus / defisit"}),(0,b.jsx)("dd",{className:"font-semibold tabular-nums text-ink",children:(0,z.p)(Number(I.surplus))})]}),(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2 px-4 py-2.5",children:[(0,b.jsx)("dt",{className:"text-muted",children:"Kas"}),(0,b.jsx)("dd",{className:"font-medium tabular-nums text-ink",children:(0,z.p)(Number(I.cash_balance))})]}),(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2 px-4 py-2.5",children:[(0,b.jsx)("dt",{className:"text-muted",children:"Bank"}),(0,b.jsx)("dd",{className:"font-medium tabular-nums text-ink",children:(0,z.p)(Number(I.bank_balance))})]})]}),(0,b.jsxs)("p",{className:"border-t border-line px-4 py-2.5 text-[10px] text-muted2",children:[I.posted_count," jurnal terposting · ",I.draft_count," draf"]})]}):null,(0,b.jsxs)(B.N,{children:[(0,b.jsx)(B.Y,{title:"Pemeriksaan & tindak lanjut",action:(0,b.jsx)(l.f,{size:16,className:"text-muted2"})}),(0,b.jsxs)("div",{className:"space-y-2 p-4",children:[F?(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,b.jsx)("span",{className:"text-[11.5px] text-muted",children:"Pendaftaran anggota"}),(0,b.jsx)("strong",{className:"text-[13px] tabular-nums text-ink",children:H.pending_membership_interests})]}):null,E?(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,b.jsx)("span",{className:"text-[11.5px] text-muted",children:"Jurnal menunggu pemeriksaan"}),(0,b.jsx)("strong",{className:"text-[13px] tabular-nums text-ink",children:H.pending_finance})]}):null,G?(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,b.jsx)("span",{className:"text-[11.5px] text-muted",children:"Rencana kerja bidang"}),(0,b.jsx)("strong",{className:"text-[13px] tabular-nums text-ink",children:H.pending_workplans})]}):null,(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,b.jsx)("span",{className:"text-[11.5px] text-muted",children:"Tugas melewati tenggat"}),(0,b.jsx)("strong",{className:"text-[13px] tabular-nums "+(H.overdue_tasks?"font-bold text-[var(--sb-danger)]":"font-semibold text-ink"),children:H.overdue_tasks})]}),(0,b.jsx)("div",{className:"border-t border-line pt-2",children:(0,b.jsxs)(c.default,{href:"/app/pengurus/persetujuan",className:"sb-btn sb-btn-outline !h-8 w-full !px-3 text-[10.5px]",children:["Buka Kotak Persetujuan ",(0,b.jsx)(f.f,{size:12})]})})]})]}),(0,b.jsxs)(B.N,{children:[(0,b.jsx)(B.Y,{title:"Kontrol organisasi",action:(0,b.jsx)(t.f,{size:16,className:"text-muted2"})}),(0,b.jsxs)("div",{className:"space-y-2 p-4",children:[(0,b.jsx)("p",{className:"text-[11.5px] leading-relaxed text-muted",children:"Dashboard ini hanya membaca ringkasan dari modul sumber. Pengesahan anggota, rencana kerja, jurnal, dan perubahan data tetap dilakukan pada modul pemiliknya serta dicatat pada riwayat perubahan."}),(0,b.jsxs)("div",{className:"flex flex-wrap gap-1.5",children:[(0,b.jsx)(B.t,{tone:"success",children:"Terbatas per organisasi"}),(0,b.jsx)(B.t,{tone:"info",children:"Audit trail"}),(0,b.jsx)(B.t,{tone:"neutral",children:"Baca ringkasan"})]}),(0,b.jsxs)("div",{className:"border-t border-line pt-2 text-[10.5px] text-muted2",children:["Akun: ",a.name]})]})]})]})]}):null]})}a.s(["default",0,E,"metadata",0,{title:"Ringkasan Organisasi"}],88128)},76509,function(a){a.n(a.i(88128))}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_page_tsx_1-pi21imuadb_._.js.map