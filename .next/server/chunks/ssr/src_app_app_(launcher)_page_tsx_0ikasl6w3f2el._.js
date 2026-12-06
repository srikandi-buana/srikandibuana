module.exports=[95002,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(15893);function e({settings:a,widgets:c}){return(0,b.jsx)("div",{className:"mt-8 grid items-start gap-5 "+(2===a.columns?"lg:grid-cols-2":"grid-cols-1"),"data-launcher-columns":a.columns,children:a.order.map(a=>c[a]?(0,b.jsx)("section",{className:"min-w-0","data-launcher-widget":a,children:c[a]},a):null)})}a.i(70396);var f=a.i(73727),g=a.i(49529),h=a.i(72288),i=a.i(61469),j=a.i(11981),k=a.i(15543),l=a.i(44554),m=a.i(3348),n=a.i(84913),o=a.i(31301),p=a.i(40446),q=a.i(88729),r=a.i(82211),s=a.i(84674),t=a.i(1269);let u=(0,t.f)("chart-line",[["path",{d:"M3 3v16a2 2 0 0 0 2 2h16",key:"c24i48"}],["path",{d:"m19 9-5 5-4-4-3 3",key:"2osh9i"}]]);var v=a.i(18563);let w=(0,t.f)("timer",[["line",{x1:"10",x2:"14",y1:"2",y2:"2",key:"14vaq8"}],["line",{x1:"12",x2:"15",y1:"14",y2:"11",key:"17fdiu"}],["circle",{cx:"12",cy:"14",r:"8",key:"1e1u0o"}]]);var x=a.i(83627),y=a.i(91158);let z={amber:{bg:"var(--sb-accent-50)",fg:"var(--sb-accent-700)"},green:{bg:"var(--sb-success-bg)",fg:"var(--sb-primary)"},violet:{bg:"var(--sb-surface-2)",fg:"#6b45c9"},teal:{bg:"var(--sb-border)",fg:"#0d6b70"},blue:{bg:"var(--sb-surface-2)",fg:"#1f6fd0"},rose:{bg:"var(--sb-danger-bg)",fg:"var(--sb-danger)"}};function A({spec:a,data:d}){var e;let f=(e=a.key,/^(ringkasan-keuangan|arus-|anggaran-)/.test(e)?{tone:"green",icon:(0,b.jsx)(y.f,{size:16})}:/^(pengajuan-|laporan-tertunda|notulen-|verifikasi-|jurnal-)/.test(e)?{tone:"amber",icon:(0,b.jsx)(w,{size:16})}:/^dokumen-/.test(e)?{tone:"violet",icon:(0,b.jsx)(s.f,{size:16})}:/^(rapat-|agenda-|kegiatan-|pelatihan-)/.test(e)?{tone:"teal",icon:(0,b.jsx)(q.f,{size:16})}:/^(tugas-|rencana-|program-)/.test(e)?{tone:"blue",icon:(0,b.jsx)(r.f,{size:16})}:/^(pesanan-|produk-)/.test(e)?{tone:"rose",icon:(0,b.jsx)(v.f,{size:16})}:/^(tim-|status-|profil-)/.test(e)?{tone:"green",icon:(0,b.jsx)(x.f,{size:16})}:{tone:"blue",icon:(0,b.jsx)(u,{size:16})}),g=z[f.tone];return(0,b.jsx)(p.N,{children:(0,b.jsxs)("div",{className:"flex items-start gap-3 px-5 pt-4 pb-4 2xl:px-6 2xl:pt-5 2xl:pb-5",children:[(0,b.jsx)("span",{className:"grid h-9 w-9 shrink-0 place-items-center rounded-[11px]",style:{background:g.bg,color:g.fg},"aria-hidden":!0,children:f.icon}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("div",{className:"flex items-start justify-between gap-2",children:[(0,b.jsx)("h3",{className:"pt-1 text-[12.5px] font-semibold leading-snug text-ink 2xl:text-[14px]",children:a.title}),(0,b.jsxs)("div",{className:"flex shrink-0 items-center gap-1",children:[d.unavailable?(0,b.jsx)("span",{className:"rounded-full bg-[var(--sb-danger-bg,var(--sb-danger-bg))] px-2 py-0.5 text-[9px] font-semibold text-[var(--sb-danger,var(--sb-danger))]",children:"Sumber tidak tersedia"}):null,(0,b.jsx)(p.X,{id:`widget-tip-${a.key}`,label:`Rincian teknis widget ${a.title}`,children:(0,b.jsxs)("div",{className:"space-y-1",children:[(0,b.jsxs)("div",{children:[(0,b.jsx)("span",{className:"font-semibold text-ink2",children:"Sumber data:"})," ",a.source]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("span",{className:"font-semibold text-ink2",children:"Definisi:"})," ",a.definition]}),(0,b.jsxs)("div",{children:[(0,b.jsx)("span",{className:"font-semibold text-ink2",children:"Rentang waktu:"})," ",a.window," · ",(0,b.jsx)("span",{className:"font-semibold text-ink2",children:"Izin:"})," ",a.permission]})]})})]})]}),(0,b.jsxs)("div",{className:"mt-2.5 flex items-end justify-between gap-3",children:[(0,b.jsx)("div",{className:"font-display text-[20px] leading-none font-extrabold tabular-nums text-ink 2xl:text-[24px]",children:d.value}),!d.unavailable&&d.trend&&d.trend.length>=2&&d.trendLabel?(0,b.jsx)(p.v,{points:d.trend,label:d.trendLabel}):null]}),d.detail?(0,b.jsx)("p",{className:"mt-1.5 text-[11.5px] leading-relaxed text-muted 2xl:text-[12.5px]",children:d.detail}):null,d.rows?.length?(0,b.jsx)("ul",{className:"mt-2 space-y-1.5",children:d.rows.map((d,e)=>(0,b.jsxs)("li",{className:"flex items-baseline justify-between gap-2 text-[11px] 2xl:text-[12px]",children:[d.href?(0,b.jsx)(c.default,{href:d.href,className:"truncate font-medium text-ink2 underline-offset-2 hover:underline",children:d.label}):(0,b.jsx)("span",{className:"truncate text-ink2",children:d.label}),d.meta?(0,b.jsx)("span",{className:"shrink-0 text-[10px] text-muted 2xl:text-[11px]",children:d.meta}):null]},`${a.key}-${e}`))}):null,(0,b.jsxs)("div",{className:"mt-2.5 flex items-start gap-1.5 border-t border-line pt-2 text-[11px] leading-relaxed text-muted",children:[(0,b.jsx)("span",{"aria-hidden":"true",className:"mt-px shrink-0 font-semibold text-primary-600",children:"→"}),(0,b.jsxs)("span",{children:[(0,b.jsx)("span",{className:"font-semibold text-ink2",children:"Tindak lanjut:"})," ",a.followUp]})]})]})]})})}function B({spec:a,widgets:d,scopeNote:e}){let f=new Map(d.map(a=>[a.key,a]));return(0,b.jsxs)("section",{className:"mt-8 space-y-5","data-dashboard-audience":a.audience,children:[(0,b.jsxs)(p.N,{children:[(0,b.jsx)(p.Y,{title:a.title,subtitle:e}),a.quickActions.length?(0,b.jsx)("div",{className:"flex flex-wrap gap-2 px-5 pb-4 pt-1",children:a.quickActions.map(a=>(0,b.jsx)(c.default,{href:a.href,className:"sb-btn sb-btn-outline !h-9 px-3.5 text-[11.5px]",children:a.label},a.href+a.label))}):null]}),(0,b.jsx)("div",{className:"grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4",children:a.widgets.map(a=>(0,b.jsx)(A,{spec:a,data:f.get(a.key)??{key:a.key,value:"—",unavailable:!0}},a.key))})]})}let C={key:"agenda-terdekat",title:"Agenda terdekat",kind:"list",definition:"Rapat terjadwal dan kegiatan bidang yang akan datang.",source:"v9.secretariat_meetings + v9.field_activities",window:"30 hari ke depan",followUp:"Siapkan bahan atau konfirmasi kehadiran melalui Agenda.",permission:"organization:read"},D={key:"program-berjalan",title:"Program berjalan",kind:"stat",definition:"Program bidang berstatus terencana atau aktif.",source:"v9.field_programs",window:"periode berjalan",followUp:"Tinjau progres dan indikator di Program & Rencana Kerja.",permission:"organization:read"},E={key:"kegiatan-publik",title:"Kegiatan terbuka",kind:"list",definition:"Kegiatan bidang yang ditandai terbuka untuk umum.",source:"v9.field_activities (open_to_public)",window:"30 hari ke depan",followUp:"Hubungi panitia melalui Kontak untuk pendaftaran.",permission:"portal:read"},F={key:"produk-terbit",title:"Produk terbit",kind:"stat",definition:"Produk katalog berstatus aktif dan dipublikasikan.",source:"v9.business_products (publication_status = published)",window:"saat ini",followUp:"Perbarui katalog di Bidang Usaha.",permission:"catalog:read"},G=[{audience:"pengurus",audienceLabel:"Ketua / Pengurus Harian",title:"Dashboard Pengurus Harian",roles:["chair","organization_admin"],scopeNote:"Organisasi-wide sesuai jabatan dan kebijakan.",widgets:[{key:"pengajuan-menunggu",title:"Pengajuan menunggu keputusan",kind:"stat",definition:"Jumlah pengajuan keuangan, keanggotaan, dan rencana kerja yang belum diputuskan.",source:"v9.finance_journals + v9.membership_interests + v9.field_workplans",window:"semua yang masih menunggu",followUp:"Buka Persetujuan untuk memutuskan (penyetuju ≠ pengaju).",permission:"approval:read"},D,{key:"status-bidang",title:"Status bidang",kind:"list",definition:"Rencana kerja aktif dan tugas terbuka pada tiap bidang.",source:"v9.field_workplans + v9.field_tasks per v9.field_applications",window:"tahun berjalan",followUp:"Buka bidang untuk meminta laporan atau mengalihkan tugas.",permission:"organization:read"},{key:"laporan-tertunda",title:"Laporan yang perlu diperbaiki",kind:"stat",definition:"Rencana kerja yang masih draf dan notulen rapat yang belum selesai.",source:"v9.field_workplans + v9.secretariat_minutes",window:"semua yang belum tuntas",followUp:"Minta penyelesaian laporan kepada pelaksana bidang.",permission:"organization:read"},{key:"ringkasan-keuangan",title:"Arus kas bulan berjalan",kind:"stat",definition:"Nilai transaksi jurnal terposting pada bulan berjalan.",source:"v9.finance_journals (status = posted)",window:"bulan berjalan",followUp:"Buka Keuangan untuk rincian dan rekonsiliasi.",permission:"finance:read"},{...C,permission:"organization:read"}],quickActions:[{label:"Tinjau pengajuan",href:"/app/pengurus/persetujuan",permission:"approval:read"},{label:"Program & rencana",href:"/app/pengurus/program",permission:"organization:read"},{label:"Catat penugasan",href:"/app/pengurus/penugasan",permission:"organization:tasks:write"},{label:"Buka rapat",href:"/app/pengurus/rapat",permission:"organization:read"},{label:"Forum",href:"/forum",permission:"member:self"}]},{audience:"sekretariat",audienceLabel:"Sekretariat",title:"Dashboard Sekretariat",roles:["secretary"],scopeNote:"Dokumen dan data administratif yang menjadi kewenangannya.",widgets:[{key:"dokumen-bulan-ini",title:"Dokumen bulan berjalan",kind:"stat",definition:"Surat/dokumen terdaftar bulan ini beserta status draf/final.",source:"v9.secretariat_documents",window:"bulan berjalan",followUp:"Buat surat baru atau finalisasi draf di Sekretariat.",permission:"secretariat:read"},{key:"rapat-mendatang",title:"Rapat mendatang",kind:"list",definition:"Rapat berstatus terjadwal mulai hari ini.",source:"v9.secretariat_meetings (status = scheduled)",window:"30 hari ke depan",followUp:"Siapkan agenda rapat dan undangan.",permission:"secretariat:read"},{key:"notulen-tertunda",title:"Notulen belum selesai",kind:"stat",definition:"Rapat selesai yang notulennya belum berstatus final.",source:"v9.secretariat_meetings + v9.secretariat_minutes",window:"semua rapat selesai",followUp:"Input dan finalisasi notulen rapat.",permission:"secretariat:read"},{key:"verifikasi-anggota",title:"Data anggota perlu diverifikasi",kind:"stat",definition:"Pendaftaran minat bergabung berstatus diajukan/ditinjau.",source:"v9.membership_interests",window:"semua yang belum diputuskan",followUp:"Verifikasi dan proses pendaftaran di Keanggotaan.",permission:"membership:activate"},{key:"dokumen-final",title:"Dokumen final tahun berjalan",kind:"stat",definition:"Dokumen berstatus final (ditandatangani) pada tahun berjalan.",source:"v9.secretariat_documents (status = final)",window:"tahun berjalan",followUp:"Tindak lanjuti dokumen final dan salinannya di Berkas.",permission:"secretariat:read"}],quickActions:[{label:"Buka Sekretariat",href:"/app/sekretariat",permission:"secretariat:read"},{label:"Kelola agenda",href:"/app/sekretariat/agenda",permission:"secretariat:read"},{label:"Verifikasi anggota",href:"/app/pengurus/anggota",permission:"membership:activate"},{label:"Buka Berkas",href:"/app/berkas",permission:"files:read"},{label:"Forum",href:"/forum",permission:"member:self"}]},{audience:"keuangan",audienceLabel:"Keuangan",title:"Dashboard Keuangan",roles:["treasurer"],scopeNote:"Lingkup keuangan; persetujuan mengikuti pembagian tugas.",widgets:[{key:"jurnal-draf",title:"Transaksi draf",kind:"stat",definition:"Jurnal berstatus draf yang belum diajukan.",source:"v9.finance_journals (status = draft)",window:"semua draf terbuka",followUp:"Lengkapi lalu ajukan jurnal untuk persetujuan.",permission:"finance:journal:write"},{key:"jurnal-menunggu",title:"Menunggu persetujuan",kind:"stat",definition:"Jurnal berstatus diajukan yang menunggu keputusan Ketua.",source:"v9.finance_journals (status = submitted)",window:"semua yang belum diputuskan",followUp:"Lampirkan bukti pendukung bila diminta penyetuju.",permission:"finance:read"},{key:"arus-bulan-ini",title:"Transaksi terposting bulan berjalan",kind:"stat",definition:"Nilai debit jurnal terposting pada bulan berjalan.",source:"v9.finance_journals (status = posted)",window:"bulan berjalan",followUp:"Rekonsiliasi dengan kas/bank di Neraca Saldo.",permission:"finance:read"},{key:"anggaran-berjalan",title:"Anggaran tahun berjalan",kind:"stat",definition:"Dokumen anggaran berstatus disetujui pada tahun fiskal berjalan.",source:"v9.finance_budgets (status = approved)",window:"tahun fiskal berjalan",followUp:"Bandingkan realisasi di Laporan Keuangan.",permission:"finance:read"},{key:"pengajuan-biaya",title:"Pengajuan biaya menunggu",kind:"stat",definition:"Pengajuan biaya/permintaan keuangan yang belum diproses.",source:"v9.finance_journals (status = submitted) — modul pengajuan",window:"semua yang belum diproses",followUp:"Proses pengajuan sesuai pemisahan tugas (maker ≠ approver).",permission:"finance:read"}],quickActions:[{label:"Catat transaksi",href:"/app/keuangan/jurnal",permission:"finance:journal:write"},{label:"Kas & bank",href:"/app/keuangan/kas-bank",permission:"finance:read"},{label:"Anggaran",href:"/app/keuangan/anggaran",permission:"finance:read"},{label:"Laporan",href:"/app/keuangan/laporan",permission:"finance:read"}]},{audience:"koordinator",audienceLabel:"Koordinator Bidang",title:"Dashboard Bidang",roles:["field_coordinator"],scopeNote:"Bidang yang dipimpin.",widgets:[{key:"tugas-terbuka",title:"Tugas terbuka",kind:"stat",definition:"Tugas bidang yang belum selesai/dibatalkan.",source:"v9.field_tasks",window:"semua yang belum tuntas",followUp:"Tugaskan pekerjaan atau perbarui tenggat.",permission:"field:read"},{key:"tugas-terlambat",title:"Tugas terlambat",kind:"stat",definition:"Tugas terbuka dengan tenggat lewat hari ini.",source:"v9.field_tasks (due_date < hari ini)",window:"hingga hari ini",followUp:"Hubungi pelaksana dan evaluasi beban kerja.",permission:"field:read"},{key:"kegiatan-bulan-ini",title:"Kegiatan bulan ini",kind:"stat",definition:"Kegiatan bidang terjadwal/berjalan pada bulan berjalan.",source:"v9.field_activities",window:"bulan berjalan",followUp:"Siapkan pelaksanaan dan laporkan hasilnya.",permission:"field:read"},{key:"rencana-kerja",title:"Rencana kerja & laporan",kind:"list",definition:"Rencana kerja bidang beserta status siklusnya.",source:"v9.field_workplans",window:"periode berjalan",followUp:"Ajukan rencana baru atau revisi yang diminta.",permission:"field:read"},{key:"tim-aktif",title:"Tim aktif",kind:"stat",definition:"Penugasan tim bidang berstatus aktif.",source:"v9.field_team_assignments (status = active)",window:"saat ini",followUp:"Perbarui pembagian tugas melalui usulan tim (disetujui Ketua).",permission:"field:read"}],quickActions:[{label:"Buat rencana kerja",href:"/app/pengurus/program",permission:"approval:submit"},{label:"Kelola tugas",href:"/app/pengurus/tugas",permission:"field:read"},{label:"Ajukan kegiatan",href:"/app/pengurus/program",permission:"approval:submit"},{label:"Kirim laporan",href:"/app/pengurus/laporan",permission:"approval:submit"}]},{audience:"anggota-tim",audienceLabel:"Anggota Tim Bidang",title:"Dashboard Tim Bidang",roles:["field_staff"],scopeNote:"Tim/proyek tempat ia menjadi anggota.",widgets:[{key:"tugas-saya",title:"Tugas saya",kind:"list",definition:"Tugas yang ditugaskan kepada akun saya dan belum tuntas.",source:"v9.field_tasks (assigned_to_user_id = akun saya)",window:"semua yang belum tuntas",followUp:"Perbarui status tugas dan unggah bukti.",permission:"field:read"},{key:"tugas-terlambat-saya",title:"Tugas saya terlambat",kind:"stat",definition:"Tugas saya dengan tenggat lewat hari ini.",source:"v9.field_tasks (assigned_to_user_id = akun saya)",window:"hingga hari ini",followUp:"Selesaikan atau minta penyesuaian tenggat ke koordinator.",permission:"field:read"},{key:"kegiatan-bulan-ini",title:"Kegiatan bulan ini",kind:"stat",definition:"Kegiatan bidang terjadwal/berjalan pada bulan berjalan.",source:"v9.field_activities",window:"bulan berjalan",followUp:"Catat aktivitas dan bukti pendukung.",permission:"field:read"},{...C,permission:"field:read"}],quickActions:[{label:"Perbarui tugas",href:"/app/pengurus/tugas",permission:"field:read"},{label:"Catat aktivitas",href:"/app/pengurus/program",permission:"field:read"},{label:"Unggah bukti",href:"/app/berkas",permission:"files:upload"},{label:"Agenda saya",href:"/app/agenda-saya",permission:"field:read"}]},{audience:"anggota",audienceLabel:"Anggota KWT",title:"Portal Anggota",roles:["member"],scopeNote:"Record milik sendiri dan informasi yang dibuka untuk anggota.",widgets:[{key:"status-keanggotaan",title:"Status keanggotaan",kind:"stat",definition:"Status keanggotaan aktif saya pada organisasi.",source:"v9.memberships (akun saya)",window:"saat ini",followUp:"Ajukan pembaruan data bila ada perubahan.",permission:"member:self"},{key:"agenda-terbuka",title:"Agenda terbuka",kind:"list",definition:"Rapat/kegiatan yang terbuka untuk anggota.",source:"v9.secretariat_meetings + v9.field_activities (terbuka)",window:"30 hari ke depan",followUp:"Daftar atau hadiri sesuai pengumuman.",permission:"member:self"},{key:"pelatihan-terbuka",title:"Pelatihan dapat diikuti",kind:"list",definition:"Sesi pelatihan dengan pendaftaran terbuka/terencana.",source:"v9.training_sessions",window:"30 hari ke depan",followUp:"Daftar melalui panitia pelatihan.",permission:"member:self"},{...E,permission:"member:self"}],quickActions:[{label:"Perbarui profil",href:"/app/anggota/profil",permission:"member:self"},{label:"Agenda saya",href:"/app/anggota/agenda",permission:"member:self"},{label:"Kontribusi saya",href:"/app/anggota/kontribusi",permission:"member:self"},{label:"Forum",href:"/forum",permission:"member:self"}]},{audience:"pemerintah",audienceLabel:"Pemerintah / PPL",title:"Dashboard Pemerintah / PPL",roles:["government_viewer"],scopeNote:"Hanya data yang dibagikan khusus untuk portal ini.",widgets:[{key:"profil-kelompok",title:"Profil kelompok",kind:"stat",definition:"Identitas legal kelompok dan jumlah unit/bidang.",source:"v9.organizations + v9.organization_units",window:"saat ini",followUp:"Hubungi sekretariat untuk klarifikasi data.",permission:"portal:read"},{...D,key:"program-terbuka",definition:"Program bidang berstatus terencana/aktif yang dilaporkan.",followUp:"Baca laporan program yang dibagikan.",permission:"portal:read"},{...E,permission:"portal:read"}],quickActions:[{label:"Baca dokumen dibagikan",href:"/app/berkas",permission:"documents:read"},{label:"Profil organisasi",href:"/app",permission:"portal:read"}]},{audience:"ngo",audienceLabel:"NGO / Funder",title:"Dashboard NGO / Funder",roles:["ngo_viewer"],scopeNote:"Hanya project/program agreement scope.",widgets:[{...D,key:"program-terbuka",definition:"Program bidang berstatus terencana/aktif dalam lingkup kerja sama.",followUp:"Review deliverable dan minta revisi bila perlu.",permission:"portal:read"},{key:"laporan-program",title:"Laporan program final",kind:"stat",definition:"Dokumen/laporan berstatus final pada tahun berjalan.",source:"v9.secretariat_documents (status = final)",window:"tahun berjalan",followUp:"Unduh laporan yang dibagikan kepada Anda.",permission:"documents:read"},{...E,permission:"portal:read"}],quickActions:[{label:"Baca laporan",href:"/app/berkas",permission:"documents:read"},{label:"Profil organisasi",href:"/app",permission:"portal:read"}]},{audience:"mitra",audienceLabel:"Mitra Usaha",title:"Dashboard Mitra Usaha",roles:["partner_viewer"],scopeNote:"Hanya transaksi dan katalog yang melibatkan mitra tersebut.",widgets:[F,{key:"pesanan-berjalan",title:"Pesanan berjalan",kind:"stat",definition:"Pesanan berstatus dikonfirmasi/diproses/siap.",source:"v9.business_orders",window:"semua yang belum selesai",followUp:"Konfirmasi pengiriman bersama pengelola usaha.",permission:"portal:read"},{key:"pesanan-bulan-ini",title:"Pesanan bulan berjalan",kind:"stat",definition:"Pesanan yang dibuat pada bulan berjalan.",source:"v9.business_orders",window:"bulan berjalan",followUp:"Tinjau rincian transaksi kemitraan.",permission:"portal:read"}],quickActions:[{label:"Lihat katalog",href:"/app",permission:"catalog:read"},{label:"Buka Berkas",href:"/app/berkas",permission:"documents:read"}]},{audience:"pos",audienceLabel:"POS / Kasir",title:"Dashboard POS",roles:["cashier"],scopeNote:"Lokasi/perangkat/shift dan hak kasir.",widgets:[{key:"produk-aktif",title:"Produk aktif",kind:"stat",definition:"Produk berstatus aktif yang dapat dijual di POS.",source:"v9.business_products (status = active)",window:"saat ini",followUp:"Perbarui produk di Bidang Usaha.",permission:"catalog:read"},{key:"pesanan-hari-ini",title:"Transaksi hari ini",kind:"stat",definition:"Pesanan yang dibuat pada hari berjalan.",source:"v9.business_orders",window:"hari berjalan",followUp:"Cetak/kirim struk dan tutup shift.",permission:"pos:sell"},{key:"pesanan-terbuka",title:"Pesanan belum selesai",kind:"stat",definition:"Pesanan berstatus draf/dikonfirmasi/diproses/siap.",source:"v9.business_orders",window:"semua yang belum selesai",followUp:"Selesaikan atau batalkan sesuai prosedur.",permission:"pos:sell"}],quickActions:[{label:"Transaksi baru",href:"/app/pos",permission:"pos:sell"},{label:"Katalog produk",href:"/app",permission:"catalog:read"}]},{audience:"pengelola-sistem",audienceLabel:"Pengelola Sistem",title:"Dashboard Pengelola Sistem",roles:["platform_admin"],scopeNote:"Hanya tampilan publik — tanpa data operasional organisasi.",widgets:[F,{...D,key:"program-terbuka",permission:"portal:read"},{...E,permission:"portal:read"}],quickActions:[{label:"Studio Pengelola",href:"/studio",permission:"cms:publish"},{label:"Buka Berkas",href:"/app/berkas",permission:"files:manage"}]}],H=a=>String(Number(a?.c??0)),I=a=>a.map(a=>Number(a.c??0));async function J(a,b){let c=(0,i.y)(),d=a.organizationId,e=a.field??null,f={key:b.key,unavailable:!1};switch(b.key){case"pengajuan-menunggu":{let a=(0,i._)(await c`
          SELECT
            (SELECT count(*) FROM v9.finance_journals WHERE organization_id = ${d} AND status = 'submitted')::int AS finance,
            (SELECT count(*) FROM v9.membership_interests WHERE organization_id = ${d} AND status IN ('submitted','under_review'))::int AS minat,
            (SELECT count(*) FROM v9.field_workplans WHERE organization_id = ${d} AND status = 'submitted')::int AS rencana
        `)[0],b=(a?.finance??0)+(a?.minat??0)+(a?.rencana??0),e=(0,i._)(await c`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.finance_journals WHERE organization_id = ${d} GROUP BY 1
            UNION ALL
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.membership_interests WHERE organization_id = ${d} GROUP BY 1
            UNION ALL
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.field_workplans WHERE organization_id = ${d} GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `);return{...f,value:String(b),detail:`Keuangan ${a?.finance??0} \xb7 Keanggotaan ${a?.minat??0} \xb7 Rencana kerja ${a?.rencana??0}`,trend:I(e),trendLabel:"Enam bulan terakhir · pengajuan yang masuk per bulan (keuangan, keanggotaan, rencana kerja)"}}case"program-berjalan":case"program-terbuka":{let a=(0,i._)(await c`SELECT count(*)::int AS c FROM v9.field_programs WHERE organization_id = ${d} AND status IN ('planned','active')`)[0];return{...f,value:H(a)}}case"status-bidang":{let a=(0,i._)(await c`
          SELECT
            application.field_key,
            application.name,
            (SELECT count(*) FROM v9.field_workplans AS w
              WHERE w.organization_id = ${d} AND w.field_key = application.field_key
                AND w.status IN ('submitted','approved','active'))::int AS rencana_aktif,
            (SELECT count(*) FROM v9.field_tasks AS t
              WHERE t.organization_id = ${d} AND t.field_key = application.field_key
                AND t.status NOT IN ('selesai','dibatalkan'))::int AS tugas_buka
          FROM v9.field_applications AS application
          WHERE application.organization_id = ${d} AND application.is_enabled = true
          ORDER BY application.display_order
        `);return{...f,value:`${a.length} bidang`,rows:a.map(a=>({label:a.name,meta:`${a.rencana_aktif} rencana aktif \xb7 ${a.tugas_buka} tugas terbuka`,href:`/app/bidang/${a.field_key}`}))}}case"laporan-tertunda":{let a=(0,i._)(await c`
          SELECT
            (SELECT count(*) FROM v9.field_workplans
              WHERE organization_id = ${d} AND status IN ('draft','submitted','rejected'))::int AS rencana,
            (SELECT count(*) FROM v9.secretariat_minutes AS m
              INNER JOIN v9.secretariat_meetings AS mt ON mt.id = m.meeting_id
              WHERE mt.organization_id = ${d} AND mt.status = 'completed' AND m.status = 'draft')::int AS notulen
        `)[0],b=(a?.rencana??0)+(a?.notulen??0);return{...f,value:String(b),detail:`Rencana kerja belum tuntas ${a?.rencana??0} \xb7 Notulen draf ${a?.notulen??0}`}}case"ringkasan-keuangan":case"arus-bulan-ini":{let a=(0,i._)(await c`
          SELECT COALESCE(sum(total_debit), 0)::text AS nilai, count(*)::int AS c
          FROM v9.finance_journals
          WHERE organization_id = ${d}
            AND status = 'posted'
            AND journal_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `)[0],b=(0,i._)(await c`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(journal_date, 'YYYY-MM') AS k, sum(total_debit) AS c
            FROM v9.finance_journals
            WHERE organization_id = ${d} AND status = 'posted'
            GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `);return{...f,value:`Rp ${Number(a?.nilai??0).toLocaleString("id-ID")}`,detail:`${a?.c??0} jurnal terposting bulan berjalan`,trend:I(b),trendLabel:"Enam bulan terakhir · nilai jurnal terposting per bulan"}}case"agenda-terdekat":{let b=(0,i._)(await c`
          SELECT * FROM (
            SELECT meeting.title, meeting.meeting_date::text AS event_date, meeting.location AS detail
            FROM v9.secretariat_meetings AS meeting
            WHERE meeting.organization_id = ${d}
              AND meeting.status = 'scheduled'
              AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND (${e}::text IS NULL OR ${a.roleKey} IN ('chair','organization_admin','secretary','treasurer'))
            UNION ALL
            SELECT activity.title, activity.activity_date::text AS event_date, activity.location AS detail
            FROM v9.field_activities AS activity
            WHERE activity.organization_id = ${d}
              AND activity.status IN ('scheduled','in_progress')
              AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND (${e}::text IS NULL OR activity.field_key = ${e})
          ) AS upcoming
          ORDER BY event_date ASC
          LIMIT 5
        `);return{...f,value:`${b.length} agenda`,rows:b.map(a=>({label:a.title,meta:`${a.event_date}${a.detail?` \xb7 ${a.detail}`:""}`}))}}case"dokumen-bulan-ini":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c,
            (count(*) FILTER (WHERE status = 'draft'))::int AS draf
          FROM v9.secretariat_documents
          WHERE organization_id = ${d}
            AND created_at >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `)[0],b=(0,i._)(await c`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.secretariat_documents WHERE organization_id = ${d} GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `);return{...f,value:H(a),detail:`${a?.draf??0} masih draf`,trend:I(b),trendLabel:"Enam bulan terakhir · dokumen masuk per bulan"}}case"rapat-mendatang":{let a=(0,i._)(await c`
          SELECT title, meeting_date::text AS meeting_date, location
          FROM v9.secretariat_meetings
          WHERE organization_id = ${d}
            AND status = 'scheduled'
            AND meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
          ORDER BY meeting_date ASC
          LIMIT 5
        `);return{...f,value:`${a.length} rapat`,rows:a.map(a=>({label:a.title,meta:`${a.meeting_date}${a.location?` \xb7 ${a.location}`:""}`}))}}case"notulen-tertunda":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c
          FROM v9.secretariat_meetings AS meeting
          WHERE meeting.organization_id = ${d}
            AND meeting.status = 'completed'
            AND NOT EXISTS (
              SELECT 1 FROM v9.secretariat_minutes AS minutes
              WHERE minutes.meeting_id = meeting.id AND minutes.status = 'final'
            )
        `)[0];return{...f,value:H(a)}}case"verifikasi-anggota":{let a=(0,i._)(await c`SELECT count(*)::int AS c FROM v9.membership_interests WHERE organization_id = ${d} AND status IN ('submitted','under_review')`)[0];return{...f,value:H(a)}}case"dokumen-final":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.secretariat_documents
          WHERE organization_id = ${d}
            AND status = 'final'
            AND finalized_at >= (date_trunc('year', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `)[0];return{...f,value:H(a)}}case"laporan-program":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.secretariat_documents
          WHERE organization_id = ${d}
            AND status = 'final'
            AND finalized_at >= (date_trunc('year', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `)[0];return{...f,value:H(a)}}case"jurnal-draf":{let a=(0,i._)(await c`SELECT count(*)::int AS c FROM v9.finance_journals WHERE organization_id = ${d} AND status = 'draft'`)[0];return{...f,value:H(a)}}case"jurnal-menunggu":{let a=(0,i._)(await c`SELECT count(*)::int AS c FROM v9.finance_journals WHERE organization_id = ${d} AND status = 'submitted'`)[0];return{...f,value:H(a)}}case"pengajuan-biaya":{let a=(0,i._)(await c`SELECT count(*)::int AS c FROM v9.finance_journals WHERE organization_id = ${d} AND status = 'submitted'`)[0];return{...f,value:H(a)}}case"anggaran-berjalan":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.finance_budgets
          WHERE organization_id = ${d}
            AND fiscal_year = (now() AT TIME ZONE 'Asia/Jakarta')::date_part('year')::int
            AND status = 'approved'
        `)[0];return{...f,value:H(a)}}case"tugas-terbuka":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.field_tasks
          WHERE organization_id = ${d}
            AND status NOT IN ('selesai','dibatalkan')
            AND (${e}::text IS NULL OR field_key = ${e})
        `)[0];return{...f,value:H(a)}}case"tugas-terlambat":case"tugas-terlambat-saya":{let g="tugas-terlambat-saya"===b.key,h=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.field_tasks
          WHERE organization_id = ${d}
            AND status NOT IN ('selesai','dibatalkan')
            AND due_date IS NOT NULL
            AND due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (${e}::text IS NULL OR field_key = ${e})
            AND (${+!!g} = 0 OR assigned_to_user_id = ${a.userId})
        `)[0];return{...f,value:H(h)}}case"tugas-saya":{let b=(0,i._)(await c`
          SELECT title, to_char(due_date, 'YYYY-MM-DD') AS due_date, status
          FROM v9.field_tasks
          WHERE organization_id = ${d}
            AND assigned_to_user_id = ${a.userId}
            AND status NOT IN ('selesai','dibatalkan')
          ORDER BY due_date ASC NULLS LAST
          LIMIT 5
        `);return{...f,value:`${b.length} tugas`,rows:b.map(a=>({label:a.title,meta:`${a.status}${a.due_date?` \xb7 tenggat ${a.due_date}`:""}`}))}}case"kegiatan-bulan-ini":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.field_activities
          WHERE organization_id = ${d}
            AND status IN ('scheduled','in_progress')
            AND activity_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
            AND (${e}::text IS NULL OR field_key = ${e})
        `)[0],b=(0,i._)(await c`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(activity_date, 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.field_activities
            WHERE organization_id = ${d}
              AND status IN ('scheduled','in_progress')
              AND (${e}::text IS NULL OR field_key = ${e})
            GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `);return{...f,value:H(a),trend:I(b),trendLabel:"Enam bulan terakhir · kegiatan terjadwal per bulan"}}case"rencana-kerja":{let a=(0,i._)(await c`
          SELECT title, status, to_char(period_start, 'YYYY-MM-DD') AS period_start
          FROM v9.field_workplans
          WHERE organization_id = ${d}
            AND (${e}::text IS NULL OR field_key = ${e})
          ORDER BY created_at DESC
          LIMIT 5
        `);return{...f,value:`${a.length} rencana`,rows:a.map(a=>({label:a.title,meta:`${a.status}${a.period_start?` \xb7 mulai ${a.period_start}`:""}`}))}}case"tim-aktif":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.field_team_assignments
          WHERE organization_id = ${d}
            AND status = 'active'
            AND (${e}::text IS NULL OR field_key = ${e})
        `)[0];return{...f,value:H(a)}}case"status-keanggotaan":{let b=(0,i._)(await c`
          SELECT membership.status, membership.member_number, membership.position_title
          FROM v9.memberships AS membership
          INNER JOIN v9.people AS person ON person.id = membership.person_id
          INNER JOIN v9.user_accounts AS account ON account.person_id = person.id
          WHERE account.id = ${a.userId}
            AND membership.organization_id = ${d}
            AND membership.status = 'active'
          ORDER BY membership.created_at DESC
          LIMIT 1
        `)[0];return{...f,value:b?"Aktif":"Belum tercatat",detail:b?`${b.member_number??"Tanpa nomor"}${b.position_title?` \xb7 ${b.position_title}`:""}`:"Hubungi sekretariat bila data Anda belum tercatat."}}case"agenda-terbuka":{let a=(0,i._)(await c`
          SELECT * FROM (
            SELECT meeting.title, meeting.meeting_date::text AS event_date, meeting.location AS detail
            FROM v9.secretariat_meetings AS meeting
            WHERE meeting.organization_id = ${d}
              AND meeting.status = 'scheduled'
              AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND (meeting.open_to_public = true OR meeting.meeting_type = 'anggota')
            UNION ALL
            SELECT activity.title, activity.activity_date::text AS event_date, activity.location AS detail
            FROM v9.field_activities AS activity
            WHERE activity.organization_id = ${d}
              AND activity.status IN ('scheduled','in_progress')
              AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND activity.open_to_public = true
          ) AS upcoming
          ORDER BY event_date ASC
          LIMIT 5
        `);return{...f,value:`${a.length} agenda`,rows:a.map(a=>({label:a.title,meta:`${a.event_date}${a.detail?` \xb7 ${a.detail}`:""}`}))}}case"pelatihan-terbuka":{let a=(0,i._)(await c`
          SELECT title, to_char(session_date, 'YYYY-MM-DD') AS session_date, location
          FROM v9.training_sessions
          WHERE organization_id = ${d}
            AND status IN ('planned','registration_open')
            AND (session_date IS NULL OR session_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          ORDER BY session_date ASC NULLS LAST
          LIMIT 5
        `);return{...f,value:`${a.length} sesi`,rows:a.map(a=>({label:a.title,meta:`${a.session_date??"tanggal menyusul"}${a.location?` \xb7 ${a.location}`:""}`}))}}case"kegiatan-publik":{let a=(0,i._)(await c`
          SELECT title, activity_date::text AS activity_date, location
          FROM v9.field_activities
          WHERE organization_id = ${d}
            AND status IN ('scheduled','in_progress')
            AND open_to_public = true
            AND activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
          ORDER BY activity_date ASC
          LIMIT 5
        `);return{...f,value:`${a.length} kegiatan`,rows:a.map(a=>({label:a.title,meta:`${a.activity_date}${a.location?` \xb7 ${a.location}`:""}`}))}}case"profil-kelompok":{let a=(0,i._)(await c`
          SELECT organization.legal_name,
            (SELECT count(*) FROM v9.organization_units AS unit
              WHERE unit.organization_id = organization.id AND unit.is_active = true)::int AS unit_count
          FROM v9.organizations AS organization
          WHERE organization.id = ${d}
        `)[0];return{...f,value:a?.legal_name??"Organisasi",detail:`${a?.unit_count??0} unit/bidang aktif`}}case"produk-terbit":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.business_products
          WHERE organization_id = ${d} AND status = 'active' AND publication_status = 'published'
        `)[0];return{...f,value:H(a)}}case"produk-aktif":{let a=(0,i._)(await c`SELECT count(*)::int AS c FROM v9.business_products WHERE organization_id = ${d} AND status = 'active'`)[0];return{...f,value:H(a)}}case"pesanan-berjalan":case"pesanan-terbuka":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.business_orders
          WHERE organization_id = ${d} AND status IN ('draft','confirmed','processing','ready')
        `)[0];return{...f,value:H(a)}}case"pesanan-bulan-ini":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.business_orders
          WHERE organization_id = ${d}
            AND order_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `)[0],b=(0,i._)(await c`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(order_date, 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.business_orders WHERE organization_id = ${d} GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `);return{...f,value:H(a),trend:I(b),trendLabel:"Enam bulan terakhir · pesanan per bulan"}}case"pesanan-hari-ini":{let a=(0,i._)(await c`
          SELECT count(*)::int AS c FROM v9.business_orders
          WHERE organization_id = ${d} AND order_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
        `)[0];return{...f,value:H(a)}}default:return{...f,value:"—",unavailable:!0}}}async function K(a,b){return Promise.all(b.widgets.map(async b=>{var c;if(c=b.permission,!((0,h._)(a,c)||"field:read"===c&&a.field&&(0,h._)(a,`field:${a.field}:read`)))return{key:b.key,value:"Tidak berwenang",unavailable:!1};try{return await J(a,b)}catch(a){return console.warn(`[dashboard-widget:${b.key}] Source unavailable`,a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{key:b.key,value:"Sumber tidak tersedia",unavailable:!0}}}))}var L=a.i(43116);function M(a){return a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"}async function N(){var a;let q=await (0,g.k)();q||(0,f.redirect)("/masuk");let r=(0,h._)(q,"organization:read"),s=q.field&&(0,h._)(q,"field:"+q.field+":read")?q.field:null,t=(0,h._)(q,"member:self"),u=r?"organization":s?"field":t?"member":null,v=r||!!s,w=r?"organization":s?"field":t?"public":null,x=(async()=>{if(!u)return{rows:[],unavailable:!1};try{let a=(0,i.y)();return{rows:(0,i._)(await a`
        WITH scoped_tasks AS (
          SELECT
            task.id::text AS id,
            task.reference_no,
            task.title,
            task.field_key,
            task.assignee_label,
            to_char(task.due_date, 'YYYY-MM-DD') AS due_date,
            task.priority,
            task.status,
            (
              COALESCE(
                task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
                AND task.status NOT IN ('selesai', 'dibatalkan'),
                false
              ) AS is_overdue
          FROM v9.field_tasks AS task
          WHERE task.organization_id = ${q.organizationId}
            AND task.status NOT IN ('selesai', 'dibatalkan')
            AND (
              ${u} = 'organization'
              OR (${u} = 'field' AND task.field_key = ${s})
              OR (${u} = 'member' AND task.assigned_to_user_id = ${q.userId})
            )
        )
        SELECT
          scoped_tasks.*,
          (count(*) OVER ())::int AS total_open_count,
          (count(*) FILTER (WHERE is_overdue) OVER ())::int AS overdue_count
        FROM scoped_tasks
        ORDER BY is_overdue DESC, due_date ASC NULLS LAST, title ASC
        LIMIT 8
      `),unavailable:!1}}catch(a){return console.warn("[launcher-tasks] Source unavailable",M(a)),{rows:[],unavailable:!0}}})(),y=r||!!s,z=(async()=>{if(!y)return{rows:[],unavailable:!1};try{let a=(0,i.y)();return{rows:(0,i._)(await a`
        SELECT
          application.field_key,
          application.name,
          application.short_name,
          application.route,
          application.mandate,
          application.is_enabled,
          unit.name AS unit_name
        FROM v9.field_applications AS application
        LEFT JOIN v9.organization_units AS unit
          ON unit.id = application.unit_id
          AND unit.organization_id = application.organization_id
        WHERE application.organization_id = ${q.organizationId}
          AND (${r} = true OR application.field_key = ${s})
        ORDER BY application.display_order, application.name
      `),unavailable:!1}}catch(a){return console.warn("[launcher-fields] Registry unavailable",M(a)),{rows:[],unavailable:!0}}})(),A=(async()=>{if(!v)return{row:null,unavailable:!1};try{let a=(0,i.y)();return{row:(0,i._)(await a`
        SELECT
          count(*) FILTER (WHERE status = 'active')::int AS active_count,
          count(*)::int AS total_count
        FROM v9.field_programs
        WHERE organization_id = ${q.organizationId}
          AND (${s}::text IS NULL OR field_key = ${s})
      `)[0]??{active_count:0,total_count:0},unavailable:!1}}catch(a){return console.warn("[launcher-programs] Source unavailable",M(a)),{row:null,unavailable:!0}}})(),C=(async()=>{if(!w)return{rows:[],unavailable:!1};try{let a=(0,i.y)();return{rows:(0,i._)(await a`
        SELECT *
        FROM (
          SELECT
            meeting.id::text AS id,
            'rapat'::text AS kind,
            meeting.title,
            meeting.meeting_date::text AS event_date,
            meeting.time_label,
            meeting.location AS detail
          FROM v9.secretariat_meetings AS meeting
          WHERE meeting.organization_id = ${q.organizationId}
            AND meeting.status = 'scheduled'
            AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (
              ${w} = 'organization'
              OR (${w} = 'public' AND meeting.meeting_type = 'anggota' AND meeting.open_to_public = true)
            )
          UNION ALL
          SELECT
            activity.id::text AS id,
            'kegiatan'::text AS kind,
            activity.title,
            activity.activity_date::text AS event_date,
            to_char(activity.start_time, 'HH24:MI') AS time_label,
            activity.location AS detail
          FROM v9.field_activities AS activity
          WHERE activity.organization_id = ${q.organizationId}
            AND activity.status IN ('scheduled', 'in_progress')
            AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (
              ${w} = 'organization'
              OR (${w} = 'field' AND activity.field_key = ${s})
              OR (${w} = 'public' AND activity.open_to_public = true)
            )
        ) AS upcoming
        ORDER BY event_date ASC, time_label ASC NULLS LAST
        LIMIT 8
      `),unavailable:!1}}catch(a){return console.warn("[launcher-agenda] Source unavailable",M(a)),{rows:[],unavailable:!0}}})(),D=(0,h._)(q,"approval:read")||(0,h._)(q,"finance:journal:approve"),E=(0,h._)(q,"field:organisasi:review"),F=(0,h._)(q,"approval:read")||(0,h._)(q,"organization:team:approve"),H=D||E||F,I=(async()=>{let a=[];if(!H)return{sources:a,unavailable:!1};try{let b=(0,i.y)(),c=[];D&&c.push({key:"finance",label:"Jurnal keuangan",href:"/app/keuangan/jurnal",query:b`SELECT count(*)::int AS count FROM v9.finance_journals WHERE organization_id = ${q.organizationId} AND status = 'submitted'`}),E&&c.push({key:"membership",label:"Pengajuan keanggotaan",href:"/app/pengurus/persetujuan",query:b`SELECT count(*)::int AS count FROM v9.membership_interests WHERE organization_id = ${q.organizationId} AND status IN ('submitted', 'under_review')`}),F&&c.push({key:"workplans",label:"Rencana kerja bidang",href:"/app/pengurus/persetujuan",query:b`SELECT count(*)::int AS count FROM v9.field_workplans WHERE organization_id = ${q.organizationId} AND status = 'submitted'`});let d=await Promise.all(c.map(a=>a.query));for(let b=0;b<c.length;b+=1){let e=(0,i._)(d[b])[0]?.count??0;a.push({key:c[b].key,label:c[b].label,href:c[b].href,count:Number(e)})}return{sources:a,unavailable:!1}}catch(a){return console.warn("[launcher-approvals] Queues unavailable",M(a)),{sources:[],unavailable:!0}}})(),[J,N,O,P,Q,R]=await Promise.all([x,z,A,C,I,(0,d.f)(q.organizationId)]),S=J.rows,T=J.unavailable,U=N.rows,V=N.unavailable;O.row,O.unavailable;let W=P.rows,X=P.unavailable,Y=Q.sources,Z=Q.unavailable,$=U.filter(a=>a.is_enabled&&j.b.some(b=>b.key===a.field_key&&(0,k.G)(q,b.key))),_=j.b.filter(a=>"bidang"!==a.group&&"launcher"!==a.key&&(0,k.G)(q,a.key)),aa=_.filter(a=>!a.comingSoon).length;S[0]?.total_open_count,S[0]?.overdue_count,Y.reduce((a,b)=>a+b.count,0);let ab=t?"/app/anggota/tugas":s?"/app/bidang/"+s+"/tugas":"/app/pengurus/tugas",ac=t?"/app/anggota/agenda":(0,h._)(q,"secretariat:read")?"/app/sekretariat/agenda":s?"/app/bidang/"+s+"/program":"/app/pengurus/rapat",ad=(a=q.roleKey,G.find(b=>b.roles.includes(a))??G.find(a=>"anggota"===a.audience)),ae=await K(q,ad),af=[aa+$.length+" aplikasi dapat diakses"];return(0,b.jsxs)("div",{className:"pb-12",children:[(0,b.jsx)(n.AppBanner,{...o.F.launcher,eyebrow:"Beranda Aplikasi · Selamat datang, "+q.name.split(" ")[0],title:"Apa yang perlu Anda kerjakan hari ini?",lead:"Konteks aktif: "+q.scope+". "+q.note,badge:(0,b.jsx)("span",{className:"rounded-full bg-[var(--sb-accent-300)]/18 px-2.5 py-1 text-[10px] font-bold text-[var(--sb-accent-200)] ring-1 ring-inset ring-[var(--sb-accent-300)]/30",children:q.role+" · "+q.scope}),facts:af,actions:[{href:"/app/cepat",label:"Buat cepat",primary:!0},...(0,k.G)(q,"studio")?[{href:"/studio",label:"Studio Pengelola"}]:[]]}),R.available?null:(0,b.jsx)("div",{className:"mb-4",children:(0,b.jsx)(p.m,{tone:"warning",title:"Susunan bawaan dipakai sementara",children:"Pengaturan layout belum dapat dimuat. Ini tidak mengubah hak akses; sumber data tiap widget tetap diperiksa secara terpisah."})}),(0,b.jsx)(B,{spec:ad,widgets:ae,scopeNote:ad.scopeNote}),(0,b.jsx)(e,{settings:R.settings,widgets:{directory:(0,b.jsxs)(p.N,{children:[(0,b.jsx)(p.Y,{title:"Pilih aplikasi",subtitle:"Aplikasi ditampilkan sesuai kewenangan akun",action:(0,b.jsx)(c.default,{href:"/app/bidang",className:"text-[12px] font-semibold text-primary-700",children:"Peta bidang →"})}),(0,b.jsx)("div",{className:"grid gap-2.5 p-4 sm:grid-cols-2",children:_.length?_.map(a=>a.comingSoon?(0,b.jsxs)("div",{"aria-disabled":"true",className:"flex cursor-not-allowed items-start gap-3 rounded-sb-sm border border-dashed border-line bg-[var(--sb-surface-2)] p-3 opacity-80",children:[(0,b.jsx)("span",{className:"inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--sb-border)] text-muted2",children:(0,b.jsx)(m.f,{name:a.icon,size:16})}),(0,b.jsxs)("span",{className:"min-w-0 flex-1",children:[(0,b.jsxs)("span",{className:"flex flex-wrap items-center gap-2 text-[13px] font-semibold text-muted",children:[a.name,a.badge?(0,b.jsx)(p.t,{tone:"neutral",children:a.badge}):null]}),(0,b.jsx)("span",{className:"mt-0.5 block text-[11.5px] leading-snug text-muted2",children:a.description}),(0,b.jsx)("span",{className:"mt-2 inline-flex",children:(0,b.jsx)(p.u,{})})]})]},a.key):(0,b.jsxs)(c.default,{href:a.href,className:"group flex items-start gap-3 rounded-sb-sm border border-line bg-white p-3 transition hover:border-primary-300 hover:bg-primary-50/40",children:[(0,b.jsx)("span",{className:"inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-100 text-primary-800",children:(0,b.jsx)(m.f,{name:a.icon,size:16})}),(0,b.jsxs)("span",{className:"min-w-0",children:[(0,b.jsxs)("span",{className:"flex items-center gap-2 text-[13px] font-semibold text-ink group-hover:text-primary-800",children:[a.name,a.badge?(0,b.jsx)(p.t,{tone:"accent",children:a.badge}):null]}),(0,b.jsx)("span",{className:"mt-0.5 block text-[11.5px] leading-snug text-muted",children:a.description})]})]},a.key)):(0,b.jsx)("div",{className:"sm:col-span-2",children:(0,b.jsx)(p.k,{title:"Belum ada aplikasi tambahan",body:"Aplikasi lain akan muncul di sini saat organisasi memberikannya kepada akun Anda."})})})]}),fields:y?(0,b.jsxs)(p.N,{children:[(0,b.jsx)(p.Y,{title:"Aplikasi bidang",subtitle:"Daftar bidang dan status aktif dibaca dari organisasi"}),V?(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.m,{tone:"danger",title:"Bidang belum termuat",children:"Status aplikasi bidang akan tampil setelah berhasil dibaca dari server. Coba lagi beberapa saat lagi."})}):$.length?(0,b.jsx)("div",{className:"grid gap-2 p-3 sm:grid-cols-2",children:$.map(a=>{let d,e=l.j[a.field_key];return(0,b.jsxs)(c.default,{href:(d=l.j[a.field_key],a.route?.startsWith("/app/bidang/")?a.route:d?.appHref??"/app/bidang/"+a.field_key),className:"flex items-start gap-3 rounded-sb-sm border border-line bg-white p-3 transition hover:border-primary-300",children:[(0,b.jsx)(m.w,{icon:e?.icon??"users",accent:e?.accent??"#5d8432"}),(0,b.jsxs)("span",{className:"min-w-0",children:[(0,b.jsx)("span",{className:"block text-[12.5px] font-semibold text-ink",children:a.short_name||a.name}),(0,b.jsx)("span",{className:"mt-0.5 block text-[11px] text-muted",children:a.unit_name??"Unit organisasi"}),(0,b.jsx)("span",{className:"mt-1 inline-block",children:(0,b.jsx)(p.t,{tone:"success",children:"Aktif"})})]})]},a.field_key)})}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.k,{title:"Belum ada bidang yang aktif",body:"Aplikasi bidang akan muncul setelah diaktifkan organisasi dan diberikan kepada akun Anda."})})]}):null,tasks:(0,b.jsxs)(p.N,{children:[(0,b.jsx)(p.Y,{title:"Tugas yang dapat Anda lihat",subtitle:"Data tugas tersimpan pada layanan organisasi"}),T?(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.m,{tone:"danger",title:"Tugas belum termuat",children:"Kami menahan daftar ini sampai data berhasil dibaca, agar Anda tidak melihat informasi yang keliru. Coba lagi beberapa saat lagi."})}):S.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:S.map(a=>(0,b.jsxs)("li",{className:"flex items-start gap-2.5 px-5 py-3",children:[(0,b.jsx)("span",{className:"mt-1.5 h-2 w-2 shrink-0 rounded-full "+(a.is_overdue?"bg-[var(--sb-danger)]":"tinggi"===a.priority?"bg-accent":"bg-primary-400")}),(0,b.jsxs)("div",{className:"min-w-0 flex-1",children:[(0,b.jsx)("div",{className:"text-[12.5px] font-medium leading-snug text-ink",children:a.title}),(0,b.jsxs)("div",{className:"mt-0.5 text-[10.5px] text-muted2",children:[(l.j[a.field_key]?.shortName??a.field_key)+" · "+(a.due_date?(0,L.n)(a.due_date,"short"):"Tanpa tenggat"),a.assignee_label?" · "+a.assignee_label:""]})]}),(0,b.jsx)(p.T,{status:a.is_overdue?"Terlambat":"proses"===a.status?"Proses":"Belum"})]},a.id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.k,{title:"Belum ada tugas terbuka",body:"Semua tugas di lingkup akun ini sudah selesai atau belum ada yang ditugaskan kepada Anda.",action:u?{href:ab,label:"Buka daftar tugas"}:{href:"/app/cepat",label:"Buat tugas"}})}),u?(0,b.jsx)("div",{className:"border-t border-line px-5 py-3",children:(0,b.jsx)(c.default,{href:ab,className:"text-[11.5px] font-semibold text-primary-700",children:"Buka daftar tugas →"})}):null]}),agenda:(0,b.jsxs)(p.N,{children:[(0,b.jsx)(p.Y,{title:"Agenda terdekat",action:w?(0,b.jsx)(c.default,{href:ac,className:"text-[11.5px] font-semibold text-primary-700",children:"Kalender"}):void 0}),X?(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.m,{tone:"danger",title:"Agenda belum termuat",children:"Agenda akan tampil setelah berhasil dibaca dari server. Coba lagi beberapa saat lagi."})}):W.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:W.map(a=>(0,b.jsxs)("li",{className:"px-5 py-3",children:[(0,b.jsxs)("div",{className:"flex items-center justify-between gap-2",children:[(0,b.jsx)("div",{className:"text-[12px] font-medium text-ink",children:a.title}),(0,b.jsx)("span",{className:"shrink-0 text-[10.5px] font-semibold text-accent-700",children:(0,L.n)(a.event_date,"short")})]}),(0,b.jsx)("div",{className:"mt-0.5 text-[10.5px] text-muted2",children:("rapat"===a.kind?"Rapat":"Kegiatan")+(a.time_label?" · "+a.time_label:"")+(a.detail?" · "+a.detail:"")})]},a.kind+a.id))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.k,{title:"Belum ada agenda mendatang",body:"Rapat dan kegiatan yang akan datang akan muncul di sini.",action:w?{href:ac,label:"Buka kalender"}:{href:"/app",label:"Kembali ke beranda"}})})]}),approvals:H?(0,b.jsxs)(p.N,{children:[(0,b.jsx)(p.Y,{title:"Persetujuan",subtitle:"Antrean domain yang memang dapat Anda tinjau"}),Z?(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.m,{tone:"danger",title:"Antrean belum termuat",children:"Kami menahan angka ini sampai berhasil dibaca, agar Anda tidak mengambil keputusan dari data yang keliru."})}):Y.length?(0,b.jsx)("ul",{className:"divide-y divide-line",children:Y.map(a=>(0,b.jsxs)("li",{className:"flex items-center justify-between gap-3 px-5 py-3",children:[(0,b.jsx)(c.default,{href:a.href,className:"text-[12px] font-medium text-ink hover:text-primary-700",children:a.label}),(0,b.jsx)(p.t,{tone:a.count>0?"warning":"neutral",children:a.count})]},a.key))}):(0,b.jsx)("div",{className:"p-4",children:(0,b.jsx)(p.k,{title:"Tidak ada yang menunggu",body:"Semua pengajuan yang menjadi kewenangan Anda sudah diputuskan.",action:{href:"/app/pengurus/persetujuan",label:"Buka kotak persetujuan"}})}),(0,b.jsx)("div",{className:"border-t border-line px-5 py-3",children:(0,b.jsx)(c.default,{href:"/app/pengurus/persetujuan",className:"text-[11.5px] font-semibold text-primary-700",children:"Buka kotak persetujuan →"})})]}):null,notifications:(0,b.jsxs)(p.m,{tone:"info",title:"Notifikasi tugas",children:[(0,b.jsx)(c.default,{href:"/app/notifikasi",className:"font-semibold underline",children:"Buka pusat notifikasi"})," untuk melihat penugasan aktif kepada Anda dan menyimpan status baca di server."]})}})]})}a.s(["default",0,N,"metadata",0,{title:"Beranda Aplikasi"}],95002)},28575,function(a){a.n(a.i(95002))}];

//# sourceMappingURL=src_app_app_%28launcher%29_page_tsx_0ikasl6w3f2el._.js.map