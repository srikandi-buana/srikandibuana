module.exports=[73089,a=>{"use strict";var b=a.i(7997),c=a.i(95936),d=a.i(66680),e=a.i(61469);let f="Sekretariat Srikandi Buana";function g(a){return`${new Date(a).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB`}async function h({params:a}){let i,{token:j}=await a,k=/^[a-f0-9]{64}$/.test(j),l=null,m=null;if(k)try{let a=(0,e.y)(),b=(0,d.createHash)("sha256").update(j).digest("hex"),c=(0,e._)(await a`
        WITH consumed AS (
          UPDATE v9.community_interests
          SET email_verified_at = now(),
              email_token_hash = NULL,
              email_token_expires_at = NULL,
              updated_at = now()
          WHERE email_token_hash = ${b}
            AND email_verified_at IS NULL
            AND email_token_expires_at > now()
          RETURNING reference_no, full_name, email_verified_at
        )
        SELECT reference_no, full_name, to_char(email_verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS email_verified_at FROM consumed
      `);if(c[0]){l="komunitas",i={reference_no:c[0].reference_no,name:c[0].full_name,email_verified_at:c[0].email_verified_at};try{await a`
            INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
            SELECT account.id, 'kmt'
            FROM v9.user_accounts AS account
            INNER JOIN v9.community_interests AS ci ON lower(ci.email) = lower(account.email)
            WHERE ci.reference_no = ${c[0].reference_no}
            ON CONFLICT (user_id) DO NOTHING
          `}catch(a){console.warn("[verifikasi-email] anggota_komunitas belum tercatat",a instanceof Error?a.name:"UnknownError")}}else{let c=(0,e._)(await a`
          WITH consumed AS (
            UPDATE v9.membership_interests
            SET email_verified_at = now(),
                email_token_hash = NULL,
                email_token_expires_at = NULL,
                updated_at = now()
            WHERE email_token_hash = ${b}
              AND email_verified_at IS NULL
              AND email_token_expires_at > now()
            RETURNING reference_no, applicant_name, phone, email, organization_id, email_verified_at
          ),
          propagated AS (
            UPDATE v9.people AS person
            SET email = consumed.email,
                email_verified_at = consumed.email_verified_at,
                updated_at = now()
            FROM consumed
            WHERE lower(person.full_name) = lower(consumed.applicant_name)
              AND person.phone = consumed.phone
              AND EXISTS (
                SELECT 1 FROM v9.memberships AS membership
                WHERE membership.person_id = person.id
                  AND membership.organization_id = consumed.organization_id
              )
            RETURNING person.id
          )
          SELECT reference_no, applicant_name, to_char(email_verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS email_verified_at FROM consumed
        `);c[0]?(l="keanggotaan",i={reference_no:c[0].reference_no,name:c[0].applicant_name,email_verified_at:c[0].email_verified_at}):m="not-found"}}catch{m="error"}else m="invalid";return(0,b.jsxs)("main",{className:"mx-auto max-w-2xl break-words p-6",children:[(0,b.jsx)("img",{src:"/brand/logo-srikandi-buana.png",alt:"Logo Srikandi Buana",width:1200,height:430,style:{width:200,height:"auto",objectFit:"contain"}}),(0,b.jsx)("p",{className:"mt-4 text-sm text-muted",children:"komunitas"===l?"Verifikasi email pendaftaran Kontributor":"Verifikasi email pendaftaran anggota"}),i&&"komunitas"===l?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("h1",{className:"mt-2 text-2xl font-semibold text-emerald-800",children:"Email terverifikasi — Anda tercatat sebagai Kontributor"}),(0,b.jsxs)("section",{className:"mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4",children:[(0,b.jsx)("h2",{className:"font-semibold text-emerald-900",children:"Anda kini otomatis tercatat sebagai Kontributor Srikandi Buana"}),(0,b.jsxs)("p",{className:"mt-2 text-sm leading-relaxed text-emerald-900",children:["Pendaftar: ",(0,b.jsx)("strong",{children:i.name})," — nomor pencatatan ",(0,b.jsx)("strong",{children:i.reference_no}),", diverifikasi pada ",g(i.email_verified_at),"."]})]}),(0,b.jsxs)("p",{className:"mt-4 text-sm leading-relaxed",children:["Status Kontributor ",(0,b.jsx)("strong",{children:"tidak menjadikan Anda anggota resmi"})," organisasi. Anda dapat mengikuti kegiatan dan memberikan kontribusi; untuk menjadi anggota resmi, prosesnya melalui verifikasi dan pengesahan yang berlaku."]}),(0,b.jsxs)("section",{className:"mt-5 rounded-xl border border-line bg-paper p-4",children:[(0,b.jsx)("h2",{className:"font-semibold text-ink",children:"Langkah berikutnya (opsional)"}),(0,b.jsxs)("p",{className:"mt-2 text-sm leading-relaxed text-muted",children:["Langkah lanjutan — Ajukan Keanggotaan Resmi atau Daftar Mitra & Pemangku Kepentingan — dapat diajukan kapan saja melalui"," ",(0,b.jsx)(c.default,{href:"/app/profil",className:"font-semibold text-primary-700 underline",children:"Akun & profil"}),". Pengajuan bersifat opsional, tanpa tenggat."]})]}),(0,b.jsxs)("p",{className:"mt-4 text-sm leading-relaxed text-muted",children:["Diterbitkan oleh ",f,". Butuh bantuan? Hubungi Sekretariat organisasi Anda."]})]}):i?(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("h1",{className:"mt-2 text-2xl font-semibold text-emerald-800",children:"Email terverifikasi"}),(0,b.jsxs)("section",{className:"mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4",children:[(0,b.jsx)("h2",{className:"font-semibold text-emerald-900",children:"Alamat email untuk pengajuan Anda sudah diverifikasi"}),(0,b.jsxs)("p",{className:"mt-2 text-sm leading-relaxed text-emerald-900",children:["Pendaftar: ",(0,b.jsx)("strong",{children:i.name})," — nomor pengajuan ",(0,b.jsx)("strong",{children:i.reference_no}),", diverifikasi pada ",g(i.email_verified_at),"."]})]}),(0,b.jsxs)("p",{className:"mt-4 text-sm leading-relaxed",children:["Verifikasi email ",(0,b.jsx)("strong",{children:"tidak menjadikan Anda anggota aktif"}),". Pengajuan Anda kini masuk peninjauan Bidang Organisasi & Keanggotaan dan Sekretariat; keputusan dan aktivasi keanggotaan dilakukan oleh petugas resmi organisasi."]}),(0,b.jsxs)("p",{className:"mt-3 text-sm leading-relaxed text-muted",children:["Diterbitkan oleh ",f,". Butuh bantuan? Hubungi Sekretariat organisasi Anda."]}),(0,b.jsx)("p",{className:"mt-5",children:(0,b.jsx)(c.default,{href:"/gabung",className:"text-primary-700 underline",children:"Kembali ke halaman pendaftaran"})})]}):(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("h1",{className:"mt-2 text-2xl font-semibold",children:"error"===m?"Verifikasi belum dapat dilakukan":"Tautan tidak berlaku"}),(0,b.jsx)("section",{className:"mt-5 rounded-xl border p-4",children:(0,b.jsx)("p",{className:"text-sm leading-relaxed",children:"error"===m?"Layanan verifikasi gagal membaca data. Ini bukan pernyataan bahwa email Anda tidak terdaftar. Coba kembali atau hubungi Sekretariat.":"Tautan verifikasi ini sudah digunakan, sudah kedaluwarsa (berlaku 48 jam), atau tidak tercatat. Jika Anda sudah pernah berhasil memverifikasi, tidak perlu tindakan lanjutan."})}),(0,b.jsxs)("p",{className:"mt-4 text-sm leading-relaxed text-muted",children:["Jika tautan Anda kedaluwarsa, kirim ulang pengajuan melalui formulir pendaftaran atau hubungi ",f," untuk verifikasi manual. Jangan anggap pendaftaran gagal hanya karena halaman ini."]}),(0,b.jsx)("p",{className:"mt-5",children:(0,b.jsx)(c.default,{href:"/pendaftaran",className:"text-primary-700 underline",children:"Kembali ke halaman pendaftaran"})})]})]})}a.s(["default",0,h,"dynamic",0,"force-dynamic","metadata",0,{title:"Verifikasi Email Pendaftaran",robots:{index:!1,follow:!1}}])},19292,function(a){a.n(a.i(73089))}];

//# sourceMappingURL=src_app_verifikasi-email_%5Btoken%5D_page_tsx_0cf603_h8onmo._.js.map