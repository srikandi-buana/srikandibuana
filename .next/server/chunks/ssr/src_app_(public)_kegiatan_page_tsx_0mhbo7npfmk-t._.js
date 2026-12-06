module.exports=[3387,a=>{"use strict";var b=a.i(7997),c=a.i(95936);a.i(70396);var d=a.i(73727),e=a.i(56092),f=a.i(88729),g=a.i(98888),h=a.i(40446),i=a.i(61469),j=a.i(60515),k=a.i(66497),l=a.i(43116);function m(a,b){return a||b?[a,b].filter(Boolean).join("–"):null}async function n({searchParams:a}){(await (0,e.f)()).features.activities||(0,d.notFound)();let{bidang:o}=await a,p=["organisasi","pertanian","pelatihan","usaha"].includes(o??"")?o??"":"",q=await (0,j.f)("public-activities",async()=>{let a=(0,i.y)(),[b,c]=await Promise.all([a`
          SELECT
            activity.id::text AS id,
            activity.reference_no,
            activity.title,
            application.short_name AS field_name,
            activity.activity_date::text AS activity_date,
            to_char(activity.start_time, 'HH24:MI') AS start_time,
            to_char(activity.end_time, 'HH24:MI') AS end_time,
            activity.location,
            activity.description,
            activity.status
          FROM v9.field_activities AS activity
          INNER JOIN v9.organizations AS organization
            ON organization.id = activity.organization_id
          INNER JOIN v9.field_applications AS application
            ON application.organization_id = activity.organization_id
            AND application.field_key = activity.field_key
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND activity.open_to_public = true
            AND activity.status IN ('scheduled','in_progress')
            AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (${p} = '' OR activity.field_key = ${p})
          ORDER BY activity.activity_date, activity.start_time NULLS FIRST
          LIMIT 100
        `,a`
          SELECT
            activity.id::text AS id,
            activity.reference_no,
            activity.title,
            application.short_name AS field_name,
            activity.activity_date::text AS activity_date,
            to_char(activity.start_time, 'HH24:MI') AS start_time,
            to_char(activity.end_time, 'HH24:MI') AS end_time,
            activity.location,
            activity.description,
            activity.status
          FROM v9.field_activities AS activity
          INNER JOIN v9.organizations AS organization
            ON organization.id = activity.organization_id
          INNER JOIN v9.field_applications AS application
            ON application.organization_id = activity.organization_id
            AND application.field_key = activity.field_key
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND activity.open_to_public = true
            AND activity.status = 'completed'
            AND activity.activity_date <= (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (${p} = '' OR activity.field_key = ${p})
          ORDER BY activity.activity_date DESC
          LIMIT 50
        `]);return{upcoming:(0,i._)(b),past:(0,i._)(c)}},{upcoming:[],past:[]});return q.unavailable?(0,b.jsxs)("div",{className:"sb-shell py-12",children:[(0,b.jsx)("div",{className:"sb-label mb-2",children:"Agenda"}),(0,b.jsx)("h1",{className:"font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]",children:"Kegiatan yang bisa Anda ikuti."}),(0,b.jsx)(k.f,{resource:"Agenda publik",retryHref:"/kegiatan"})]}):(0,b.jsxs)("div",{className:"sb-shell py-12",children:[(0,b.jsx)("div",{className:"sb-label mb-2",children:"Agenda publik"}),(0,b.jsx)("h1",{className:"font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]",children:"Kegiatan yang bisa Anda ikuti."}),(0,b.jsx)("p",{className:"mt-2 max-w-2xl text-[13.5px] text-muted",children:"Hanya kegiatan yang memang dibuka untuk umum yang tampil di halaman ini. Kegiatan internal dan catatan peserta tidak dipublikasikan."}),(0,b.jsx)("div",{className:"mt-6 flex flex-wrap gap-2",children:[["","Semua bidang"],["organisasi","Organisasi"],["pertanian","Pertanian"],["pelatihan","Pelatihan"],["usaha","Usaha"]].map(([a,d])=>(0,b.jsx)(c.default,{href:a?`/kegiatan?bidang=${a}`:"/kegiatan",className:`sb-chip ${p===a?"!border-primary-600 !bg-primary-50 !text-primary-800":""}`,children:d},a||"all"))}),(0,b.jsxs)("section",{className:"mt-9",children:[(0,b.jsx)("h2",{className:"font-display text-[21px] font-semibold text-ink",children:"Yang akan datang"}),(0,b.jsxs)("div",{className:"mt-3 space-y-3",children:[q.data.upcoming.map(a=>(0,b.jsxs)(h.N,{className:"flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5",children:[(0,b.jsxs)("div",{className:"flex w-[92px] shrink-0 flex-col items-center rounded-sb-sm border border-line bg-paper px-2 py-2",children:[(0,b.jsx)("span",{className:"font-display text-[22px] font-bold leading-none text-primary-800",children:a.activity_date.slice(8,10)}),(0,b.jsx)("span",{className:"mt-0.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted",children:new Date(a.activity_date+"T00:00:00Z").toLocaleDateString("id-ID",{month:"short",year:"numeric",timeZone:"UTC"})})]}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("h3",{className:"text-[14.5px] font-semibold text-ink",children:a.title}),(0,b.jsx)(h.t,{tone:"info",children:"Terbuka untuk umum"})]}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted",children:[(0,b.jsxs)("span",{className:"flex items-center gap-1.5",children:[(0,b.jsx)(f.f,{size:12}),(0,l.V)(a.activity_date),m(a.start_time,a.end_time)?" · "+m(a.start_time,a.end_time)+" WIB":""]}),a.location?(0,b.jsxs)("span",{className:"flex items-center gap-1.5",children:[(0,b.jsx)(g.f,{size:12}),a.location]}):null,(0,b.jsx)("span",{children:a.field_name})]}),a.description?(0,b.jsx)("p",{className:"mt-2 text-[11.5px] leading-relaxed text-muted",children:a.description}):null]}),(0,b.jsx)("div",{className:"shrink-0",children:(0,b.jsx)(h.t,{tone:"neutral",children:(0,l.q)(a.activity_date)})})]},a.id)),0===q.data.upcoming.length?(0,b.jsx)(h.N,{className:"px-5 py-8",children:(0,b.jsx)(h.k,{title:"Belum ada agenda publik terjadwal",body:"Kegiatan akan muncul setelah pengelola mencatatnya dan mengaktifkan opsi terbuka untuk publik."})}):null]})]}),(0,b.jsxs)("section",{className:"mt-10",children:[(0,b.jsx)("h2",{className:"font-display text-[21px] font-semibold text-ink",children:"Kegiatan yang telah berlangsung"}),(0,b.jsxs)("div",{className:"mt-3 space-y-2",children:[q.data.past.map(a=>(0,b.jsxs)("div",{className:"flex flex-wrap items-start justify-between gap-3 rounded-sb-sm border border-line bg-white px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[12.5px] font-medium text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 text-[10.5px] text-muted",children:[(0,l.V)(a.activity_date)," · ",a.field_name,a.location?" · "+a.location:""]})]}),(0,b.jsx)(h.t,{tone:"success",children:"Selesai"})]},a.id)),0===q.data.past.length?(0,b.jsx)(h.N,{className:"px-5 py-8",children:(0,b.jsx)(h.k,{title:"Belum ada arsip kegiatan",body:"Catatan kegiatan yang telah berlangsung akan tampil di sini setelah pengelola mencatat hasil kegiatannya."})}):null]})]}),(0,b.jsx)("div",{className:"mt-6",children:(0,b.jsx)(h.m,{tone:"info",children:"Kegiatan internal, daftar peserta, penanggung jawab, dan catatan evaluasi hanya untuk anggota dan pengurus."})})]})}a.s(["default",0,n,"dynamic",0,"force-dynamic","metadata",0,{title:"Agenda Kegiatan",description:"Kegiatan Srikandi Buana yang secara eksplisit dibuka untuk publik."}])},74820,function(a){a.n(a.i(3387))}];

//# sourceMappingURL=src_app_%28public%29_kegiatan_page_tsx_0mhbo7npfmk-t._.js.map