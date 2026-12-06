module.exports=[82513,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(77331),f=a.i(44554),g=a.i(40446),h=a.i(3348),i=a.i(61469),j=a.i(49529);async function k(){let a=await (0,j.H)("organization:read"),k=[],l=[],m=[],n=[],o=!1;try{let b=(0,i.y)(),[c,d,e,f]=await Promise.all([b`
        SELECT
          application.field_key,
          application.name,
          application.short_name,
          application.route,
          application.mandate,
          application.is_enabled,
          application.display_order,
          unit.name AS unit_name
        FROM v9.field_applications AS application
        LEFT JOIN v9.organization_units AS unit
          ON unit.id = application.unit_id
          AND unit.organization_id = application.organization_id
        WHERE application.organization_id = ${a.organizationId}
        ORDER BY application.display_order, application.name
      `,b`
        SELECT
          field_key,
          count(*)::int AS total_count,
          count(*) FILTER (WHERE status = 'planned')::int AS planned_count,
          count(*) FILTER (WHERE status = 'active')::int AS active_count,
          count(*) FILTER (WHERE status = 'completed')::int AS completed_count,
          count(*) FILTER (WHERE status = 'paused')::int AS paused_count
        FROM v9.field_programs
        WHERE organization_id = ${a.organizationId}
        GROUP BY field_key
      `,b`
        SELECT
          field_key,
          count(*) FILTER (WHERE status IN ('belum', 'proses'))::int AS open_task_count,
          count(*) FILTER (
            WHERE status IN ('belum', 'proses')
              AND due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
          )::int AS overdue_task_count
        FROM v9.field_tasks
        WHERE organization_id = ${a.organizationId}
        GROUP BY field_key
      `,b`
        SELECT
          field_key,
          count(*)::int AS activity_count
        FROM v9.field_activities
        WHERE organization_id = ${a.organizationId}
          AND status <> 'cancelled'
        GROUP BY field_key
      `]);k=(0,i._)(c),l=(0,i._)(d),m=(0,i._)(e),n=(0,i._)(f)}catch(a){o=!0,console.warn("[pengurus-fields] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let p=l.reduce((a,b)=>a+b.total_count,0),q=l.reduce((a,b)=>a+b.active_count,0),r=m.reduce((a,b)=>a+b.open_task_count,0),s=n.reduce((a,b)=>a+b.activity_count,0);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(g.K,{eyebrow:"Pengurus Harian",title:"Pandangan lintas bidang",description:"Ringkasan struktur bidang, program, tugas, dan kegiatan dari register organisasi.",actions:(0,b.jsx)(c.default,{href:"/app/pengurus/program",className:"sb-btn sb-btn-outline",children:"Program & rencana kerja"})}),o?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(g.m,{tone:"warning",title:"Data lintas bidang belum dapat dimuat",children:"Data bidang atau data operasional sedang tidak tersedia. Nilai contoh tidak ditampilkan."})}):null,(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(g.m,{tone:"info",title:"Anggaran dan serapan tidak dihitung di sini",children:"Kolom usulan anggaran pada program belum menjadi anggaran yang disahkan. Sistem belum memiliki dimensi program/sumber dana pada jurnal, sehingga lintas bidang tidak menampilkan persentase serapan atau sisa anggaran yang tidak dapat dibuktikan."})}),k.length?(0,b.jsx)("div",{id:"daftar-bidang",className:"mt-5 grid gap-4 lg:grid-cols-2",children:k.map(a=>{let i=f.L.find(b=>b.slug===a.field_key),j=l.find(b=>b.field_key===a.field_key),k=m.find(b=>b.field_key===a.field_key),o=n.find(b=>b.field_key===a.field_key);return(0,b.jsxs)(g.N,{children:[(0,b.jsxs)("div",{className:"flex items-start justify-between gap-3 border-b border-line px-4 py-3",children:[(0,b.jsxs)("div",{className:"flex min-w-0 items-start gap-3",children:[i?(0,b.jsx)(h.w,{icon:i.icon,accent:i.accent}):(0,b.jsx)("span",{className:"grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-paper text-muted2",children:(0,b.jsx)(e.f,{size:17})}),(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[13px] font-semibold text-ink",children:a.short_name}),(0,b.jsx)("div",{className:"mt-0.5 text-[10px] text-muted2",children:a.unit_name??a.name}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-1.5",children:[(0,b.jsx)(g.t,{tone:a.is_enabled?"success":"warning",children:a.is_enabled?"Aplikasi aktif":"Belum diaktifkan"}),(0,b.jsx)(g.t,{tone:"neutral",children:a.field_key})]})]})]}),(0,b.jsxs)(c.default,{href:a.route,className:"sb-btn sb-btn-outline !h-8 shrink-0 !px-2.5 text-[10.5px]",children:["Buka ",(0,b.jsx)(d.f,{size:12})]})]}),(0,b.jsxs)("div",{className:"px-4 py-3",children:[a.mandate?(0,b.jsx)("p",{className:"text-[11px] leading-relaxed text-muted",children:a.mandate}):(0,b.jsx)("p",{className:"text-[11px] italic text-muted2",children:"Mandat bidang belum dicatat."}),(0,b.jsxs)("div",{className:"mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-4",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10px] text-muted2",children:"Program"}),(0,b.jsx)("div",{className:"mt-0.5 text-[13px] font-semibold tabular-nums text-ink",children:j?.total_count??0}),(0,b.jsxs)("div",{className:"text-[9.5px] text-muted2",children:[j?.active_count??0," berjalan"]})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10px] text-muted2",children:"Direncanakan"}),(0,b.jsx)("div",{className:"mt-0.5 text-[13px] font-semibold tabular-nums text-ink",children:j?.planned_count??0}),(0,b.jsxs)("div",{className:"text-[9.5px] text-muted2",children:[j?.paused_count??0," ditunda"]})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10px] text-muted2",children:"Tugas terbuka"}),(0,b.jsx)("div",{className:"mt-0.5 text-[13px] font-semibold tabular-nums text-ink",children:k?.open_task_count??0}),(0,b.jsxs)("div",{className:"text-[9.5px] text-muted2",children:[k?.overdue_task_count??0," terlambat"]})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("div",{className:"text-[10px] text-muted2",children:"Kegiatan"}),(0,b.jsx)("div",{className:"mt-0.5 text-[13px] font-semibold tabular-nums text-ink",children:o?.activity_count??0}),(0,b.jsxs)("div",{className:"text-[9.5px] text-muted2",children:[j?.completed_count??0," program selesai"]})]})]})]})]},a.field_key)})}):o?null:(0,b.jsx)(g.N,{className:"mt-5 p-4",children:(0,b.jsx)(g.k,{title:"Belum ada bidang terdaftar",body:"Bidang akan muncul setelah dicatat pada data organisasi."})}),(0,b.jsx)(g.I,{title:"Ringkasan lintas bidang",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian per bidang ada pada daftar di atas.",items:[{label:"Bidang terdaftar",value:k.length,note:k.filter(a=>a.is_enabled).length+" aplikasi aktif",href:"#daftar-bidang",action:"Buka daftar bidang"},{label:"Program tercatat",value:p,note:q+" berstatus berjalan",href:"/app/pengurus/program",action:"Kelola program"},{label:"Tugas terbuka",value:r,note:m.reduce((a,b)=>a+b.overdue_task_count,0)+" melewati tenggat",href:"/app/pengurus/tugas",action:"Buka Tugas Pengurus"},{label:"Kegiatan tercatat",value:s,note:"Seluruh bidang · tidak termasuk batal",href:"#daftar-bidang",action:"Tinjau kegiatan per bidang"}]})]})}a.s(["default",0,k,"metadata",0,{title:"Lintas Bidang"}])},62058,function(a){a.n(a.i(82513))}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_bidang_page_tsx_0fpyn0niyt22w._.js.map