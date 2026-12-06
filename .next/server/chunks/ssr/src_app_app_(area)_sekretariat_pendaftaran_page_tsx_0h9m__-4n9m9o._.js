module.exports=[68312,a=>{"use strict";var b=a.i(7997),c=a.i(49529),d=a.i(61469),e=a.i(40446);async function f(){let a=await (0,c.H)("secretariat:read"),f=(0,d.y)(),[g,h,i]=await Promise.all([f`
      SELECT id::text AS id, reference_no, applicant_name AS label,
        coalesce(interest_area, '-') AS detail, status, created_at::text AS created_at
      FROM v9.membership_interests
      WHERE organization_id = ${a.organizationId}
      ORDER BY created_at DESC LIMIT 20
    `,f`
      SELECT id::text AS id, reference_no, full_name AS label,
        participation_area AS detail, status, created_at::text AS created_at,
        (email_verified_at IS NOT NULL) AS email_verified
      FROM v9.community_interests
      WHERE organization_id = ${a.organizationId}
      ORDER BY created_at DESC LIMIT 20
    `,f`
      SELECT id::text AS id, reference_no, institution_name AS label,
        institution_type || ' · ' || working_area AS detail, status, created_at::text AS created_at
      FROM v9.stakeholder_interests
      WHERE organization_id = ${a.organizationId}
      ORDER BY created_at DESC LIMIT 20
    `]),j=[{key:"keanggotaan",title:"Keanggotaan Resmi",subtitle:"Pengajuan formal — verifikasi, peninjauan, dan pengesahan mengikuti proses organisasi.",rows:(0,d._)(g),empty:"Belum ada pengajuan keanggotaan",emptyBody:"Pengajuan keanggotaan resmi akan tercatat di sini beserta status peninjauannya."},{key:"komunitas",title:"Kontributor & Partisipasi",subtitle:"Formulir berjenjang langkah 1 — otomatis tercatat setelah verifikasi email; bukan keanggotaan resmi.",rows:(0,d._)(h),empty:"Belum ada minat partisipasi",emptyBody:"Minat partisipasi Kontributor akan tercatat di sini untuk diundang ke kegiatan."},{key:"mitra",title:"Mitra & Pemangku Kepentingan",subtitle:"Rekam kelembagaan terpisah — bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen.",rows:(0,d._)(i),empty:"Belum ada pengajuan mitra",emptyBody:"Pengajuan keterlibatan lembaga akan tercatat di sini untuk ditinjau tim kemitraan."}];return(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(e.K,{eyebrow:"Sekretariat",title:"Pendaftaran",description:"Tiga bentuk keterlibatan yang dicatat terpisah: keanggotaan resmi, kontributor & partisipasi, serta mitra & pemangku kepentingan."}),(0,b.jsx)("div",{className:"mt-5 grid gap-4",children:j.map(a=>(0,b.jsxs)(e.N,{children:[(0,b.jsx)(e.Y,{title:a.title,subtitle:a.subtitle}),a.rows.length?(0,b.jsx)("div",{className:"divide-y divide-line",children:a.rows.map(a=>{let c,d;return(0,b.jsxs)("article",{className:"flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5",children:[(0,b.jsx)("span",{className:"font-mono text-[10px] text-muted2",children:a.reference_no}),(0,b.jsx)("span",{className:"text-[12.5px] font-semibold text-ink",children:a.label}),(0,b.jsx)("span",{className:"text-[10.5px] text-muted",children:a.detail}),(0,b.jsx)(e.t,{tone:"ditindaklanjuti"===(c=a.status)?"success":"arsip"===c?"neutral":"warning",children:"ditindaklanjuti"===(d=a.status)?"Ditindaklanjuti":"arsip"===d?"Diarsipkan":"Baru"}),"boolean"==typeof a.email_verified?(0,b.jsx)(e.t,{tone:a.email_verified?"success":"warning",children:a.email_verified?"Email terverifikasi":"Menunggu verifikasi email"}):null,(0,b.jsx)("span",{className:"ml-auto text-[10px] text-muted2",children:a.created_at})]},a.id)})}):(0,b.jsx)("div",{className:"px-5 py-8",children:(0,b.jsx)(e.k,{title:a.empty,body:a.emptyBody})})]},a.key))})]})}a.s(["default",0,f,"dynamic",0,"force-dynamic"])},91080,function(a){a.n(a.i(68312))}];

//# sourceMappingURL=src_app_app_%28area%29_sekretariat_pendaftaran_page_tsx_0h9m__-4n9m9o._.js.map