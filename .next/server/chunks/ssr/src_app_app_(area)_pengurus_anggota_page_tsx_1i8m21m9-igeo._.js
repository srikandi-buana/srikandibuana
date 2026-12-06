module.exports=[61539,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(88729),e=a.i(86126),f=a.i(58100),g=a.i(40446),h=a.i(61469),i=a.i(49529);async function j(){let a=await (0,i.H)("organization:read"),j=(0,h.y)(),[k,l]=await Promise.all([j`
      SELECT
        (SELECT count(*)::int
          FROM v9.memberships AS membership
          INNER JOIN v9.people AS person
            ON person.id = membership.person_id
            AND person.status = 'active'
          WHERE membership.organization_id = ${a.organizationId}
            AND membership.status = 'active'
            AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
        ) AS active_count,
        (SELECT count(*)::int FROM v9.memberships WHERE organization_id = ${a.organizationId} AND status = 'pending') AS pending_count,
        (SELECT count(*)::int FROM v9.memberships WHERE organization_id = ${a.organizationId} AND status = 'inactive') AS inactive_count,
        (SELECT count(*)::int FROM v9.memberships WHERE organization_id = ${a.organizationId} AND status = 'left') AS left_count,
        (SELECT count(*)::int FROM v9.field_applications WHERE organization_id = ${a.organizationId} AND is_enabled = true) AS field_count
    `,j`
      SELECT
        membership.id::text AS id,
        person.full_name,
        membership.member_number,
        unit.name AS unit_name,
        person.village,
        membership.valid_from
      FROM v9.memberships AS membership
      INNER JOIN v9.people AS person ON person.id = membership.person_id
      LEFT JOIN v9.organization_units AS unit
        ON unit.id = membership.unit_id
        AND unit.organization_id = membership.organization_id
      WHERE membership.organization_id = ${a.organizationId}
        AND membership.status = 'active'
        AND person.status = 'active'
        AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
        AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
      ORDER BY membership.created_at DESC
      LIMIT 50
    `]),m=(0,h._)(k)[0]??{active_count:0,pending_count:0,inactive_count:0,left_count:0,field_count:0},n=(0,h._)(l);return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(g.K,{eyebrow:"Pengurus Harian",title:"Anggota & keanggotaan",description:"Ringkasan status keanggotaan organisasi. Pengurus membaca data; pencatatan induk dan aktivasi resmi dilakukan Sekretariat.",actions:(0,b.jsx)(c.default,{href:"/app/sekretariat/anggota",className:"sb-btn sb-btn-outline",children:"Buka Buku Induk"})}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsx)(g.N,{children:(0,b.jsxs)("div",{className:"flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between",children:[(0,b.jsxs)("div",{className:"flex items-start gap-3",children:[(0,b.jsx)("span",{className:"mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface2 text-primary",children:(0,b.jsx)(e.f,{size:17,"aria-hidden":"true"})}),(0,b.jsxs)("div",{children:[(0,b.jsx)("h2",{className:"text-[13px] font-semibold text-ink",children:"Ruang komunitas"}),(0,b.jsx)("p",{className:"mt-0.5 text-[11.5px] leading-relaxed text-muted",children:"Diskusi terbuka untuk seluruh pengguna terdaftar berlangsung di Ruang komunitas. Anda dapat memantau percakapan dan menindaklanjuti laporan dari sana."})]})]}),(0,b.jsx)(c.default,{href:"/forum",className:"sb-btn sb-btn-primary !h-8.5 shrink-0 px-3.5 text-[11.5px]",children:"Buka Ruang komunitas"})]})})}),(0,b.jsx)("div",{className:"mt-5",children:(0,b.jsxs)(g.N,{children:[(0,b.jsx)(g.Y,{title:"Anggota aktif terbaru",subtitle:`${n.length} dari ${m.active_count} catatan aktif ditampilkan`,action:(0,b.jsx)(g.t,{tone:"neutral",children:"Baca saja"})}),n.length?(0,b.jsx)("div",{className:"sb-scroll",children:(0,b.jsxs)("table",{className:"sb-table min-w-[760px]",children:[(0,b.jsx)("thead",{children:(0,b.jsxs)("tr",{children:[(0,b.jsx)("th",{children:"Nama"}),(0,b.jsx)("th",{children:"Nomor anggota"}),(0,b.jsx)("th",{children:"Lingkup bidang"}),(0,b.jsx)("th",{children:"Desa"}),(0,b.jsx)("th",{children:"Aktif sejak"})]})}),(0,b.jsx)("tbody",{children:n.map(a=>(0,b.jsxs)("tr",{children:[(0,b.jsx)("td",{className:"font-semibold text-ink",children:a.full_name}),(0,b.jsx)("td",{className:"font-mono text-[11px] text-muted",children:a.member_number??"Belum ditetapkan"}),(0,b.jsx)("td",{className:"text-muted",children:a.unit_name??"Belum ditetapkan"}),(0,b.jsx)("td",{className:"text-muted",children:a.village??"Belum tercatat"}),(0,b.jsx)("td",{className:"whitespace-nowrap text-muted",children:(0,b.jsxs)("span",{className:"inline-flex items-center gap-1.5",children:[(0,b.jsx)(d.f,{size:11}),function(a){if(!a)return"Belum ditetapkan";let b=new Date(a);return Number.isNaN(b.getTime())?a:new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeZone:"Asia/Jakarta"}).format(b)}(a.valid_from)]})})]},a.id))})]})}):(0,b.jsxs)("div",{className:"px-5 py-12 text-center",children:[(0,b.jsx)(f.f,{size:27,className:"mx-auto text-muted2"}),(0,b.jsx)("h2",{className:"mt-3 text-[14px] font-semibold text-ink",children:"Belum ada anggota aktif"}),(0,b.jsx)("p",{className:"mt-1 text-[12px] text-muted",children:"Ringkasan akan terisi dari data keanggotaan yang diaktifkan Sekretariat."})]}),(0,b.jsx)("div",{className:"border-t border-line px-4 py-3 text-[11.5px] text-muted",children:"Untuk verifikasi, penomoran, dan perubahan status, gunakan Buku Induk di Sekretariat."})]})}),(0,b.jsx)(g.I,{title:"Ringkasan keanggotaan",subtitle:"Angka ringkas dengan arah tindak lanjut — kelola data resmi melalui Buku Induk.",items:[{label:"Anggota aktif",value:m.active_count,note:"Catatan resmi berstatus aktif",href:"/app/sekretariat/anggota",action:"Buka Buku Induk"},{label:"Menunggu verifikasi",value:m.pending_count,note:"Perlu keputusan Sekretariat",href:"/app/sekretariat/anggota?status=menunggu",action:"Proses verifikasi"},{label:"Nonaktif",value:m.inactive_count,note:"Riwayat tetap tersimpan",href:"/app/sekretariat/anggota",action:"Periksa riwayat nonaktif"},{label:"Aplikasi Bidang",value:m.field_count,note:"Terdaftar pada organisasi",href:"/app/pengurus/bidang",action:"Buka Lintas Bidang"}]})]})}a.s(["default",0,j,"metadata",0,{title:"Anggota & Keanggotaan"}])},98008,function(a){a.n(a.i(61539))}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_anggota_page_tsx_1i8m21m9-igeo._.js.map