module.exports=[89006,a=>{"use strict";var b=a.i(7997);a.i(70396);var c=a.i(73727),d=a.i(95936),e=a.i(10734),f=a.i(40446),g=a.i(61469),h=a.i(49529),i=a.i(84913),j=a.i(31301);let k={draft:"Draf",planned:"Direncanakan",active:"Berjalan",completed:"Selesai",paused:"Ditangguhkan",cancelled:"Dibatalkan"},l={belum:"Belum mulai",proses:"Dikerjakan",selesai:"Selesai",dibatalkan:"Dibatalkan"};function m(a){if(!a)return"Belum ditetapkan";let b=new Date(`${a}T00:00:00Z`);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"UTC"}).format(b)}async function n({field:a}){let c=await (0,h.H)(`field:${a.slug}:read`),o=(0,g.y)(),[p,q,r,s]=await Promise.all([o`
      SELECT
        (
          SELECT count(*)::int
          FROM v9.memberships AS membership
          INNER JOIN v9.field_applications AS application
            ON application.unit_id = membership.unit_id
            AND application.organization_id = membership.organization_id
          WHERE membership.organization_id = ${c.organizationId}
            AND application.field_key = ${a.slug}
            AND application.is_enabled = true
            AND membership.status = 'active'
        ) AS member_count,
        (
          SELECT count(*)::int
          FROM v9.field_workplans AS workplan
          WHERE workplan.organization_id = ${c.organizationId}
            AND workplan.field_key = ${a.slug}
            AND workplan.status <> 'cancelled'
        ) AS workplan_count,
        (
          SELECT count(*)::int
          FROM v9.field_programs AS program
          WHERE program.organization_id = ${c.organizationId}
            AND program.field_key = ${a.slug}
            AND program.status <> 'cancelled'
        ) AS program_count,
        (
          SELECT count(*)::int
          FROM v9.field_activities AS activity
          WHERE activity.organization_id = ${c.organizationId}
            AND activity.field_key = ${a.slug}
            AND activity.status = 'scheduled'
            AND activity.activity_date >= current_date
        ) AS scheduled_activity_count,
        (
          SELECT count(*)::int
          FROM v9.field_tasks AS task
          WHERE task.organization_id = ${c.organizationId}
            AND task.field_key = ${a.slug}
            AND task.status IN ('belum','proses')
        ) AS open_task_count,
        (
          SELECT count(*)::int
          FROM v9.field_tasks AS task
          WHERE task.organization_id = ${c.organizationId}
            AND task.field_key = ${a.slug}
            AND task.status IN ('belum','proses')
            AND task.due_date < current_date
        ) AS overdue_task_count,
        (
          SELECT count(*)::int
          FROM v9.field_tasks AS task
          WHERE task.organization_id = ${c.organizationId}
            AND task.field_key = ${a.slug}
            AND task.status = 'selesai'
        ) AS completed_task_count
    `,o`
      SELECT
        program.id::text AS id,
        program.reference_no,
        program.title,
        program.status,
        workplan.title AS workplan_title,
        program.created_at::text AS created_at
      FROM v9.field_programs AS program
      LEFT JOIN v9.field_workplans AS workplan
        ON workplan.id = program.workplan_id
        AND workplan.organization_id = program.organization_id
        AND workplan.field_key = program.field_key
      WHERE program.organization_id = ${c.organizationId}
        AND program.field_key = ${a.slug}
        AND program.status <> 'cancelled'
      ORDER BY program.created_at DESC
      LIMIT 5
    `,o`
      SELECT
        activity.id::text AS id,
        activity.reference_no,
        activity.title,
        activity.activity_date::text AS activity_date,
        to_char(activity.start_time, 'HH24:MI') AS start_time,
        activity.location,
        activity.status
      FROM v9.field_activities AS activity
      WHERE activity.organization_id = ${c.organizationId}
        AND activity.field_key = ${a.slug}
        AND activity.status IN ('scheduled','in_progress')
        AND activity.activity_date >= current_date
      ORDER BY activity.activity_date, activity.start_time NULLS FIRST
      LIMIT 5
    `,o`
      SELECT
        task.id::text AS id,
        task.reference_no,
        task.title,
        task.assignee_label,
        task.due_date::text AS due_date,
        task.priority,
        task.status
      FROM v9.field_tasks AS task
      WHERE task.organization_id = ${c.organizationId}
        AND task.field_key = ${a.slug}
        AND task.status IN ('belum','proses')
      ORDER BY task.due_date NULLS LAST, task.created_at DESC
      LIMIT 5
    `]),t=(0,g._)(p)[0]??{member_count:0,workplan_count:0,program_count:0,scheduled_activity_count:0,open_task_count:0,overdue_task_count:0,completed_task_count:0},u=(0,g._)(q),v=(0,g._)(r),w=(0,g._)(s);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(i.AppBanner,{...j.F[a.slug]??j.W,facts:[`${t.member_count} anggota aktif bidang`,`${t.program_count} program tercatat`,`${t.scheduled_activity_count} kegiatan terjadwal`,`${t.open_task_count} tugas terbuka \xb7 ${t.overdue_task_count} terlambat`],badge:(0,b.jsx)("span",{className:"rounded-full bg-[var(--sb-accent-300)]/18 px-2.5 py-1 text-[10px] font-bold text-[var(--sb-accent-200)] ring-1 ring-inset ring-[var(--sb-accent-300)]/30",children:"aktif"===a.appStatus?"Aplikasi aktif":`Status: ${a.appStatus}`}),actions:[{href:`${a.appHref}/rencana`,label:"Rencana kerja",primary:!0},{href:`${a.appHref}/kegiatan`,label:"Kegiatan"}]}),(0,b.jsx)(f.N,{className:"mb-4",children:(0,b.jsxs)("div",{className:"grid gap-3 p-4 sm:grid-cols-3",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10.5px] font-semibold uppercase tracking-wide text-muted",children:"Dasar keputusan"}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-medium text-ink2",children:a.decision.number}),(0,b.jsx)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:a.decision.date})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10.5px] font-semibold uppercase tracking-wide text-muted",children:"Koordinator"}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-medium text-ink2",children:a.coordinator}),(0,b.jsx)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:a.coordinatorNote})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10.5px] font-semibold uppercase tracking-wide text-muted",children:"Status aplikasi"}),(0,b.jsx)("div",{className:"mt-1",children:(0,b.jsx)(f.t,{tone:"aktif"===a.appStatus?"success":"warning",children:"aktif"===a.appStatus?"Aktif":a.appStatus})}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:["Aplikasi bidang · ",a.fieldId]})]})]})}),(0,b.jsxs)("div",{className:"mt-6 grid gap-4 xl:grid-cols-[1.15fr_1fr]",children:[(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Program bidang",subtitle:`${u.length} program terbaru \xb7 data V9`,action:(0,b.jsx)(d.default,{href:`${a.appHref}/rencana`,className:"text-[11px] font-semibold text-primary-700",children:"Kelola program"})}),u.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:u.map(a=>{var c;return(0,b.jsx)("article",{className:"px-4 py-3",children:(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-2",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no}),(0,b.jsx)("h3",{className:"mt-1 text-[12.5px] font-semibold text-ink",children:a.title}),a.workplan_title?(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:["Rencana: ",a.workplan_title]}):null]}),(0,b.jsx)(f.t,{tone:"active"===(c=a.status)||"completed"===c?"success":"planned"===c?"info":"draft"===c||"paused"===c?"warning":"neutral",children:k[a.status]})]})},a.id)})}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(f.k,{title:"Belum ada program",body:"Program akan tampil setelah bidang meregistrasikan program kerja."})})]}),(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Agenda mendatang",subtitle:"Kegiatan yang belum dibatalkan dan belum lewat tanggal",action:(0,b.jsx)(d.default,{href:`${a.appHref}/kegiatan`,className:"text-[11px] font-semibold text-primary-700",children:"Kelola kegiatan"})}),v.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:v.map(a=>(0,b.jsxs)("article",{className:"flex flex-wrap items-center justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"font-mono text-[9px] text-muted2",children:a.reference_no}),(0,b.jsx)("h3",{className:"mt-1 text-[12px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted",children:[(0,b.jsx)("span",{children:m(a.activity_date)}),a.start_time?(0,b.jsxs)("span",{children:[a.start_time," WIB"]}):null,a.location?(0,b.jsx)("span",{children:a.location}):null]})]}),(0,b.jsx)(f.t,{tone:"in_progress"===a.status?"success":"info",children:"in_progress"===a.status?"Berjalan":"Terjadwal"})]},a.id))}):(0,b.jsx)("div",{className:"px-5 py-8",children:(0,b.jsx)(f.k,{title:"Belum ada agenda mendatang",body:"Agenda kegiatan akan ditampilkan setelah dicatat oleh bidang."})})]})]}),(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Tugas prioritas",subtitle:`${w.length} tugas terbuka terbaru`,action:(0,b.jsx)(d.default,{href:`${a.appHref}/tugas`,className:"text-[11px] font-semibold text-primary-700",children:"Papan tugas"})}),w.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:w.map(a=>(0,b.jsx)("article",{className:"px-4 py-3",children:(0,b.jsxs)("div",{className:"flex items-start gap-2.5",children:[(0,b.jsx)("span",{className:`mt-1.5 h-2 w-2 shrink-0 rounded-full ${"tinggi"===a.priority?"bg-[var(--sb-warning)]":"sedang"===a.priority?"bg-primary-500":"bg-muted2"}`}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"font-mono text-[9px] text-muted2",children:a.reference_no}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-medium text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted",children:[a.assignee_label?(0,b.jsxs)("span",{children:["PIC ",a.assignee_label]}):(0,b.jsx)("span",{children:"Belum ada PIC"}),(0,b.jsx)("span",{children:m(a.due_date)})]})]}),(0,b.jsx)(f.t,{tone:"proses"===a.status?"info":"warning",children:l[a.status]})]})},a.id))}):(0,b.jsx)("div",{className:"px-5 py-8",children:(0,b.jsx)(f.k,{title:"Belum ada tugas terbuka",body:"Tugas baru akan tampil setelah dicatat di papan tugas bidang."})})]}),(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Modul aplikasi",subtitle:"Ruang kerja sesuai mandat bidang"}),(0,b.jsx)("div",{className:"grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-1",children:a.modules.map(a=>(0,b.jsxs)("div",{className:"flex items-center gap-2 rounded-[8px] border border-line bg-paper/50 px-3 py-2 text-[11px] text-ink2",children:[(0,b.jsx)(e.f,{size:13,className:"shrink-0 text-primary-700"}),a]},a))})]})]})]}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsx)(f.m,{tone:"info",title:"Sumber angka dashboard",children:"Seluruh jumlah di halaman ini dihitung dari data V9 pada organisasi dan bidang yang sedang dibuka. Angka nol berarti belum ada catatan operasional yang tersimpan; tidak ada data contoh yang ditampilkan sebagai capaian."})}),(0,b.jsx)(f.I,{title:"Ringkasan bidang",subtitle:"Angka ringkas dengan arah tindak lanjut — kerjakan dari menu bidang di atas.",items:[{label:"Anggota aktif bidang",value:t.member_count,note:"Keanggotaan terhubung ke unit resmi",href:`${a.appHref}/tim`,action:"Kelola tim"},{label:"Rencana kerja",value:t.workplan_count,note:"Tidak termasuk yang dibatalkan",href:`${a.appHref}/rencana`,action:"Buka rencana kerja"},{label:"Program",value:t.program_count,note:"Program yang tercatat",href:`${a.appHref}/kegiatan`,action:"Kelola program"},{label:"Kegiatan terjadwal",value:t.scheduled_activity_count,note:"Agenda mendatang",href:`${a.appHref}/kegiatan`,action:"Lihat agenda"},{label:"Tugas terbuka",value:t.open_task_count,note:`${t.overdue_task_count} melewati tenggat`,href:`${a.appHref}/tugas`,action:"Kerjakan tugas"},{label:"Tugas selesai",value:t.completed_task_count,note:"Akumulasi pada bidang ini",href:`${a.appHref}/tugas`,action:"Lihat riwayat"}]})]})}var o=a.i(44554);async function p(){return Object.keys(o.j).map(a=>({field:a}))}async function q({params:a}){let{field:b}=await a,c=o.j[b];return{title:c?c.name:"Bidang"}}async function r({params:a}){let{field:d}=await a,e=o.j[d];return e||(0,c.notFound)(),(0,b.jsx)(n,{field:e})}a.s(["default",0,r,"generateMetadata",0,q,"generateStaticParams",0,p],89006)},5e4,function(a){a.n(a.i(89006))}];

//# sourceMappingURL=src_app_app_%28area%29_bidang_%5Bfield%5D_page_tsx_1elbf3b0qige8._.js.map