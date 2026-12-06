module.exports=[81582,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(88729),e=a.i(98888),f=a.i(58100),g=a.i(40446),h=a.i(61469),i=a.i(49529),j=a.i(43116);let k={pengurus:"Rapat pengurus",bidang:"Rapat bidang",anggota:"Rapat anggota"};async function l(){let a=await (0,i.H)("secretariat:read"),l=(0,h.y)(),m=await l`
    SELECT
      meeting.id::text AS id,
      meeting.reference_no,
      meeting.title,
      meeting.meeting_type,
      meeting.meeting_date::text AS meeting_date,
      meeting.time_label,
      meeting.location,
      unit.name AS unit_name,
      meeting.open_to_public,
      COALESCE(attendance.count, 0)::int AS attendance_count
    FROM v9.secretariat_meetings AS meeting
    LEFT JOIN v9.organization_units AS unit
      ON unit.id = meeting.unit_id
      AND unit.organization_id = meeting.organization_id
    LEFT JOIN LATERAL (
      SELECT count(*) AS count
      FROM v9.secretariat_meeting_attendance AS attendee
      WHERE attendee.meeting_id = meeting.id
        AND attendee.attendance_status = 'hadir'
    ) AS attendance ON true
    WHERE meeting.organization_id = ${a.organizationId}
      AND meeting.status = 'scheduled'
      AND meeting.meeting_date >= current_date
    ORDER BY meeting.meeting_date, meeting.created_at
    LIMIT 200
  `,n=(0,h._)(m),o=n.filter(a=>a.open_to_public).length,p=n[0]?.meeting_date,q=new Map;for(let a of n)q.set(a.meeting_date,[...q.get(a.meeting_date)??[],a]);let r=[...q.keys()];return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(g.K,{eyebrow:"Sekretariat",title:"Agenda organisasi",description:"Kalender kegiatan dan rapat yang telah dijadwalkan. Agenda bersumber dari catatan operasional organisasi, bukan data contoh.",actions:(0,b.jsx)(c.default,{href:"/app/sekretariat/rapat",className:"sb-btn sb-btn-outline",children:"Kelola rapat"})}),p?(0,b.jsxs)("div",{className:"mt-4 flex items-center gap-2 rounded-[10px] border border-line bg-paper px-4 py-3 text-[11.5px] text-muted",children:[(0,b.jsx)(d.f,{size:14}),"Agenda berikutnya: ",(0,b.jsx)("strong",{className:"font-semibold text-ink",children:(0,j.V)(p)})]}):null,(0,b.jsx)("div",{id:"daftar-agenda",className:"mt-5 space-y-4",children:r.length?r.map(a=>{let d=q.get(a)??[];return(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:(0,j.V)(a),subtitle:`${d.length} agenda \xb7 ${(0,j.q)(a)}`}),(0,b.jsx)("div",{className:"divide-y divide-line",children:d.map(a=>(0,b.jsxs)("article",{className:"flex flex-wrap items-center justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no}),(0,b.jsx)("h2",{className:"mt-1 text-[12.5px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted",children:[a.time_label?(0,b.jsx)("span",{children:a.time_label}):null,a.location?(0,b.jsxs)("span",{className:"inline-flex items-center gap-1",children:[(0,b.jsx)(e.f,{size:10}),a.location]}):null,(0,b.jsxs)("span",{className:"inline-flex items-center gap-1",children:[(0,b.jsx)(f.f,{size:10}),a.attendance_count," hadir tercatat"]})]})]}),(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-1.5",children:[(0,b.jsx)(g.t,{tone:"neutral",children:k[a.meeting_type]}),a.unit_name?(0,b.jsx)(g.t,{tone:"neutral",children:a.unit_name}):null,a.open_to_public?(0,b.jsx)(g.t,{tone:"info",children:"Publik"}):null,(0,b.jsx)(c.default,{href:"/app/sekretariat/rapat",className:"ml-1 text-[10.5px] font-semibold text-primary-700",children:"Detail"})]})]},a.id))})]},a)}):(0,b.jsx)(g.N,{children:(0,b.jsx)("div",{className:"px-5 py-12",children:(0,b.jsx)(g.k,{title:"Belum ada agenda mendatang",body:"Agenda yang dibuat Sekretariat akan tampil di sini setelah tersimpan."})})})}),(0,b.jsx)(g.I,{title:"Ringkasan agenda Sekretariat",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian agenda ada pada daftar di atas.",items:[{label:"Agenda mendatang",value:n.length,note:"Rapat terjadwal",href:"#daftar-agenda",action:"Buka daftar agenda"},{label:"Agenda publik",value:o,note:"Diizinkan untuk umum",href:"#daftar-agenda",action:"Tinjau agenda publik"},{label:"Kehadiran tercatat",value:n.reduce((a,b)=>a+b.attendance_count,0),note:"Jumlah hadir pada agenda",href:"/app/sekretariat/presensi",action:"Buka daftar hadir"}]})]})}a.s(["default",0,l,"metadata",0,{title:"Agenda Organisasi"}])},77210,function(a){a.n(a.i(81582))}];

//# sourceMappingURL=src_app_app_%28area%29_sekretariat_agenda_page_tsx_0repisno3hssp._.js.map