module.exports=[33918,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(1269);let e=(0,d.f)("circle-user-round",[["path",{d:"M18 20a6 6 0 0 0-12 0",key:"1qehca"}],["circle",{cx:"12",cy:"10",r:"4",key:"1h16sb"}],["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}]]),f=(0,d.f)("file-pen-line",[["path",{d:"m18 5-2.414-2.414A2 2 0 0 0 14.172 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2",key:"142zxg"}],["path",{d:"M21.378 12.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z",key:"2t3380"}],["path",{d:"M8 18h1",key:"13wk12"}]]);var g=a.i(58100),h=a.i(40446),i=a.i(61469),j=a.i(49529),k=a.i(72288),l=a.i(73589);let m={scheduled:"Terjadwal",completed:"Terlaksana",cancelled:"Dibatalkan"};function n(a){let b=new Date(`${a}T00:00:00`);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{dateStyle:"full",timeZone:"Asia/Jakarta"}).format(b)}async function o({searchParams:a}){let d=await (0,j.H)("secretariat:read"),p=(0,k._)(d,"secretariat:documents:write"),{meeting_id:q,result:r}=await a,s=(0,i.y)(),[t,u,v]=await Promise.all([s`
      SELECT
        meeting.id::text AS id,
        meeting.reference_no,
        meeting.title,
        meeting.meeting_date::text AS meeting_date,
        meeting.status,
        latest_minutes.id::text AS minutes_id,
        generated_document.id::text AS generated_document_id
      FROM v9.secretariat_meetings AS meeting
      LEFT JOIN LATERAL (
        SELECT minutes.id
        FROM v9.secretariat_minutes AS minutes
        WHERE minutes.meeting_id = meeting.id
        ORDER BY minutes.revision_no DESC
        LIMIT 1
      ) AS latest_minutes ON true
      LEFT JOIN LATERAL (
        SELECT document.id
        FROM v9.secretariat_documents AS document
        WHERE document.organization_id = meeting.organization_id
          AND document.source_minutes_id = latest_minutes.id
          AND document.status <> 'arsip'
        ORDER BY document.created_at DESC
        LIMIT 1
      ) AS generated_document ON true
      WHERE meeting.organization_id = ${d.organizationId}
        AND meeting.status <> 'cancelled'
      ORDER BY meeting.meeting_date DESC, meeting.created_at DESC
      LIMIT 200
    `,s`
      SELECT
        membership.id::text AS id,
        person.full_name,
        membership.member_number,
        membership.position_title,
        membership.status
      FROM v9.memberships AS membership
      INNER JOIN v9.people AS person ON person.id = membership.person_id
      WHERE membership.organization_id = ${d.organizationId}
        AND membership.status IN ('pending', 'active')
      ORDER BY
        CASE membership.status WHEN 'active' THEN 1 ELSE 2 END,
        person.full_name
      LIMIT 500
    `,s`
      SELECT
        count(*) FILTER (WHERE attendance_status = 'hadir')::int AS present_count,
        count(*) FILTER (WHERE attendance_status = 'izin')::int AS excused_count,
        count(*) FILTER (WHERE attendance_status = 'sakit')::int AS sick_count,
        count(*) FILTER (WHERE attendance_status = 'alpa')::int AS absent_count
      FROM v9.secretariat_meeting_attendance AS attendance
      INNER JOIN v9.secretariat_meetings AS meeting ON meeting.id = attendance.meeting_id
      WHERE meeting.organization_id = ${d.organizationId}
    `]),w=(0,i._)(t),x=(0,i._)(u),y=w.find(a=>a.id===q)??w.find(a=>"completed"===a.status)??w[0]??null,z=(0,i._)(v)[0]??{present_count:0,excused_count:0,sick_count:0,absent_count:0},A=[],B={present_count:0,excused_count:0,sick_count:0,absent_count:0};if(y){let[a,b]=await Promise.all([s`
        SELECT
          id::text AS id,
          membership_id::text AS membership_id,
          display_name,
          role_label,
          attendance_status,
          attendance_note,
          signature_recorded
        FROM v9.secretariat_meeting_attendance
        WHERE meeting_id = ${y.id}
        ORDER BY
          CASE attendance_status
            WHEN 'hadir' THEN 1
            WHEN 'izin' THEN 2
            WHEN 'sakit' THEN 3
            ELSE 4
          END,
          display_name
        LIMIT 500
      `,s`
        SELECT
          count(*) FILTER (WHERE attendance_status = 'hadir')::int AS present_count,
          count(*) FILTER (WHERE attendance_status = 'izin')::int AS excused_count,
          count(*) FILTER (WHERE attendance_status = 'sakit')::int AS sick_count,
          count(*) FILTER (WHERE attendance_status = 'alpa')::int AS absent_count
        FROM v9.secretariat_meeting_attendance
        WHERE meeting_id = ${y.id}
      `]);A=(0,i._)(a),B=(0,i._)(b)[0]??B}let C={saved:{tone:"success",text:"Daftar hadir berhasil disimpan atau diperbarui."},invalid:{tone:"danger",text:"Data kehadiran tidak valid. Periksa peserta dan status yang dipilih."},stale:{tone:"warning",text:"Rapat atau peserta tidak ditemukan, atau rapat sudah dibatalkan."},error:{tone:"danger",text:"Kehadiran belum dapat disimpan. Periksa koneksi dan coba kembali."}};return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(h.K,{eyebrow:"Sekretariat",title:"Daftar hadir rapat",description:"Rekap kehadiran tersimpan bersama rapat dan dapat dihubungkan ke anggota pada Buku Induk atau dicatat sebagai tamu.",actions:(0,b.jsx)(c.default,{href:"/app/sekretariat/notulen",className:"sb-btn sb-btn-outline",children:"Notulen"})}),r&&C[r]?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(h.m,{tone:C[r].tone,title:"Pembaruan daftar hadir",children:C[r].text})}):null,(0,b.jsxs)("div",{id:"daftar-hadir",className:"mt-5 grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)]",children:[(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Pilih rapat",subtitle:`${w.length} rapat tersedia`}),w.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:w.map(a=>(0,b.jsxs)(c.default,{href:`/app/sekretariat/presensi?meeting_id=${a.id}`,className:`block px-4 py-3 hover:bg-paper ${y?.id===a.id?"bg-paper":""}`,children:[(0,b.jsx)("div",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-semibold text-ink",children:a.title}),(0,b.jsx)("div",{className:"mt-1 text-[10.5px] text-muted",children:n(a.meeting_date)}),(0,b.jsx)("div",{className:"mt-2",children:(0,b.jsx)(h.t,{tone:"completed"===a.status?"success":"info",children:m[a.status]})})]},a.id))}):(0,b.jsxs)("div",{className:"px-4 py-8",children:[(0,b.jsx)(h.k,{title:"Belum ada rapat",body:"Buat agenda rapat sebelum mencatat kehadiran."}),(0,b.jsx)("div",{className:"mt-3 text-center",children:(0,b.jsx)(c.default,{href:"/app/sekretariat/rapat",className:"text-[11px] font-semibold text-primary-700",children:"Buka Rapat & Undangan"})})]})]}),y?(0,b.jsxs)("div",{className:"space-y-4",children:[(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:y.title,subtitle:`${y.reference_no} \xb7 ${n(y.meeting_date)}`,action:(0,b.jsx)(h.t,{tone:"completed"===y.status?"success":"info",children:m[y.status]})}),(0,b.jsxs)("div",{className:"grid grid-cols-2 gap-2 p-3 sm:grid-cols-4",children:[(0,b.jsxs)("div",{className:"rounded-[9px] bg-[var(--sb-success-bg)] px-3 py-2",children:[(0,b.jsx)("div",{className:"text-[10px] text-[#4b673b]",children:"Hadir"}),(0,b.jsx)("div",{className:"text-[20px] font-bold tabular-nums text-[#38571a]",children:B.present_count})]}),(0,b.jsxs)("div",{className:"rounded-[9px] bg-[var(--sb-surface-2)] px-3 py-2",children:[(0,b.jsx)("div",{className:"text-[10px] text-[var(--sb-muted)]",children:"Izin"}),(0,b.jsx)("div",{className:"text-[20px] font-bold tabular-nums text-[#3d5a70]",children:B.excused_count})]}),(0,b.jsxs)("div",{className:"rounded-[9px] bg-[var(--sb-accent-50)] px-3 py-2",children:[(0,b.jsx)("div",{className:"text-[10px] text-[#856020]",children:"Sakit"}),(0,b.jsx)("div",{className:"text-[20px] font-bold tabular-nums text-[var(--sb-accent-700)]",children:B.sick_count})]}),(0,b.jsxs)("div",{className:"rounded-[9px] bg-paper px-3 py-2",children:[(0,b.jsx)("div",{className:"text-[10px] text-muted",children:"Tanpa keterangan"}),(0,b.jsx)("div",{className:"text-[20px] font-bold tabular-nums text-ink",children:B.absent_count})]})]}),(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-[10.5px] text-muted2",children:[(0,b.jsxs)("span",{className:"inline-flex items-center gap-1.5",children:[(0,b.jsx)(g.f,{size:12}),A.length," orang tercatat"]}),(0,b.jsx)(c.default,{href:`/app/sekretariat/notulen?meeting_id=${y.id}`,className:"font-semibold text-primary-700",children:"Buka notulen"}),p&&y.minutes_id?(0,b.jsx)(c.default,{href:"/app/sekretariat/template/TPL-NOT?source_minutes_id="+y.minutes_id,className:"font-semibold text-primary-700",children:y.generated_document_id?"Buka naskah notulen":"Susun notulen dari presensi"}):null]})]}),(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Tambah peserta / perbarui kehadiran",subtitle:"Pilih anggota dari Buku Induk atau masukkan tamu non-anggota."}),(0,b.jsxs)("form",{action:l.M,className:"grid gap-3 p-4 sm:grid-cols-2",children:[(0,b.jsx)("input",{type:"hidden",name:"meeting_id",value:y.id}),(0,b.jsxs)("div",{className:"sm:col-span-2",children:[(0,b.jsx)("label",{htmlFor:"attendance-member",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:"Anggota terdaftar"}),(0,b.jsxs)("select",{id:"attendance-member",name:"membership_id",className:"sb-input",defaultValue:"",children:[(0,b.jsx)("option",{value:"",children:"Tamu / bukan anggota terdaftar"}),x.map(a=>(0,b.jsxs)("option",{value:a.id,children:[a.full_name,a.member_number?` \xb7 ${a.member_number}`:"","pending"===a.status?" · menunggu verifikasi":""]},a.id))]})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"attendance-guest",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:"Nama tamu (jika bukan anggota)"}),(0,b.jsx)("input",{id:"attendance-guest",name:"guest_name",maxLength:160,className:"sb-input",placeholder:"Nama tamu"})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"attendance-role",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:"Jabatan / asal (opsional)"}),(0,b.jsx)("input",{id:"attendance-role",name:"guest_role",maxLength:160,className:"sb-input",placeholder:"Mis. PPL / Pemerintah Desa"})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"attendance-status",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:"Status kehadiran"}),(0,b.jsxs)("select",{id:"attendance-status",name:"attendance_status",className:"sb-input",defaultValue:"hadir",children:[(0,b.jsx)("option",{value:"hadir",children:"Hadir"}),(0,b.jsx)("option",{value:"izin",children:"Izin"}),(0,b.jsx)("option",{value:"sakit",children:"Sakit"}),(0,b.jsx)("option",{value:"alpa",children:"Tanpa keterangan"})]})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"attendance-note",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:"Catatan (opsional)"}),(0,b.jsx)("input",{id:"attendance-note",name:"attendance_note",maxLength:1e3,className:"sb-input",placeholder:"Catatan kehadiran"})]}),(0,b.jsxs)("label",{className:"flex items-center gap-2 text-[11px] text-ink2 sm:col-span-2",children:[(0,b.jsx)("input",{type:"checkbox",name:"signature_recorded",className:"h-4 w-4 accent-[var(--sb-primary-700)]"}),"Tanda tangan pada daftar hadir fisik telah diperiksa"]}),(0,b.jsx)("div",{className:"flex justify-end sm:col-span-2",children:(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary",children:"Simpan kehadiran"})})]})]}),(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Rekap peserta",subtitle:`${A.length} baris pada rapat ini`}),A.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:A.map((a,c)=>(0,b.jsxs)("article",{className:"grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]",children:[(0,b.jsxs)("div",{className:"flex min-w-0 items-start gap-2.5",children:[(0,b.jsx)("div",{className:"flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-paper text-[10px] font-semibold text-muted",children:c+1}),(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[12px] font-semibold text-ink",children:a.display_name}),a.role_label?(0,b.jsx)("div",{className:"mt-0.5 text-[10.5px] text-muted",children:a.role_label}):null,a.attendance_note?(0,b.jsx)("div",{className:"mt-1 text-[10.5px] text-muted2",children:a.attendance_note}):null,(0,b.jsxs)("div",{className:"mt-1 inline-flex items-center gap-1 text-[10px] text-muted2",children:[(0,b.jsx)(f,{size:10}),a.signature_recorded?"Tanda tangan fisik diperiksa":"Tanda tangan belum diverifikasi"]})]})]}),(0,b.jsxs)("form",{action:l.M,className:"flex flex-wrap items-center gap-2",children:[(0,b.jsx)("input",{type:"hidden",name:"meeting_id",value:y.id}),a.membership_id?(0,b.jsx)("input",{type:"hidden",name:"membership_id",value:a.membership_id}):(0,b.jsx)("input",{type:"hidden",name:"guest_name",value:a.display_name}),a.role_label?(0,b.jsx)("input",{type:"hidden",name:"guest_role",value:a.role_label}):null,a.attendance_note?(0,b.jsx)("input",{type:"hidden",name:"attendance_note",value:a.attendance_note}):null,(0,b.jsxs)("select",{name:"attendance_status",defaultValue:a.attendance_status,className:"sb-input !h-8 min-w-[142px] text-[10.5px]","aria-label":`Status kehadiran ${a.display_name}`,children:[(0,b.jsx)("option",{value:"hadir",children:"Hadir"}),(0,b.jsx)("option",{value:"izin",children:"Izin"}),(0,b.jsx)("option",{value:"sakit",children:"Sakit"}),(0,b.jsx)("option",{value:"alpa",children:"Tanpa keterangan"})]}),(0,b.jsxs)("label",{className:"flex items-center gap-1 text-[9.5px] text-muted",children:[(0,b.jsx)("input",{type:"checkbox",name:"signature_recorded",defaultChecked:a.signature_recorded,className:"h-3.5 w-3.5 accent-[var(--sb-primary-700)]"}),"Tanda tangan"]}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-outline !h-8 !px-2.5 text-[10px]",children:"Perbarui"})]})]},a.id))}):(0,b.jsxs)("div",{className:"px-5 py-10 text-center",children:[(0,b.jsx)(e,{size:26,className:"mx-auto text-muted2"}),(0,b.jsx)("h3",{className:"mt-2 text-[13px] font-semibold text-ink",children:"Belum ada peserta tercatat"}),(0,b.jsx)("p",{className:"mt-1 text-[11.5px] text-muted",children:"Tambahkan anggota atau tamu melalui formulir di atas."})]})]})]}):null]}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsx)(h.m,{tone:"info",title:"Keterkaitan dengan notulen",children:"Rekap kehadiran merupakan catatan pendamping rapat dan dapat digunakan saat menyusun notulen. Tanda tangan fisik hanya dicatat status pemeriksaannya; sistem ini tidak mengklaim sebagai tanda tangan elektronik."})}),(0,b.jsx)(h.I,{title:"Ringkasan kehadiran",subtitle:"Angka ringkas dengan arah tindak lanjut — catat kehadiran dari daftar di atas.",items:[{label:"Total hadir",value:z.present_count,note:"Seluruh rapat organisasi",href:"#daftar-hadir",action:"Buka daftar hadir"},{label:"Izin",value:z.excused_count,note:"Seluruh rapat organisasi",href:"#daftar-hadir",action:"Periksa izin"},{label:"Sakit",value:z.sick_count,note:"Seluruh rapat organisasi",href:"#daftar-hadir",action:"Periksa sakit"},{label:"Tanpa keterangan",value:z.absent_count,note:"Seluruh rapat organisasi",href:"#daftar-hadir",action:"Tindak lanjuti absen"}]})]})}a.s(["default",0,o,"metadata",0,{title:"Daftar Hadir"}],33918)},7739,function(a){a.n(a.i(33918))}];

//# sourceMappingURL=src_app_app_%28area%29_sekretariat_presensi_page_tsx_16yn_10gieu69._.js.map