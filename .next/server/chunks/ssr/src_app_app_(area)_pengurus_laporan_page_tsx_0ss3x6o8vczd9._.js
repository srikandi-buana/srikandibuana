module.exports=[54728,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(92737),e=a.i(40446),f=a.i(44554),g=a.i(61469),h=a.i(49529),i=a.i(72288),j=a.i(43116);function k(a){if(!a||!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function l(a){let b=Number(a);return new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(Number.isFinite(b)?b:0)+" kg"}async function m({searchParams:a}){let n,o=await (0,h.H)("organization:read"),p=(0,i._)(o,"finance:read"),q=await a,r=(n=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date).map(a=>[a.type,a.value]))).year+"-"+n.month+"-"+n.day,s=q?.start,t=q?.end,u=k(s)?s:r.slice(0,4)+"-01-01",v=k(t)?t:r,w=u<=v,x=null,y=[],z=[],A=null,B=!1;if(w)try{let a=(0,g.y)(),[b,c,d]=await Promise.all([a`
          SELECT
            (
              SELECT count(*)::int
              FROM v9.memberships AS membership
              INNER JOIN v9.people AS person
                ON person.id = membership.person_id
                AND person.status = 'active'
              WHERE membership.organization_id = ${o.organizationId}
                AND membership.status = 'active'
                AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
                AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            ) AS active_members,
            (
              SELECT count(*)::int
              FROM v9.membership_interests AS interest
              WHERE interest.organization_id = ${o.organizationId}
                AND interest.status IN ('submitted', 'under_review')
            ) AS pending_member_interests,
            (
              SELECT count(*)::int
              FROM v9.agriculture_plots AS plot
              WHERE plot.organization_id = ${o.organizationId}
                AND plot.status = 'active'
            ) AS active_plots,
            (
              SELECT COALESCE(sum(plot.area_ha), 0)::text
              FROM v9.agriculture_plots AS plot
              WHERE plot.organization_id = ${o.organizationId}
                AND plot.status = 'active'
            ) AS active_plot_area,
            (
              SELECT count(*)::int
              FROM v9.field_programs AS program
              WHERE program.organization_id = ${o.organizationId}
            ) AS total_programs,
            (
              SELECT count(*)::int
              FROM v9.field_programs AS program
              WHERE program.organization_id = ${o.organizationId}
                AND program.status = 'active'
            ) AS active_programs,
            (
              SELECT count(*)::int
              FROM v9.field_programs AS program
              WHERE program.organization_id = ${o.organizationId}
                AND program.status = 'completed'
            ) AS completed_programs,
            (
              SELECT count(*)::int
              FROM v9.field_activities AS activity
              WHERE activity.organization_id = ${o.organizationId}
                AND activity.activity_date BETWEEN ${u}::date AND ${v}::date
                AND activity.status <> 'cancelled'
            ) AS activities_period,
            (
              SELECT count(*)::int
              FROM v9.field_tasks AS task
              WHERE task.organization_id = ${o.organizationId}
                AND task.status IN ('belum', 'proses')
            ) AS open_tasks,
            (
              SELECT count(*)::int
              FROM v9.field_tasks AS task
              WHERE task.organization_id = ${o.organizationId}
                AND task.status IN ('belum', 'proses')
                AND task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
            ) AS overdue_tasks,
            (
              SELECT count(*)::int
              FROM v9.business_partners AS partner
              WHERE partner.organization_id = ${o.organizationId}
                AND partner.status = 'active'
            ) AS active_partners,
            (
              SELECT count(*)::int
              FROM v9.training_sessions AS session
              WHERE session.organization_id = ${o.organizationId}
                AND session.session_date BETWEEN ${u}::date AND ${v}::date
                AND session.status <> 'cancelled'
            ) AS training_sessions,
            (
              SELECT count(*)::int
              FROM v9.training_sessions AS session
              WHERE session.organization_id = ${o.organizationId}
                AND session.session_date BETWEEN ${u}::date AND ${v}::date
                AND session.status = 'completed'
            ) AS completed_training_sessions,
            (
              SELECT count(*)::int
              FROM v9.training_enrollments AS enrollment
              INNER JOIN v9.training_sessions AS session
                ON session.id = enrollment.session_id
                AND session.organization_id = enrollment.organization_id
              WHERE enrollment.organization_id = ${o.organizationId}
                AND session.session_date BETWEEN ${u}::date AND ${v}::date
                AND enrollment.attendance_status = 'hadir'
            ) AS training_attendance,
            (
              SELECT count(*)::int
              FROM v9.agriculture_harvests AS harvest
              WHERE harvest.organization_id = ${o.organizationId}
                AND harvest.harvest_date BETWEEN ${u}::date AND ${v}::date
            ) AS harvest_records,
            (
              SELECT COALESCE(sum(harvest.weight_kg), 0)::text
              FROM v9.agriculture_harvests AS harvest
              WHERE harvest.organization_id = ${o.organizationId}
                AND harvest.harvest_date BETWEEN ${u}::date AND ${v}::date
            ) AS harvest_weight_kg
        `,a`
          SELECT
            harvest.commodity,
            count(*)::int AS harvest_records,
            COALESCE(sum(harvest.weight_kg), 0)::text AS total_weight_kg,
            max(harvest.harvest_date)::text AS latest_harvest_date
          FROM v9.agriculture_harvests AS harvest
          WHERE harvest.organization_id = ${o.organizationId}
            AND harvest.harvest_date BETWEEN ${u}::date AND ${v}::date
          GROUP BY harvest.commodity
          ORDER BY sum(harvest.weight_kg) DESC, harvest.commodity
          LIMIT 30
        `,a`
          SELECT
            field_key,
            count(*)::int AS program_count,
            count(*) FILTER (WHERE status = 'active')::int AS active_count,
            count(*) FILTER (WHERE status = 'completed')::int AS completed_count,
            count(*) FILTER (WHERE status = 'planned')::int AS planned_count
          FROM v9.field_programs
          WHERE organization_id = ${o.organizationId}
          GROUP BY field_key
          ORDER BY field_key
        `]);if(x=(0,g._)(b)[0]??null,y=(0,g._)(c),z=(0,g._)(d),p){let b=await a`
          SELECT
            count(DISTINCT account.id)::int AS active_accounts,
            count(DISTINCT journal.id)::int AS posted_journals,
            COALESCE(sum(line.credit - line.debit) FILTER (
              WHERE account.account_type = 'pendapatan'
                AND journal.journal_date BETWEEN ${u}::date AND ${v}::date
            ), 0)::text AS revenue_total,
            COALESCE(sum(line.debit - line.credit) FILTER (
              WHERE account.account_type = 'beban'
                AND journal.journal_date BETWEEN ${u}::date AND ${v}::date
            ), 0)::text AS expense_total,
            COALESCE(sum(line.debit - line.credit) FILTER (
              WHERE account.account_code = '1-1000'
                AND journal.journal_date <= ${v}::date
            ), 0)::text AS cash_balance,
            COALESCE(sum(line.debit - line.credit) FILTER (
              WHERE account.account_code = '1-1100'
                AND journal.journal_date <= ${v}::date
            ), 0)::text AS bank_balance
          FROM v9.finance_accounts AS account
          LEFT JOIN v9.finance_journal_lines AS line
            ON line.account_id = account.id
            AND line.organization_id = account.organization_id
          LEFT JOIN v9.finance_journals AS journal
            ON journal.id = line.journal_id
            AND journal.organization_id = line.organization_id
            AND journal.status = 'posted'
            AND journal.journal_date <= ${v}::date
          WHERE account.organization_id = ${o.organizationId}
            AND account.status = 'active'
        `;A=(0,g._)(b)[0]??null}}catch(a){B=!0,console.warn("[pengurus-reports] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}let C=!!(A&&A.active_accounts>0);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(e.K,{eyebrow:"Pengurus Harian",title:"Laporan organisasi",description:"Ringkasan kegiatan, anggota, program, pertanian, kemitraan, pelatihan, dan keuangan dari catatan yang tersimpan.",actions:(0,b.jsx)(e.t,{tone:"info",children:"Sumber data organisasi"})}),(0,b.jsxs)(e.N,{className:"mb-4 p-4",children:[(0,b.jsxs)("form",{method:"get",className:"flex flex-wrap items-end gap-3",children:[(0,b.jsxs)("div",{className:"min-w-[160px] flex-1",children:[(0,b.jsx)("label",{htmlFor:"report-start",className:"mb-1 block text-[10.5px] font-semibold text-muted",children:"Tanggal awal"}),(0,b.jsx)("input",{id:"report-start",name:"start",type:"date",defaultValue:u,className:"sb-input"})]}),(0,b.jsxs)("div",{className:"min-w-[160px] flex-1",children:[(0,b.jsx)("label",{htmlFor:"report-end",className:"mb-1 block text-[10.5px] font-semibold text-muted",children:"Tanggal akhir"}),(0,b.jsx)("input",{id:"report-end",name:"end",type:"date",defaultValue:v,className:"sb-input"})]}),(0,b.jsx)("button",{type:"submit",className:"sb-btn sb-btn-primary !h-10",children:"Terapkan periode"}),(0,b.jsx)(c.default,{href:"/app/pengurus/laporan",className:"sb-btn sb-btn-outline !h-10",children:"Tahun berjalan"})]}),(0,b.jsxs)("div",{className:"mt-2 text-[10.5px] text-muted2",children:["Periode ",(0,j.n)(u,"short")," sampai ",(0,j.n)(v,"short")," · Waktu Asia/Jakarta"]})]}),w?null:(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(e.m,{tone:"warning",title:"Rentang tanggal tidak valid",children:"Tanggal awal tidak boleh melewati tanggal akhir. Silakan pilih ulang periode."})}),B?(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(e.m,{tone:"warning",title:"Sumber laporan belum dapat dimuat",children:"Satu atau lebih sumber data organisasi sedang tidak tersedia. Laporan tidak mengganti data yang gagal dimuat dengan angka contoh."})}):null,w&&!B&&x?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(e.m,{tone:"info",title:"Cakupan laporan",children:"Anggota, lahan, program, mitra, dan tugas menunjukkan posisi saat ini. Kegiatan, pelatihan, kehadiran pelatihan, dan panen mengikuti rentang tanggal di atas. Nilai usulan program bukan anggaran yang disahkan dan tidak dihitung sebagai realisasi."})}),(0,b.jsxs)("div",{className:"mt-5 grid items-start gap-4 xl:grid-cols-2",children:[(0,b.jsxs)(e.N,{children:[(0,b.jsx)(e.Y,{title:"Produksi panen per komoditas",subtitle:"Total berat hasil panen yang tersimpan dalam periode",action:(0,b.jsx)(e.t,{tone:"success",children:"Catatan lapangan"})}),y.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[560px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Komoditas"}),(0,b.jsx)("th",{className:"num",children:"Catatan"}),(0,b.jsx)("th",{className:"num",children:"Berat"}),(0,b.jsx)("th",{children:"Panen terakhir"})]})}),(0,b.jsx)("tbody",{children:y.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-medium text-ink",children:a.commodity}),(0,b.jsx)("td",{className:"num tabular-nums text-muted",children:a.harvest_records}),(0,b.jsx)("td",{className:"num font-semibold tabular-nums text-ink",children:l(a.total_weight_kg)}),(0,b.jsx)("td",{className:"text-muted",children:a.latest_harvest_date?(0,j.n)(a.latest_harvest_date,"short"):"—"})]},a.commodity))})]})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(e.k,{title:"Belum ada panen pada periode ini",body:"Hasil panen akan tercatat setelah dimasukkan melalui modul Pertanian."})})]}),(0,b.jsxs)(e.N,{children:[(0,b.jsx)(e.Y,{title:"Program per bidang",subtitle:"Status program yang terdaftar pada sistem"}),z.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:z.map(a=>{let e=f.L.find(b=>b.slug===a.field_key);return(0,b.jsxs)("div",{className:"flex flex-wrap items-center justify-between gap-3 px-4 py-3",children:[(0,b.jsxs)("div",{className:"min-w-0",children:[(0,b.jsx)("div",{className:"text-[12px] font-semibold text-ink",children:e?.shortName??a.field_key}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted2",children:[a.program_count," program · ",a.active_count," berjalan · ",a.completed_count," selesai · ",a.planned_count," direncanakan"]})]}),e?(0,b.jsxs)(c.default,{href:e.appHref,className:"text-[10.5px] font-semibold text-primary-700",children:["Buka bidang ",(0,b.jsx)(d.f,{size:11,className:"inline"})]}):null]},a.field_key)})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(e.k,{title:"Belum ada program bidang",body:"Program yang tersimpan akan ditampilkan berdasarkan bidang pemilik."})})]})]}),p?(0,b.jsxs)(e.N,{className:"mt-4",children:[(0,b.jsx)(e.Y,{title:"Ringkasan keuangan",subtitle:"Jurnal terposting dalam periode dan saldo kas/bank sampai tanggal akhir",action:(0,b.jsx)(e.t,{tone:"warning",children:"Bahan kerja internal"})}),C&&A?(0,b.jsx)("div",{className:"px-4 py-3 text-[11px] text-muted2",children:"Angka pendapatan, beban, kas, dan bank periode ini tampil pada Ringkasan keuangan periode di bawah."}):(0,b.jsx)("div",{className:"px-4 pb-4",children:(0,b.jsx)(e.m,{tone:"warning",title:"Bagan akun belum tersedia",children:"Tidak ada akun keuangan aktif pada organisasi ini. Ringkasan keuangan tidak menampilkan angka nol seolah-olah saldo sudah diverifikasi."})}),(0,b.jsx)("div",{className:"border-t border-line px-4 py-3",children:(0,b.jsxs)(c.default,{href:"/app/keuangan/laporan",className:"text-[11px] font-semibold text-primary-700",children:["Buka laporan buku besar ",(0,b.jsx)(d.f,{size:12,className:"inline"})]})})]}):null,p&&C&&A?(0,b.jsx)(e.I,{title:"Ringkasan keuangan periode",subtitle:"Angka ringkas dengan arah tindak lanjut — detail ada di laporan buku besar.",items:[{label:"Pendapatan",value:(0,j.p)(Number(A.revenue_total)),note:"Periode laporan",href:"/app/keuangan/laporan",action:"Buka laporan periode"},{label:"Beban",value:(0,j.p)(Number(A.expense_total)),note:"Periode laporan",href:"/app/keuangan/laporan",action:"Periksa beban periode"},{label:"Kas",value:(0,j.p)(Number(A.cash_balance)),note:"Sampai tanggal akhir",href:"/app/keuangan/kas-bank",action:"Buka register kas"},{label:"Bank",value:(0,j.p)(Number(A.bank_balance)),note:"Sampai tanggal akhir",href:"/app/keuangan/kas-bank",action:"Buka register bank"}]}):null,(0,b.jsxs)("div",{className:"mt-4 grid gap-3 md:grid-cols-2",children:[(0,b.jsx)(e.m,{tone:"info",title:"Sumber laporan",children:"Angka dihasilkan dari keanggotaan aktif, program, tugas, kegiatan, lahan, panen, pelatihan, kemitraan, dan—bila diizinkan—jurnal organisasi. Tidak ada angka program atau keuangan yang diperkirakan dari data kosong."}),(0,b.jsx)(e.m,{tone:"warning",title:"Bukan LPJ final",children:"Halaman ini adalah ringkasan operasional. LPJ, laporan hibah, pelaporan lembaga mitra, serta laporan keuangan yang telah disahkan memerlukan verifikasi dan persetujuan tersendiri."})]}),(0,b.jsx)(e.I,{title:"Ringkasan operasional periode",subtitle:"Angka ringkas dengan arah tindak lanjut — buka halaman terkait untuk menindaklanjuti.",items:[{label:"Anggota aktif",value:x.active_members,note:x.pending_member_interests+" pendaftaran menunggu",href:"/app/pengurus/anggota",action:"Proses keanggotaan"},{label:"Lahan aktif",value:x.active_plots,note:Number(x.active_plot_area).toLocaleString("id-ID",{maximumFractionDigits:2})+" Ha terdata",href:"/app/bidang/pertanian/data",action:"Buka register petak"},{label:"Program",value:x.total_programs,note:x.active_programs+" berjalan · "+x.completed_programs+" selesai",href:"/app/pengurus/program",action:"Kelola program"},{label:"Kegiatan",value:x.activities_period,note:"Kegiatan non-batal pada periode",href:"/app/pengurus/bidang",action:"Tinjau kegiatan bidang"},{label:"Panen tercatat",value:l(x.harvest_weight_kg),note:x.harvest_records+" catatan panen",href:"/app/bidang/pertanian",action:"Buka modul pertanian"},{label:"Pelatihan",value:x.training_sessions,note:x.completed_training_sessions+" sesi selesai",href:"/app/bidang/pelatihan",action:"Buka modul pelatihan"},{label:"Kehadiran pelatihan",value:x.training_attendance,note:"Status hadir tercatat",href:"/app/bidang/pelatihan/data",action:"Buka daftar sesi"},{label:"Tugas terbuka",value:x.open_tasks,note:x.overdue_tasks+" melewati tenggat",href:"/app/pengurus/tugas",action:"Buka Tugas Pengurus"},{label:"Mitra aktif",value:x.active_partners,note:"Hubungan kemitraan berstatus aktif",href:"/app/bidang/usaha/data",action:"Buka daftar mitra"}]})]}):null]})}a.s(["default",0,m,"metadata",0,{title:"Laporan Organisasi"}])},50812,function(a){a.n(a.i(54728))}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_laporan_page_tsx_0ss3x6o8vczd9._.js.map