module.exports=[42682,a=>{"use strict";var b=a.i(7997),c=a.i(95936);a.i(70396);var d=a.i(73727),e=a.i(13743),f=a.i(84674),g=a.i(81116),h=a.i(40446),i=a.i(71859),j=a.i(61469),k=a.i(49529),l=a.i(6980);async function m({params:a,searchParams:n}){let o,p=await (0,k.H)("secretariat:documents:write"),{code:q}=await a,r=await n,s=(0,l.c)(q);s||(0,d.notFound)();let t=(0,j.y)(),u=await t`
    SELECT legal_name, short_name, address, timezone
    FROM v9.organizations
    WHERE id = ${p.organizationId}
      AND status = 'active'
    LIMIT 1
  `,v=(0,j._)(u)[0];if(v||(0,d.redirect)("/app"),r?.document_id){/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(r.document_id)||(0,d.notFound)();let a=await t`
      SELECT
        document.id::text AS id,
        document.title,
        document.number,
        document.document_date::text AS document_date,
        document.owner_label,
        document.visibility,
        document.status,
        document.source_meeting_id::text AS source_meeting_id,
        document.source_minutes_id::text AS source_minutes_id,
        document.source_letter_id::text AS source_letter_id,
        document.source_field_activity_id::text AS source_field_activity_id,
        document.source_field_program_id::text AS source_field_program_id,
        document.source_field_key,
        generation.content_json,
        generation.revision_no
      FROM v9.secretariat_documents AS document
      INNER JOIN LATERAL (
        SELECT content_json, revision_no, template_code
        FROM v9.secretariat_document_generations
        WHERE document_id = document.id
        ORDER BY revision_no DESC
        LIMIT 1
      ) AS generation ON generation.template_code = ${s.code}
      WHERE document.id = ${r.document_id}
        AND document.organization_id = ${p.organizationId}
        AND document.status <> 'arsip'
        AND document.visibility <> 'publik'
      LIMIT 1
    `;(o=(0,j._)(a)[0])||(0,d.notFound)(),"terbatas"!==o.visibility||["super_admin","platform_admin","organization_admin","chair","secretary"].includes(p.roleKey)||(0,d.notFound)()}let w=[r?.source_meeting_id??"",r?.source_minutes_id??"",r?.source_letter_id??"",r?.source_field_activity_id??"",r?.source_field_program_id??""].filter(Boolean);(w.length>1||w.some(a=>!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)))&&(0,d.notFound)();let x=o?.source_meeting_id??r?.source_meeting_id??"",y=o?.source_minutes_id??r?.source_minutes_id??"",z=o?.source_letter_id??r?.source_letter_id??"",A=o?.source_field_activity_id??r?.source_field_activity_id??"",B=o?.source_field_program_id??r?.source_field_program_id??"",C=o?.source_field_key??"";([x,y,z,A,B].filter(Boolean).length>1||x&&"TPL-UND"!==s.code||y&&"TPL-NOT"!==s.code||z&&"TPL-KEL"!==s.code||(A||B)&&"TPL-LAP"!==s.code)&&(0,d.notFound)(),o&&(r?.source_meeting_id&&r.source_meeting_id!==o.source_meeting_id||r?.source_minutes_id&&r.source_minutes_id!==o.source_minutes_id||r?.source_letter_id&&r.source_letter_id!==o.source_letter_id||r?.source_field_activity_id&&r.source_field_activity_id!==o.source_field_activity_id||r?.source_field_program_id&&r.source_field_program_id!==o.source_field_program_id)&&(0,d.notFound)();let D=new Map,E="",F="",G="",H="",I="",J=null,K={hadir:"Hadir",izin:"Izin",sakit:"Sakit",alpa:"Tanpa keterangan"},L={open:"Terbuka",in_progress:"Berjalan",completed:"Selesai",cancelled:"Dibatalkan"};if(x){let a=await t`
      SELECT
        meeting.id::text AS id,
        meeting.reference_no,
        meeting.title,
        meeting.meeting_date::text AS meeting_date,
        meeting.time_label,
        meeting.location,
        meeting.description,
        linked.id::text AS document_id
      FROM v9.secretariat_meetings AS meeting
      LEFT JOIN LATERAL (
        SELECT document.id
        FROM v9.secretariat_documents AS document
        WHERE document.organization_id = meeting.organization_id
          AND document.source_meeting_id = meeting.id
          AND document.status <> 'arsip'
        ORDER BY document.created_at DESC
        LIMIT 1
      ) AS linked ON true
      WHERE meeting.id = ${x}
        AND meeting.organization_id = ${p.organizationId}
        AND meeting.status <> 'cancelled'
      LIMIT 1
    `,b=(0,j._)(a)[0];b||(0,d.notFound)(),J=b.document_id,E="Agenda rapat terhubung",b.reference_no,F=("Undangan Rapat — "+b.title).slice(0,300),D.set("perihal",("Undangan "+b.title).slice(0,240)),D.set("nama_agenda",b.title),D.set("hari_tanggal",b.meeting_date),D.set("waktu",b.time_label??""),D.set("tempat",b.location??""),D.set("agenda_pembahasan",b.description??"")}if(y){let a=await t`
      SELECT
        minutes.id::text AS minutes_id,
        minutes.revision_no,
        minutes.opening_notes,
        minutes.discussion_notes,
        minutes.closing_notes,
        minutes.prepared_by_label,
        meeting.id::text AS id,
        meeting.reference_no,
        meeting.title,
        meeting.meeting_date::text AS meeting_date,
        meeting.time_label,
        meeting.location,
        meeting.description,
        linked.id::text AS document_id
      FROM v9.secretariat_minutes AS minutes
      INNER JOIN v9.secretariat_meetings AS meeting ON meeting.id = minutes.meeting_id
      LEFT JOIN LATERAL (
        SELECT document.id
        FROM v9.secretariat_documents AS document
        WHERE document.organization_id = meeting.organization_id
          AND document.source_minutes_id = minutes.id
          AND document.status <> 'arsip'
        ORDER BY document.created_at DESC
        LIMIT 1
      ) AS linked ON true
      WHERE minutes.id = ${y}
        AND meeting.organization_id = ${p.organizationId}
        AND meeting.status <> 'cancelled'
      LIMIT 1
    `,b=(0,j._)(a)[0];b||(0,d.notFound)(),J=b.document_id,E="Notulen dan daftar hadir terhubung",b.reference_no,b.revision_no,F=("Notulen Rapat — "+b.title).slice(0,300),H=b.meeting_date,I=b.prepared_by_label??"",D.set("nama_rapat",b.title),D.set("tanggal_rapat",b.meeting_date),D.set("waktu_rapat",b.time_label??""),D.set("tempat_rapat",b.location??""),D.set("notulis",b.prepared_by_label??""),D.set("agenda",b.description??"");let[c,e]=await Promise.all([t`
        SELECT order_no, decision_text, responsible_label, due_date::text AS due_date, status
        FROM v9.secretariat_meeting_decisions
        WHERE minutes_id = ${b.minutes_id}
        ORDER BY order_no
      `,t`
        SELECT attendance.display_name, attendance.role_label,
          attendance.attendance_status, attendance.signature_recorded
        FROM v9.secretariat_meeting_attendance AS attendance
        INNER JOIN v9.secretariat_meetings AS meeting ON meeting.id = attendance.meeting_id
        WHERE meeting.id = ${b.id}
          AND meeting.organization_id = ${p.organizationId}
        ORDER BY
          CASE attendance.attendance_status
            WHEN 'hadir' THEN 1 WHEN 'izin' THEN 2 WHEN 'sakit' THEN 3 ELSE 4
          END,
          attendance.display_name
      `]),f=(0,j._)(c),g=(0,j._)(e),h=[b.opening_notes?"Pembukaan:\n"+b.opening_notes:"",b.discussion_notes?"Pokok pembahasan:\n"+b.discussion_notes:"",b.closing_notes?"Penutup:\n"+b.closing_notes:""].filter(Boolean).join("\n\n"),i=f.map(a=>a.order_no+". "+a.decision_text).join("\n"),k=f.filter(a=>a.responsible_label||a.due_date).map(a=>{let b=[a.responsible_label?"PIC: "+a.responsible_label:"",a.due_date?"Tenggat: "+a.due_date:"","Status: "+L[a.status]].filter(Boolean).join(" · ");return a.order_no+". "+a.decision_text+"\n   "+b}).join("\n"),l=g.map((a,b)=>{let c=a.role_label?" · "+a.role_label:"",d=a.signature_recorded?" · tanda tangan fisik diperiksa":"";return b+1+". "+a.display_name+" — "+K[a.attendance_status]+c+d}).join("\n");D.set("peserta",l),D.set("pembahasan",h),D.set("keputusan",i),D.set("tindak_lanjut",k)}if(z){let a=await t`
      SELECT
        letter.id::text AS id,
        letter.reference_no,
        letter.number,
        letter.subject,
        letter.counterpart,
        letter.letter_date::text AS letter_date,
        letter.assignee_label,
        linked.id::text AS document_id
      FROM v9.secretariat_letters AS letter
      LEFT JOIN LATERAL (
        SELECT document.id
        FROM v9.secretariat_documents AS document
        WHERE document.organization_id = letter.organization_id
          AND document.source_letter_id = letter.id
          AND document.status <> 'arsip'
        ORDER BY document.created_at DESC
        LIMIT 1
      ) AS linked ON true
      WHERE letter.id = ${z}
        AND letter.organization_id = ${p.organizationId}
        AND letter.direction = 'keluar'
      LIMIT 1
    `,b=(0,j._)(a)[0];b||(0,d.notFound)(),J=b.document_id,E="Register surat keluar terhubung",b.reference_no,F=b.subject,G=b.number??"",H=b.letter_date,I=b.assignee_label,D.set("tujuan",b.counterpart),D.set("perihal",b.subject)}let M={belum:"Belum mulai",proses:"Dikerjakan",selesai:"Selesai",dibatalkan:"Dibatalkan"},N={scheduled:"Terjadwal",in_progress:"Berjalan",completed:"Selesai",cancelled:"Dibatalkan"};if(A){let a=await t`
      SELECT activity.id::text AS id, activity.reference_no, activity.field_key,
        activity.title, activity.activity_date::text AS activity_date,
        activity.location, activity.description, activity.status,
        activity.responsible_label, program.title AS program_title,
        program.objective AS program_objective, field.short_name AS field_short_name,
        linked.id::text AS document_id
      FROM v9.field_activities AS activity
      INNER JOIN v9.field_applications AS field
        ON field.field_key = activity.field_key AND field.organization_id = activity.organization_id
      LEFT JOIN v9.field_programs AS program
        ON program.id = activity.program_id AND program.organization_id = activity.organization_id
        AND program.field_key = activity.field_key
      LEFT JOIN LATERAL (
        SELECT document.id FROM v9.secretariat_documents AS document
        WHERE document.organization_id = activity.organization_id
          AND document.source_field_activity_id = activity.id AND document.status <> 'arsip'
        ORDER BY document.created_at DESC LIMIT 1
      ) AS linked ON true
      WHERE activity.id = ${A}
        AND activity.organization_id = ${p.organizationId}
        AND activity.status IN ('in_progress', 'completed')
      LIMIT 1
    `,b=(0,j._)(a)[0];b||(0,d.notFound)(),C=b.field_key,J=b.document_id,E="Catatan kegiatan bidang terhubung",b.reference_no,F=("Laporan Kegiatan — "+b.title).slice(0,300),D.set("nama_kegiatan",b.title),D.set("program",b.program_title?b.field_short_name+" · "+b.program_title:b.field_short_name),D.set("periode_kegiatan",b.activity_date),D.set("tempat_kegiatan",b.location??""),D.set("tujuan",b.program_objective??""),D.set("catatan_agenda",b.description??""),D.set("kegiatan_tercatat",b.reference_no+" · "+b.title+" · "+b.activity_date+" · "+N[b.status]);let c=await t`
      SELECT task.reference_no, task.title, task.assignee_label,
        task.due_date::text AS due_date, task.status
      FROM v9.field_tasks AS task
      WHERE task.organization_id = ${p.organizationId}
        AND task.field_key = ${b.field_key}
        AND task.activity_id = ${b.id}
      ORDER BY task.due_date NULLS LAST, task.created_at
      LIMIT 100
    `,e=(0,j._)(c).map(a=>[a.reference_no,a.title,M[a.status],a.assignee_label?"PIC "+a.assignee_label:"",a.due_date?"Tenggat "+a.due_date:""].filter(Boolean).join(" · ")).join("\n").slice(0,2500);D.set("tindak_lanjut",e)}if(B){let a=await t`
      SELECT program.id::text AS id, program.reference_no, program.field_key,
        program.title, program.objective, program.period_start::text AS period_start,
        program.period_end::text AS period_end, program.status,
        field.short_name AS field_short_name, workplan.reference_no AS workplan_reference,
        workplan.title AS workplan_title, linked.id::text AS document_id
      FROM v9.field_programs AS program
      INNER JOIN v9.field_applications AS field
        ON field.field_key = program.field_key AND field.organization_id = program.organization_id
      LEFT JOIN v9.field_workplans AS workplan
        ON workplan.id = program.workplan_id AND workplan.organization_id = program.organization_id
        AND workplan.field_key = program.field_key
      LEFT JOIN LATERAL (
        SELECT document.id FROM v9.secretariat_documents AS document
        WHERE document.organization_id = program.organization_id
          AND document.source_field_program_id = program.id AND document.status <> 'arsip'
        ORDER BY document.created_at DESC LIMIT 1
      ) AS linked ON true
      WHERE program.id = ${B}
        AND program.organization_id = ${p.organizationId}
        AND program.status IN ('active', 'completed')
      LIMIT 1
    `,b=(0,j._)(a)[0];b||(0,d.notFound)(),C=b.field_key,J=b.document_id,E="Program bidang dan catatan pelaksanaan terhubung",b.reference_no,F=("Laporan Program — "+b.title).slice(0,300),D.set("nama_kegiatan",("Rekap Program: "+b.title).slice(0,240)),D.set("program",b.field_short_name),D.set("periode_kegiatan",b.period_start&&b.period_end?b.period_start+" s.d. "+b.period_end:b.period_start??b.period_end??""),D.set("tujuan",b.objective??"");let[c,e,f]=await Promise.all([t`
        SELECT reference_no, title, activity_date::text AS activity_date, status
        FROM v9.field_activities
        WHERE organization_id = ${p.organizationId}
          AND field_key = ${b.field_key} AND program_id = ${b.id}
        ORDER BY activity_date, created_at
        LIMIT 100
      `,t`
        SELECT indicator_label, target_value::text AS target_value,
          actual_value::text AS actual_value, unit_label, note
        FROM v9.field_program_indicators
        WHERE organization_id = ${p.organizationId}
          AND field_key = ${b.field_key} AND program_id = ${b.id}
        ORDER BY sort_order, created_at
        LIMIT 100
      `,t`
        SELECT task.reference_no, task.title, task.assignee_label,
          task.due_date::text AS due_date, task.status
        FROM v9.field_tasks AS task
        WHERE task.organization_id = ${p.organizationId}
          AND task.field_key = ${b.field_key} AND task.program_id = ${b.id}
        ORDER BY task.due_date NULLS LAST, task.created_at
        LIMIT 100
      `]),g=(0,j._)(c),h=(0,j._)(e),i=(0,j._)(f),k=g.map(a=>a.reference_no+" · "+a.title+" · "+a.activity_date+" · "+N[a.status]).join("\n").slice(0,5e3),l=h.map(a=>{let b=null===a.target_value?"target belum ditetapkan":"target "+a.target_value+(a.unit_label?" "+a.unit_label:""),c=null===a.actual_value?"realisasi belum dicatat":"realisasi "+a.actual_value+(a.unit_label?" "+a.unit_label:"");return a.indicator_label+" — "+b+"; "+c+(a.note?"; catatan: "+a.note:"")}).join("\n").slice(0,4e3),m=i.map(a=>[a.reference_no,a.title,M[a.status],a.assignee_label?"PIC "+a.assignee_label:"",a.due_date?"Tenggat "+a.due_date:""].filter(Boolean).join(" · ")).join("\n").slice(0,2500);D.set("kegiatan_tercatat",k),D.set("hasil",l),D.set("tindak_lanjut",m),D.set("tempat_kegiatan","")}if(o&&J&&o.id!==J&&(0,d.notFound)(),!o&&J){let a=x?"source_meeting_id="+x:y?"source_minutes_id="+y:z?"source_letter_id="+z:A?"source_field_activity_id="+A:"source_field_program_id="+B;(0,d.redirect)("/app/sekretariat/template/"+s.code+"?document_id="+J+"&"+a)}o&&(o.source_meeting_id!==(x||null)||o.source_minutes_id!==(y||null)||o.source_letter_id!==(z||null)||o.source_field_activity_id!==(A||null)||o.source_field_program_id!==(B||null)||o.source_field_key!==(C||null))&&(0,d.notFound)();let O=o?.content_json,P=new Map;for(let a of O?.groups??[])for(let b of a.fields)P.set(b.key,b.value);for(let[a,b]of D)P.has(a)||P.set(a,b);let Q=r?.result?({invalid:{tone:"danger",text:"Periksa kolom wajib, rencana penerima, cara penanganan, dan format tanggal."},duplicate:{tone:"danger",text:"Nomor resmi atau dokumen dari sumber ini sudah terdaftar, atau revisi berubah bersamaan. Periksa Register Dokumen sebelum membuat ulang."},"too-long":{tone:"warning",text:"Isi dokumen terlalu panjang. Ringkas keterangan sebelum disimpan."},error:{tone:"danger",text:"Dokumen belum berhasil disimpan. Tidak ada perubahan yang dinyatakan berhasil."},unavailable:{tone:"warning",text:"Register dokumen tidak tersedia atau catatan sudah berubah."},"source-invalid":{tone:"danger",text:"Sumber dokumen tidak ditemukan, tidak sesuai organisasi, atau tidak cocok dengan jenis template."}})[r.result]:void 0,R=o?.title??(F||("TPL-UND"===s.code?"Undangan Rapat":s.name)),S=o?.number??G,T=o?.document_date??(H||function(a){try{return new Intl.DateTimeFormat("en-CA",{timeZone:a,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date)}catch{return new Date().toISOString().slice(0,10)}}(v.timezone)),U=o?.owner_label??(I||p.name);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(h.K,{eyebrow:"Sekretariat · Generator",title:o?"Revisi isi dokumen":s.name,description:o?`Revisi ${o.revision_no} menjadi versi baru. Versi lama tetap tersimpan sebagai riwayat dan dokumen kembali ke draf untuk diperiksa.`:s.purpose,actions:(0,b.jsxs)(c.default,{href:"/app/sekretariat/template",className:"sb-btn sb-btn-outline",children:[(0,b.jsx)(e.f,{size:14})," Daftar template"]})}),Q?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(h.m,{tone:Q.tone,title:"Generator dokumen",children:Q.text})}):null,(0,b.jsxs)("div",{className:"mb-4 flex flex-wrap items-center gap-2",children:[(0,b.jsx)(h.t,{tone:"info",children:s.code}),(0,b.jsxs)(h.t,{tone:"neutral",children:["Kategori register: ",s.category]}),(0,b.jsx)(h.t,{tone:"neutral",children:o?`Dokumen ${o.revision_no} \xb7 ${"final"===o.status?"Final":"Draf"}`:"Nomor referensi dibuat oleh register"})]}),E?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(h.m,{tone:"info",title:E,children:"Data dimuat dari catatan operasional organisasi. Periksa uraian kegiatan dan realisasi indikator sebelum laporan disahkan. Jumlah peserta dan bukti kegiatan tidak diisi otomatis bila belum ada catatan terverifikasi."})}):null,(0,b.jsxs)(h.N,{children:[(0,b.jsx)(h.Y,{title:"Identitas dokumen",subtitle:"Nomor resmi tidak dibuat otomatis. Kosongkan jika belum ditetapkan oleh organisasi."}),(0,b.jsxs)("form",{action:i.C,className:"space-y-5 p-4",children:[(0,b.jsx)("input",{type:"hidden",name:"template_code",value:s.code}),o?(0,b.jsx)("input",{type:"hidden",name:"document_id",value:o.id}):null,x?(0,b.jsx)("input",{type:"hidden",name:"source_meeting_id",value:x}):null,y?(0,b.jsx)("input",{type:"hidden",name:"source_minutes_id",value:y}):null,z?(0,b.jsx)("input",{type:"hidden",name:"source_letter_id",value:z}):null,A?(0,b.jsx)("input",{type:"hidden",name:"source_field_activity_id",value:A}):null,B?(0,b.jsx)("input",{type:"hidden",name:"source_field_program_id",value:B}):null,(0,b.jsxs)("div",{className:"grid gap-3 sm:grid-cols-2",children:[(0,b.jsxs)("div",{className:"sm:col-span-2",children:[(0,b.jsxs)("label",{htmlFor:"generated-document-title",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:["Judul dokumen ",(0,b.jsx)("span",{className:"text-danger",children:"*"})]}),(0,b.jsx)("input",{id:"generated-document-title",name:"document_title",required:!0,minLength:3,maxLength:300,defaultValue:R,className:"sb-input",placeholder:"Masukkan judul dokumen"})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"generated-document-number",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:"Nomor resmi (opsional)"}),(0,b.jsx)("input",{id:"generated-document-number",name:"number",maxLength:100,defaultValue:S,className:"sb-input",placeholder:"Diisi sesuai keputusan penomoran"})]}),(0,b.jsxs)("div",{children:[(0,b.jsxs)("label",{htmlFor:"generated-document-date",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:["Tanggal dokumen ",(0,b.jsx)("span",{className:"text-danger",children:"*"})]}),(0,b.jsx)("input",{id:"generated-document-date",name:"document_date",type:"date",required:!0,defaultValue:T,className:"sb-input"})]}),(0,b.jsxs)("div",{children:[(0,b.jsxs)("label",{htmlFor:"generated-document-owner",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:["Penanggung jawab / penyusun ",(0,b.jsx)("span",{className:"text-danger",children:"*"})]}),(0,b.jsx)("input",{id:"generated-document-owner",name:"owner_label",required:!0,minLength:2,maxLength:160,defaultValue:U,className:"sb-input"})]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("label",{htmlFor:"generated-document-visibility",className:"mb-1 block text-[11.5px] font-semibold text-ink2",children:"Klasifikasi akses"}),(0,b.jsxs)("select",{id:"generated-document-visibility",name:"visibility",defaultValue:o?.visibility??"internal",className:"sb-input",children:[(0,b.jsx)("option",{value:"internal",children:"Internal organisasi"}),(0,b.jsx)("option",{value:"terbatas",children:"Terbatas untuk pengurus berwenang"})]})]})]}),(0,b.jsxs)("section",{className:"space-y-3 rounded-xl border border-line bg-paper p-4","aria-labelledby":"distribution-heading",children:[(0,b.jsx)("h2",{id:"distribution-heading",className:"text-sm font-semibold",children:"Tujuan hasil & rencana penyerahan"}),(0,b.jsx)("p",{className:"text-xs leading-relaxed text-muted",children:"Hasil disimpan sebagai draf di Register Dokumen, lalu dibuka pada halaman Isi & Cetak. Generator tidak mengirim email/WhatsApp dan tidak memberi akun penerima akses otomatis."}),(0,b.jsxs)("label",{className:"block text-sm",htmlFor:"distribution-recipients",children:["Penerima untuk pemeriksaan / penyerahan ",(0,b.jsx)("span",{className:"text-danger",children:"*"})]}),(0,b.jsx)("textarea",{id:"distribution-recipients",name:"distribution_recipients",required:!0,minLength:3,maxLength:1500,rows:3,defaultValue:o?.content_json.distribution?.recipients??P.get("penerima")??P.get("tujuan")??"",placeholder:"Nama/jabatan/instansi yang dituju; satu penerima per baris. Ini rencana distribusi, bukan pemberian izin akses.",className:"sb-input !h-auto py-2"}),(0,b.jsx)("label",{className:"block text-sm",htmlFor:"distribution-channel",children:"Cara penanganan hasil"}),(0,b.jsxs)("select",{id:"distribution-channel",name:"distribution_channel",defaultValue:o?.content_json.distribution?.channel??"internal_review",className:"sb-input",children:[(0,b.jsx)("option",{value:"internal_review",children:"Pemeriksaan internal — belum untuk dikirim"}),(0,b.jsx)("option",{value:"manual",children:"Penyerahan manual setelah diperiksa dan disahkan"})]}),(0,b.jsx)("label",{className:"block text-sm",htmlFor:"distribution-note",children:"Petunjuk penyerahan (opsional)"}),(0,b.jsx)("textarea",{id:"distribution-note",name:"distribution_note",maxLength:1500,rows:2,defaultValue:o?.content_json.distribution?.note??"",className:"sb-input !h-auto py-2"}),(0,b.jsx)("p",{className:"text-xs leading-relaxed text-muted",children:"Akses internal hanya untuk akun organisasi yang mempunyai izin Sekretariat. Klasifikasi terbatas menambahkan pembatasan role Ketua, Administrator Platform/Organisasi, atau Sekretaris. Anggota dan mitra tidak mendapat akses hanya karena namanya dicantumkan. Klasifikasi bukan bukti persetujuan penyerahan data kepada pihak luar."})]}),(0,b.jsxs)("div",{className:"border-t border-line pt-5",children:[(0,b.jsxs)("div",{className:"mb-4 flex items-start gap-2",children:[(0,b.jsx)(f.f,{size:17,className:"mt-0.5 text-primary-700"}),(0,b.jsxs)("div",{children:[(0,b.jsxs)("h2",{className:"text-[13px] font-semibold text-ink",children:["Isi ",s.name.toLowerCase()]}),(0,b.jsx)("p",{className:"mt-0.5 text-[10.5px] text-muted",children:"Isi setiap bagian berdasarkan keputusan, data, dan keterangan yang sudah diverifikasi."})]})]}),(0,b.jsx)("div",{className:"space-y-5",children:s.sections.map((a,c)=>(0,b.jsxs)("section",{children:[(0,b.jsxs)("h3",{className:"mb-3 border-b border-line pb-2 text-[11.5px] font-semibold uppercase tracking-wide text-ink2",children:[c+1,". ",a.title]}),(0,b.jsx)("div",{className:"grid gap-3 sm:grid-cols-2",children:a.fields.map(a=>{let c=s.fields.find(b=>b.key===a);if(!c)return null;let d=`generated-${s.code}-${c.key}`,e=P.get(c.key)??"";return(0,b.jsxs)("div",{className:"textarea"===c.type?"sm:col-span-2":"",children:[(0,b.jsxs)("label",{htmlFor:d,className:"mb-1 block text-[11px] font-semibold text-ink2",children:[c.label," ",c.required?(0,b.jsx)("span",{className:"text-danger",children:"*"}):(0,b.jsx)("span",{className:"font-normal text-muted2",children:"(opsional)"})]}),"textarea"===c.type?(0,b.jsx)("textarea",{id:d,name:`field_${c.key}`,required:c.required,maxLength:c.maxLength,rows:c.rows??3,defaultValue:e,placeholder:c.placeholder,className:"sb-input !h-auto resize-y py-2.5"}):(0,b.jsx)("input",{id:d,name:`field_${c.key}`,type:c.type,required:c.required,maxLength:"date"===c.type?void 0:c.maxLength,defaultValue:e,placeholder:c.placeholder,className:"sb-input"})]},c.key)})})]},a.title))})]}),(0,b.jsxs)("div",{className:"flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between",children:[(0,b.jsx)("p",{className:"text-[10.5px] leading-relaxed text-muted2",children:"Penyimpanan membuat draf pada Register Dokumen. Isi revisi sebelumnya tidak dihapus."}),(0,b.jsx)(g.GeneratorSubmitButton,{revision:!!o})]})]})]}),(0,b.jsx)("div",{className:"mt-4",children:(0,b.jsx)(h.m,{tone:"warning",title:"Pemeriksaan sebelum finalisasi",children:"Generator menggantikan penyusunan manual, tetapi menyimpan draf tidak berarti mengesahkan atau mengganti AD/ART. Setelah pemeriksaan, minta Ketua atau Sekretaris yang berwenang mengesahkan dari halaman cetak untuk menerbitkan QR verifikasi. Nama yang diisi di template bukan bukti tanda tangan. Pastikan isi, dasar keputusan, nomor resmi, tanggal, serta kewenangan penandatangan sudah diperiksa sebelum dokumen difinalkan."})})]})}a.s(["default",0,m,"metadata",0,{title:"Generator Dokumen Sekretariat"}])},72542,function(a){a.n(a.i(42682))}];

//# sourceMappingURL=src_app_app_%28area%29_sekretariat_template_%5Bcode%5D_page_tsx_1r-rnfe78ky_3._.js.map