module.exports=[91582,a=>{"use strict";var b=a.i(7997),c=a.i(95936);a.i(70396);var d=a.i(73727),e=a.i(56092),f=a.i(88729),g=a.i(98888),h=a.i(58100),i=a.i(40446),j=a.i(61469),k=a.i(60515),l=a.i(66497),m=a.i(43116);function n(a,b){return a||b?[a,b].filter(Boolean).join("–"):null}async function o(){(await (0,e.f)()).features.training||(0,d.notFound)();let a=await (0,k.f)("training",async()=>{let a=(0,j.y)(),[b,c]=await Promise.all([a`
          SELECT
            session.id::text AS id,
            session.reference_no,
            session.title,
            session.topic,
            session.session_date::text AS session_date,
            to_char(session.start_time, 'HH24:MI') AS start_time,
            to_char(session.end_time, 'HH24:MI') AS end_time,
            session.location,
            session.trainer_label,
            session.max_participants,
            (
              SELECT count(*)::int
              FROM v9.training_enrollments AS enrollment
              WHERE enrollment.session_id = session.id
                AND enrollment.organization_id = session.organization_id
                AND enrollment.registration_status IN ('registered','confirmed')
            ) AS registered_count,
            (
              SELECT count(*)::int
              FROM v9.training_enrollments AS enrollment
              WHERE enrollment.session_id = session.id
                AND enrollment.organization_id = session.organization_id
                AND enrollment.attendance_status = 'hadir'
            ) AS present_count,
            session.description
          FROM v9.training_sessions AS session
          INNER JOIN v9.organizations AS organization
            ON organization.id = session.organization_id
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND session.field_key = 'pelatihan'
            AND session.status = 'registration_open'
            AND session.session_date >= current_date
          ORDER BY session.session_date, session.start_time NULLS FIRST
          LIMIT 50
        `,a`
          SELECT
            session.id::text AS id,
            session.reference_no,
            session.title,
            session.topic,
            session.session_date::text AS session_date,
            to_char(session.start_time, 'HH24:MI') AS start_time,
            to_char(session.end_time, 'HH24:MI') AS end_time,
            session.location,
            session.trainer_label,
            session.max_participants,
            (
              SELECT count(*)::int
              FROM v9.training_enrollments AS enrollment
              WHERE enrollment.session_id = session.id
                AND enrollment.organization_id = session.organization_id
                AND enrollment.registration_status IN ('registered','confirmed')
            ) AS registered_count,
            (
              SELECT count(*)::int
              FROM v9.training_enrollments AS enrollment
              WHERE enrollment.session_id = session.id
                AND enrollment.organization_id = session.organization_id
                AND enrollment.attendance_status = 'hadir'
            ) AS present_count,
            session.description
          FROM v9.training_sessions AS session
          INNER JOIN v9.organizations AS organization
            ON organization.id = session.organization_id
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND session.field_key = 'pelatihan'
            AND session.status = 'completed'
          ORDER BY session.session_date DESC
          LIMIT 20
        `]);return{openSessions:(0,j._)(b),completedSessions:(0,j._)(c)}},{openSessions:[],completedSessions:[]});if(a.unavailable)return(0,b.jsxs)("div",{className:"sb-shell py-12",children:[(0,b.jsxs)("div",{className:"max-w-2xl",children:[(0,b.jsx)("div",{className:"sb-label mb-2",children:"Pemberdayaan & Pelatihan"}),(0,b.jsx)("h1",{className:"font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]",children:"Kelas yang dibuka untuk anggota."}),(0,b.jsx)("p",{className:"mt-2 text-[13.5px] text-muted",children:"Jadwal pelatihan belum dapat dimuat. Silakan muat ulang beberapa saat lagi."})]}),(0,b.jsx)(l.f,{resource:"Jadwal pelatihan",retryHref:"/pelatihan"})]});let{openSessions:o,completedSessions:p}=a.data;return(0,b.jsxs)("div",{className:"sb-shell py-12",children:[(0,b.jsx)("div",{className:"sb-label mb-2",children:"Pemberdayaan & Pelatihan"}),(0,b.jsx)("h1",{className:"font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]",children:"Kelas yang dibuka untuk anggota."}),(0,b.jsx)("p",{className:"mt-2 max-w-2xl text-[13.5px] text-muted",children:"Jadwal yang tampil di halaman ini adalah sesi pelatihan yang resmi kami buka. Informasi peserta dan jadwal selalu diperbarui langsung dari kegiatan kami."}),(0,b.jsx)("div",{className:"mt-8",children:(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Pendaftaran dibuka",subtitle:`${o.length} sesi menerima pendaftaran`,action:(0,b.jsx)(i.t,{tone:"success",children:"Terbuka"})}),o.length?(0,b.jsx)("div",{className:"grid gap-4 p-4 md:grid-cols-2",children:o.map(a=>{let d=a.max_participants?Math.min(100,Math.round(a.registered_count/a.max_participants*100)):null,e=null===a.max_participants?null:Math.max(0,a.max_participants-a.registered_count);return(0,b.jsxs)("article",{className:"flex flex-col rounded-[12px] border border-line bg-white p-4",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center justify-between gap-2",children:[(0,b.jsx)(i.t,{tone:"success",children:"Pendaftaran dibuka"}),(0,b.jsx)("span",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no})]}),(0,b.jsx)("h2",{className:"mt-3 font-display text-[19px] font-semibold leading-snug text-ink",children:a.title}),a.topic?(0,b.jsx)("p",{className:"mt-1 text-[11.5px] text-muted",children:a.topic}):null,(0,b.jsxs)("div",{className:"mt-3 space-y-1.5 text-[11px] text-muted",children:[(0,b.jsxs)("div",{className:"flex items-center gap-2",children:[(0,b.jsx)(f.f,{size:13}),(0,m.n)(a.session_date),n(a.start_time,a.end_time)?(0,b.jsxs)("span",{children:["· ",n(a.start_time,a.end_time)," WIB"]}):null]}),a.location?(0,b.jsxs)("div",{className:"flex items-center gap-2",children:[(0,b.jsx)(g.f,{size:13}),a.location]}):null,a.trainer_label?(0,b.jsxs)("div",{className:"flex items-center gap-2",children:[(0,b.jsx)(h.f,{size:13}),"Narasumber: ",a.trainer_label]}):null]}),a.description?(0,b.jsx)("p",{className:"mt-3 text-[11.5px] leading-relaxed text-ink2",children:a.description}):null,(0,b.jsxs)("div",{className:"mt-auto pt-4",children:[(0,b.jsxs)("div",{className:"mb-1 flex justify-between text-[10.5px] text-muted",children:[(0,b.jsx)("span",{children:"Peserta terdaftar"}),(0,b.jsxs)("span",{className:"font-semibold text-ink2",children:[a.registered_count,a.max_participants?` / ${a.max_participants}`:""]})]}),null!==d?(0,b.jsx)(i.e,{value:d}):null,(0,b.jsx)("div",{className:"mt-1 text-[10px] text-muted2",children:null===e?"Kapasitas belum dibatasi":e>0?`Sisa kapasitas ${e} peserta`:"Kapasitas penuh · Anda bisa masuk daftar tunggu"})]}),(0,b.jsx)("div",{className:"mt-4 border-t border-line pt-3",children:(0,b.jsx)(c.default,{href:"/kontak?tujuan=pelatihan",className:"text-[11.5px] font-semibold text-primary-700 hover:underline",children:"Hubungi Sekretariat untuk pendaftaran"})})]},a.id)})}):(0,b.jsx)("div",{className:"px-5 py-10",children:(0,b.jsx)(i.k,{title:"Belum ada pendaftaran yang dibuka",body:"Sesi baru akan hadir di sini begitu pendaftarannya kami buka."})})]})}),(0,b.jsx)("div",{className:"mt-8",children:(0,b.jsxs)(i.N,{children:[(0,b.jsx)(i.Y,{title:"Pelatihan yang sudah berlangsung",subtitle:`${p.length} sesi selesai \xb7 data kehadiran tercatat`,action:(0,b.jsx)(i.t,{tone:"neutral",children:"Riwayat"})}),p.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:p.map(a=>(0,b.jsxs)("article",{className:"flex flex-wrap items-center justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"font-mono text-[9px] text-muted2",children:a.reference_no}),(0,b.jsx)("h2",{className:"mt-1 text-[12.5px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 text-[10.5px] text-muted",children:[(0,m.n)(a.session_date),a.location?` \xb7 ${a.location}`:"",a.trainer_label?` \xb7 ${a.trainer_label}`:""]})]}),(0,b.jsxs)("div",{className:"flex items-center gap-2 text-[10.5px] text-muted",children:[(0,b.jsx)(h.f,{size:12}),a.present_count," hadir"]}),(0,b.jsx)(i.t,{tone:"success",children:"Selesai"})]},a.id))}):(0,b.jsx)("div",{className:"px-5 py-9",children:(0,b.jsx)(i.k,{title:"Belum ada riwayat pelatihan",body:"Pelatihan yang sudah selesai akan tercatat di sini."})})]})}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsx)(i.m,{tone:"info",title:"Informasi pendaftaran",children:"Untuk mendaftar, silakan hubungi Sekretariat kami. Petugas akan mencatat peserta setelah memeriksa kapasitas dan kelengkapan data. Angka peserta yang tampil adalah data sebenarnya, bukan estimasi."})})]})}a.s(["default",0,o,"dynamic",0,"force-dynamic","metadata",0,{title:"Pelatihan",description:"Jadwal pelatihan dan kelas keterampilan dari KWT Srikandi Buana untuk Anda."}])},50146,function(a){a.n(a.i(91582))}];

//# sourceMappingURL=src_app_%28public%29_pelatihan_page_tsx_1l9lvps4kpfuy._.js.map