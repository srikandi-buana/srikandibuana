module.exports=[41168,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(83627),f=a.i(40446),g=a.i(61469),h=a.i(49529),i=a.i(43116);function j(a){if(!a||!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}let k={pengurus:"Rapat pengurus",bidang:"Rapat bidang",anggota:"Rapat anggota"};async function l({searchParams:a}){let m,n=await (0,h.H)("secretariat:read"),o=await a,p=(m=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date).map(a=>[a.type,a.value]))).year+"-"+m.month+"-"+m.day,q=p.slice(0,7)+"-01",r=o?.start,s=o?.end,t=j(r)?r:q,u=j(s)?s:p,v=t<=u,w=[],x=[],y=[],z=null,A=!1;if(v)try{let a=(0,g.y)(),[b,c,d,e]=await Promise.all([a`
          SELECT
            direction,
            count(*)::int AS total_count,
            count(*) FILTER (WHERE status = 'baru')::int AS new_count,
            count(*) FILTER (WHERE status = 'diproses')::int AS processing_count,
            count(*) FILTER (WHERE status = 'selesai')::int AS completed_count
          FROM v9.secretariat_letters
          WHERE organization_id = ${n.organizationId}
            AND letter_date BETWEEN ${t}::date AND ${u}::date
          GROUP BY direction
          ORDER BY direction
        `,a`
          SELECT
            category,
            count(*)::int AS total_count,
            count(*) FILTER (WHERE status = 'final')::int AS final_count,
            count(*) FILTER (WHERE status = 'draft')::int AS draft_count,
            count(*) FILTER (WHERE status = 'arsip')::int AS archived_count
          FROM v9.secretariat_documents
          WHERE organization_id = ${n.organizationId}
            AND document_date BETWEEN ${t}::date AND ${u}::date
          GROUP BY category
          ORDER BY category
        `,a`
          SELECT
            meeting.id::text AS id,
            meeting.reference_no,
            meeting.title,
            meeting.meeting_type,
            meeting.meeting_date::text AS meeting_date,
            meeting.status AS meeting_status,
            latest_minutes.status AS minutes_status,
            COALESCE(attendance.hadir_count, 0)::int AS attendance_count
          FROM v9.secretariat_meetings AS meeting
          LEFT JOIN LATERAL (
            SELECT minutes.status
            FROM v9.secretariat_minutes AS minutes
            WHERE minutes.meeting_id = meeting.id
            ORDER BY minutes.revision_no DESC
            LIMIT 1
          ) AS latest_minutes ON true
          LEFT JOIN LATERAL (
            SELECT count(*) FILTER (WHERE attendee.attendance_status = 'hadir') AS hadir_count
            FROM v9.secretariat_meeting_attendance AS attendee
            WHERE attendee.meeting_id = meeting.id
          ) AS attendance ON true
          WHERE meeting.organization_id = ${n.organizationId}
            AND meeting.meeting_date BETWEEN ${t}::date AND ${u}::date
          ORDER BY meeting.meeting_date DESC, meeting.created_at DESC
          LIMIT 200
        `,a`
          SELECT
            count(*) FILTER (
              WHERE membership.status = 'active'
                AND person.status = 'active'
                AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
                AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            )::int AS active_count,
            count(*) FILTER (WHERE membership.status = 'pending')::int AS pending_count,
            count(*) FILTER (WHERE membership.status = 'inactive')::int AS inactive_count,
            count(*) FILTER (WHERE membership.status = 'left')::int AS left_count
          FROM v9.memberships AS membership
          LEFT JOIN v9.people AS person
            ON person.id = membership.person_id
          WHERE membership.organization_id = ${n.organizationId}
        `]);w=(0,g._)(b),x=(0,g._)(c),y=(0,g._)(d),z=(0,g._)(e)[0]??null}catch(a){A=!0,console.warn("[secretariat-reports] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let B=w.reduce((a,b)=>a+b.total_count,0),C=w.reduce((a,b)=>a+b.completed_count,0),D=x.reduce((a,b)=>a+b.total_count,0),E=x.reduce((a,b)=>a+b.final_count,0),F=y.filter(a=>"final"===a.minutes_status).length,G=w.find(a=>"masuk"===a.direction),H=w.find(a=>"keluar"===a.direction),I=z?[{label:"Aktif",count:z.active_count,tone:"success"},{label:"Menunggu",count:z.pending_count,tone:"warning"},{label:"Nonaktif",count:z.inactive_count,tone:"neutral"},{label:"Keluar",count:z.left_count,tone:"neutral"}]:[];return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(f.K,{eyebrow:"Sekretariat",title:"Laporan kesekretariatan",description:"Rekap surat, arsip, rapat, dokumentasi keputusan, dan keanggotaan dari register organisasi.",actions:(0,b.jsxs)(c.default,{href:"/app/pengurus/laporan",className:"sb-btn sb-btn-outline",children:["Laporan organisasi ",(0,b.jsx)(d.f,{size:13})]})}),(0,b.jsxs)(f.N,{className:"mb-4 p-4",children:[(0,b.jsxs)("form",{method:"get",className:"flex flex-wrap items-end gap-3",children:[(0,b.jsxs)("div",{className:"min-w-[160px] flex-1",children:[(0,b.jsx)("label",{htmlFor:"report-start",className:"mb-1 block text-[10.5px] font-semibold text-muted",children:"Tanggal awal"}),(0,b.jsx)("input",{id:"report-start",name:"start",type:"date",defaultValue:t,className:"sb-input"})]}),(0,b.jsxs)("div",{className:"min-w-[160px] flex-1",children:[(0,b.jsx)("label",{htmlFor:"report-end",className:"mb-1 block text-[10.5px] font-semibold text-muted",children:"Tanggal akhir"}),(0,b.jsx)("input",{id:"report-end",name:"end",type:"date",defaultValue:u,className:"sb-input"})]}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-10",children:"Terapkan periode"}),(0,b.jsx)(c.default,{href:"/app/sekretariat/laporan",className:"sb-btn sb-btn-outline !h-10",children:"Periode berjalan"})]}),(0,b.jsxs)("div",{className:"mt-2 text-[10.5px] text-muted2",children:["Periode ",(0,i.n)(t,"short")," sampai ",(0,i.n)(u,"short")," · Waktu Asia/Jakarta"]})]}),v?null:(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(f.m,{tone:"warning",title:"Rentang tanggal tidak valid",children:"Tanggal awal tidak boleh melewati tanggal akhir."})}),A?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(f.m,{tone:"warning",title:"Sumber laporan sekretariat belum dapat dimuat",children:"Koneksi ke register sekretariat atau buku induk sedang tidak tersedia. Nilai laporan disembunyikan sampai sumber data pulih."})}):null,v&&!A&&z?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(f.m,{tone:"info",title:"Dasar perhitungan",children:"Surat, arsip, dan rapat mengikuti tanggal pada masing-masing register dalam periode terpilih. Status keanggotaan menunjukkan posisi terkini, bukan jumlah anggota yang tercatat pada periode historis. Jumlah hadir berasal dari daftar presensi rapat yang disimpan."})}),(0,b.jsxs)("div",{id:"rekap-surat",className:"mt-5 grid gap-4 lg:grid-cols-2",children:[(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Rekap surat",subtitle:"Per arah dan status dalam periode"}),(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[520px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Arah"}),(0,b.jsx)("th",{className:"num",children:"Jumlah"}),(0,b.jsx)("th",{className:"num",children:"Baru"}),(0,b.jsx)("th",{className:"num",children:"Diproses"}),(0,b.jsx)("th",{className:"num",children:"Selesai"})]})}),(0,b.jsx)("tbody",{children:["masuk","keluar"].map(a=>{let c=w.find(b=>b.direction===a);return(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-medium text-ink",children:"masuk"===a?"Surat masuk":"Surat keluar"}),(0,b.jsx)("td",{className:"num",children:c?.total_count??0}),(0,b.jsx)("td",{className:"num",children:c?.new_count??0}),(0,b.jsx)("td",{className:"num",children:c?.processing_count??0}),(0,b.jsx)("td",{className:"num",children:c?.completed_count??0})]},a)})})]})})]}),(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Arsip per kategori",subtitle:"Status dokumen pada register organisasi"}),x.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[480px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Kategori"}),(0,b.jsx)("th",{className:"num",children:"Jumlah"}),(0,b.jsx)("th",{className:"num",children:"Final"}),(0,b.jsx)("th",{className:"num",children:"Draf"}),(0,b.jsx)("th",{className:"num",children:"Arsip"})]})}),(0,b.jsx)("tbody",{children:x.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-medium text-ink",children:a.category}),(0,b.jsx)("td",{className:"num",children:a.total_count}),(0,b.jsx)("td",{className:"num",children:a.final_count}),(0,b.jsx)("td",{className:"num",children:a.draft_count}),(0,b.jsx)("td",{className:"num",children:a.archived_count})]},a.category))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(f.k,{title:"Belum ada dokumen pada periode ini",body:"Dokumen akan muncul setelah diregistrasi pada modul Arsip."})})]})]}),(0,b.jsxs)("div",{className:"mt-5 grid gap-4 lg:grid-cols-2",children:[(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Rapat & notulen",subtitle:"Status dokumentasi dan presensi aktual"}),y.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:y.map(a=>(0,b.jsxs)("li",{className:"flex flex-wrap items-center justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex flex-wrap items-center gap-1.5",children:[(0,b.jsx)("span",{className:"font-mono text-[9.5px] text-muted2",children:a.reference_no}),(0,b.jsx)(f.t,{tone:"neutral",children:k[a.meeting_type]??a.meeting_type})]}),(0,b.jsx)("div",{className:"mt-1 text-[12px] font-semibold text-ink",children:a.title}),(0,b.jsxs)("div",{className:"text-[10.5px] text-muted2",children:[(0,i.n)(a.meeting_date,"short")," · ",a.attendance_count," hadir"]})]}),(0,b.jsx)(f.t,{tone:"final"===a.minutes_status?"success":"draft"===a.minutes_status?"warning":"neutral",children:"final"===a.minutes_status?"Notulen final":"draft"===a.minutes_status?"Notulen draf":"Belum ada notulen"})]},a.id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(f.k,{title:"Belum ada rapat pada periode ini",body:"Agenda rapat muncul setelah disimpan pada register Sekretariat."})})]}),(0,b.jsxs)(f.N,{children:[(0,b.jsx)(f.Y,{title:"Buku induk anggota",subtitle:"Status keanggotaan saat ini",action:(0,b.jsx)(e.f,{size:16,className:"text-muted2"})}),(0,b.jsx)("ul",{className:"divide-y divide-line",children:I.map(a=>(0,b.jsxs)("li",{className:"flex items-center justify-between gap-3 px-4 py-3",children:[(0,b.jsx)("span",{className:"text-[12px] font-medium text-ink",children:a.label}),(0,b.jsx)(f.t,{tone:a.tone,children:a.count})]},a.label))}),(0,b.jsx)("div",{className:"border-t border-line px-4 py-3",children:(0,b.jsxs)(c.default,{href:"/app/sekretariat/anggota",className:"text-[11px] font-semibold text-primary-700",children:["Buka Buku Induk ",(0,b.jsx)(d.f,{size:12,className:"inline"})]})})]})]}),(0,b.jsx)(f.I,{title:"Ringkasan laporan Sekretariat",subtitle:"Angka ringkas dengan arah tindak lanjut — rincian periode ada pada rekap di atas.",items:[{label:"Surat tercatat",value:B,note:(G?.total_count??0)+" masuk · "+(H?.total_count??0)+" keluar",href:"/app/sekretariat/surat",action:"Buka register surat"},{label:"Surat selesai",value:C,note:Math.max(0,B-C)+" belum selesai",href:"#rekap-surat",action:"Buka rekap surat"},{label:"Dokumen diarsip",value:D,note:E+" final",href:"/app/sekretariat/dokumen",action:"Buka register dokumen"},{label:"Rapat tercatat",value:y.length,note:F+" notulen final",href:"/app/sekretariat/rapat",action:"Buka daftar rapat"}]})]}):null,(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsx)(f.m,{tone:"info",title:"Batas laporan",children:"Laporan ini adalah rekap operasional dari register Sekretariat. Penetapan format laporan resmi, nomor pengesahan, tanda tangan, dan ekspor PDF/Excel menunggu keputusan organisasi."})})]})}a.s(["default",0,l,"metadata",0,{title:"Laporan Sekretariat"}])},2643,function(a){a.n(a.i(41168))}];

//# sourceMappingURL=src_app_app_%28area%29_sekretariat_laporan_page_tsx_16af1d9_pi15i._.js.map