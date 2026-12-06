module.exports=[78072,a=>{"use strict";var b=a.i(37936),c=a.i(66680);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(92949),g=a.i(6197),h=a.i(16988);async function i(a,b,c){let d=(0,h.z)(),e=f.f.createTransport({host:"smtp.gmail.com",port:d.port,secure:465===d.port,requireTLS:!0,tls:{minVersion:"TLSv1.2",rejectUnauthorized:!0},auth:{user:d.user,pass:d.password},connectionTimeout:1e4,greetingTimeout:1e4,socketTimeout:15e3,logger:!1,debug:!1});try{let f=function(a,b,c,d){if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a)||a.length>254||!/^[a-f0-9]{64}$/.test(b)||!/^KMI-\d{4}-\d{6}$/.test(c))throw Error("Invalid partnership inquiry verification message");let e=`${d}/kemitraan/verifikasi/${b}`,f=g.z;return{to:a,subject:"Verifikasi email pengajuan kerja sama — Srikandi Buana",text:`Terima kasih telah mengajukan penjajakan kerja sama kelembagaan kepada Srikandi Buana.

Nomor referensi: ${c}

Buka tautan berikut untuk memverifikasi bahwa Anda memiliki akses ke alamat email ini:
${e}

Tautan berlaku 48 jam dan hanya sekali pakai. Verifikasi email hanya membuktikan kendali atas alamat email — bukan bukti jabatan, mandat, kewenangan lembaga, persetujuan kerja sama, atau status mitra aktif. Pengajuan tetap ditinjau oleh Sekretariat dan bidang terkait.

Jika Anda tidak mengirim pengajuan ini, jangan buka tautan dan abaikan email ini. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. Pengajuan awal tidak memerlukan pembayaran.

${(0,g.I)(d)}`,html:(0,g.O)({origin:d,preheader:"Verifikasi akses email kontak pengajuan kerja sama. Tautan berlaku 48 jam dan sekali pakai.",category:"PENJAJAKAN KERJA SAMA KELEMBAGAAN",contentHtml:`<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Verifikasi email kontak pengajuan kerja sama.</h1><p style="font-size:15px;line-height:1.8">Terima kasih telah mengajukan penjajakan kerja sama kelembagaan kepada Srikandi Buana.</p><p style="font-size:13px;line-height:1.8">Nomor referensi: <strong>${f(c)}</strong></p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:#f4f7f2;border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Tautan berlaku <strong>48 jam</strong> dan hanya <strong>sekali pakai</strong>. Verifikasi email hanya membuktikan kendali atas alamat email — bukan bukti jabatan, mandat, kewenangan lembaga, persetujuan kerja sama, atau status mitra aktif. Pengajuan tetap ditinjau Sekretariat dan bidang terkait.</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0"><tr><td style="border-radius:8px;background:#143d2b"><a href="${f(e)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-weight:bold">Verifikasi alamat email →</a></td></tr></table><p style="font-size:12px;line-height:1.8;color:#647368;word-break:break-all">Jika tombol tidak terbuka, salin tautan ini:<br>${f(e)}</p>`,footerHtml:'<p style="margin:0">Tidak merasa mengajukan kerja sama? Abaikan tautannya. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. <strong>Pengajuan awal tidak memerlukan pembayaran.</strong></p>'})}}(a,b,c,d.origin),h=await e.sendMail({...f,from:{name:"Sekretariat Srikandi Buana",address:d.user}});return h.accepted.some(b=>b.toLowerCase()===a.toLowerCase())&&0===h.rejected.length}catch{return console.warn("[partnership-inquiry-mail] SMTP did not confirm acceptance"),!1}finally{e.close()}}function j(a){return/^[a-f0-9]{64}$/.test(a)?(0,c.createHash)("sha256").update(a).digest("hex"):null}async function k(a){let b=String(a.get("token")??""),c=j(b);if(!c)return void(0,d.redirect)("/kemitraan");let f=!1;try{let a=(0,e.y)();f=(0,e._)(await a`
      UPDATE v9.partnership_inquiries
      SET email_verified_at = now(),
          email_token_hash = NULL,
          email_token_expires_at = NULL,
          updated_at = now()
      WHERE email_token_hash = ${c}
        AND email_verified_at IS NULL
        AND email_token_expires_at > now()
      RETURNING id
    `).length>0}catch{f=!1}(0,d.redirect)(f?"/kemitraan/verifikasi/berhasil":`/kemitraan/verifikasi/${b}`)}async function l(a){let b=j(String(a.get("token")??""));if(!b)return void(0,d.redirect)("/kemitraan");try{let a=(0,e.y)(),d=(0,c.randomBytes)(32).toString("hex"),f=(0,c.createHash)("sha256").update(d).digest("hex"),g=(0,e._)(await a`
      UPDATE v9.partnership_inquiries
      SET email_token_hash = ${f},
          email_token_expires_at = now() + interval '48 hours',
          updated_at = now()
      WHERE email_token_hash = ${b}
        AND email_verified_at IS NULL
        AND updated_at < now() - interval '2 minutes'
      RETURNING email, reference_no
    `)[0];if(g)try{await i(g.email,d,g.reference_no)}catch{}}catch{}(0,d.redirect)("/kemitraan/verifikasi/pengiriman")}(0,a.i(13095).ensureServerEntryExports)([k,l]),(0,b.registerServerReference)(k,"401fa9916a233c22d241951a80470af1cee799b4ce",null),(0,b.registerServerReference)(l,"40ef772269b18b6916a1f7b31635c47d6b29593443",null),a.s(["i",0,l,"f",0,k],78072)}];

//# sourceMappingURL=src_app_actions_partnership-inquiries_ts_1z6w8ip5sxx1c._.js.map