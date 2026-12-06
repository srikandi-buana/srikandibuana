module.exports=[56239,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(88729),f=a.i(98888),g=a.i(40446),h=a.i(61469),i=a.i(49529),j=a.i(43116);let k={pengurus:"Rapat pengurus",bidang:"Rapat bidang",anggota:"Rapat anggota"},l={scheduled:"Terjadwal",completed:"Terlaksana",cancelled:"Dibatalkan"};async function m(){let a=await (0,i.H)("secretariat:read"),m=null,n=[],o=!1;try{let b=(0,h.y)(),[c,d]=await Promise.all([b`
        SELECT
          count(*)::int AS total_count,
          count(*) FILTER (WHERE meeting.status = 'scheduled')::int AS scheduled_count,
          count(*) FILTER (WHERE meeting.status = 'completed')::int AS completed_count,
          count(*) FILTER (WHERE latest_minutes.status = 'final')::int AS final_minutes_count,
          COALESCE(sum(attendance.hadir_count), 0)::int AS attendance_count
        FROM v9.secretariat_meetings AS meeting
        LEFT JOIN LATERAL (
          SELECT minutes.status
          FROM v9.secretariat_minutes AS minutes
          WHERE minutes.meeting_id = meeting.id
          ORDER BY minutes.revision_no DESC
          LIMIT 1
        ) AS latest_minutes ON true
        LEFT JOIN LATERAL (
          SELECT count(*) FILTER (WHERE attendee.attendance_status = 'hadir')::int AS hadir_count
          FROM v9.secretariat_meeting_attendance AS attendee
          WHERE attendee.meeting_id = meeting.id
        ) AS attendance ON true
        WHERE meeting.organization_id = ${a.organizationId}
          AND meeting.status <> 'cancelled'
      `,b`
        SELECT
          meeting.id::text AS id,
          meeting.reference_no,
          meeting.title,
          meeting.meeting_type,
          meeting.meeting_date::text AS meeting_date,
          meeting.time_label,
          meeting.location,
          meeting.status AS meeting_status,
          latest_minutes.status AS minutes_status,
          latest_minutes.revision_no AS minutes_revision,
          COALESCE(attendance.hadir_count, 0)::int AS attendance_count,
          COALESCE(attendance.total_count, 0)::int AS attendance_total
        FROM v9.secretariat_meetings AS meeting
        LEFT JOIN LATERAL (
          SELECT minutes.status, minutes.revision_no
          FROM v9.secretariat_minutes AS minutes
          WHERE minutes.meeting_id = meeting.id
          ORDER BY minutes.revision_no DESC
          LIMIT 1
        ) AS latest_minutes ON true
        LEFT JOIN LATERAL (
          SELECT
            count(*) FILTER (WHERE attendee.attendance_status = 'hadir')::int AS hadir_count,
            count(*)::int AS total_count
          FROM v9.secretariat_meeting_attendance AS attendee
          WHERE attendee.meeting_id = meeting.id
        ) AS attendance ON true
        WHERE meeting.organization_id = ${a.organizationId}
          AND meeting.status <> 'cancelled'
        ORDER BY
          CASE WHEN meeting.status = 'scheduled' THEN 0 ELSE 1 END,
          meeting.meeting_date DESC,
          meeting.created_at DESC
        LIMIT 200
      `]);m=(0,h._)(c)[0]??null,n=(0,h._)(d)}catch(a){o=!0,console.warn("[pengurus-meetings] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(g.K,{eyebrow:"Pengurus Harian",title:"Rapat & musyawarah",description:"Jadwal rapat, dokumentasi notulen, dan presensi yang tersimpan pada register Sekretariat.",actions:(0,b.jsxs)(c.default,{href:"/app/sekretariat/rapat",className:"sb-btn sb-btn-outline",children:["Kelola rapat ",(0,b.jsx)(d.f,{size:13})]})}),o?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(g.m,{tone:"warning",title:"Register rapat belum dapat dimuat",children:"Koneksi ke agenda dan dokumentasi Sekretariat sedang tidak tersedia. Rapat contoh tidak ditampilkan."})}):null,m?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(g.m,{tone:"info",title:"Notulen dan keputusan",children:"Halaman ini menampilkan status revisi notulen terakhir serta daftar presensi. Rincian keputusan, tindak lanjut, dan pengesahan hanya dapat dianggap resmi setelah dicatat dan difinalkan pada modul Notulen & Putusan."})}),(0,b.jsx)("div",{id:"register-rapat",children:(0,b.jsxs)(g.N,{className:"mt-5",children:[(0,b.jsx)(g.Y,{title:"Register rapat",subtitle:n.length+" rapat terbaru yang tersimpan",action:(0,b.jsx)(g.t,{tone:"neutral",children:"Sumber Sekretariat"})}),n.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:n.map(a=>(0,b.jsxs)("article",{className:"flex flex-wrap items-start justify-between gap-3 px-4 py-3.5",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-1.5",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] text-muted2",children:a.reference_no}),(0,b.jsx)(g.t,{tone:"completed"===a.meeting_status?"success":"info",children:l[a.meeting_status]??a.meeting_status}),(0,b.jsx)(g.t,{tone:"neutral",children:k[a.meeting_type]??a.meeting_type})]}),(0,b.jsx)("h2",{className:"mt-1.5 text-[13px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted2",children:[(0,b.jsxs)("span",{children:[(0,b.jsx)(e.f,{size:11,className:"mr-1 inline"}),(0,j.n)(a.meeting_date,"short")]}),a.time_label?(0,b.jsx)("span",{children:a.time_label}):null,a.location?(0,b.jsxs)("span",{children:[(0,b.jsx)(f.f,{size:11,className:"mr-1 inline"}),a.location]}):null]})]}),(0,b.jsxs)("div",{className:"flex shrink-0 flex-col items-end gap-1.5",children:[(0,b.jsx)(g.t,{tone:"final"===a.minutes_status?"success":"draft"===a.minutes_status?"warning":"neutral",children:"final"===a.minutes_status?"Notulen final · v"+a.minutes_revision:"draft"===a.minutes_status?"Notulen draf":"Belum ada notulen"}),(0,b.jsxs)("span",{className:"text-[10px] text-muted2",children:[a.attendance_count,"/",a.attendance_total," hadir"]})]})]},a.id))}):(0,b.jsx)("div",{className:"p-5",children:(0,b.jsx)(g.k,{title:"Belum ada rapat tercatat",body:"Jadwal dan hasil rapat akan tampil setelah disimpan pada register Sekretariat."})})]})}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsxs)(c.default,{href:"/app/sekretariat/notulen",className:"sb-btn sb-btn-outline !h-9",children:["Buka Notulen & Putusan ",(0,b.jsx)(d.f,{size:13})]})}),(0,b.jsx)(g.I,{title:"Ringkasan rapat",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian rapat ada pada register di atas.",items:[{label:"Rapat tercatat",value:m.total_count,note:"Tidak termasuk rapat batal",href:"#register-rapat",action:"Buka register rapat"},{label:"Terjadwal",value:m.scheduled_count,note:"Menunggu pelaksanaan",href:"#register-rapat",action:"Tinjau rapat terjadwal"},{label:"Terlaksana",value:m.completed_count,note:m.final_minutes_count+" notulen final",href:"/app/sekretariat/notulen",action:"Buka Notulen & Putusan"},{label:"Kehadiran tercatat",value:m.attendance_count,note:"Jumlah status hadir pada daftar presensi",href:"#register-rapat",action:"Periksa daftar presensi"}]})]}):null]})}a.s(["default",0,m,"metadata",0,{title:"Rapat Pengurus"}])},20812,function(a){a.n(a.i(56239))}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_rapat_page_tsx_0tc7eb084y2mv._.js.map