module.exports=[10848,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(61469),e=a.i(13306),f=a.i(92949),g=a.i(6197),h=a.i(16988);async function i(a,b){let c=(0,h.z)(),d=f.f.createTransport({host:"smtp.gmail.com",port:c.port,secure:465===c.port,requireTLS:!0,tls:{minVersion:"TLSv1.2",rejectUnauthorized:!0},auth:{user:c.user,pass:c.password},connectionTimeout:1e4,greetingTimeout:1e4,socketTimeout:15e3,logger:!1,debug:!1});try{let e=function(a,b,c){if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a)||a.length>254||!/^[a-f0-9]{64}$/.test(b))throw Error("Invalid password reset message");let d=`${c}/reset-sandi/${b}`,e=g.z;return{to:a,subject:"Pengaturan ulang kata sandi — Srikandi Buana",text:`Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda.

Buka tautan berikut untuk membuat kata sandi baru:
${d}

Tautan berlaku 2 jam dan hanya sekali pakai. Jika Anda tidak merasa meminta pengaturan ulang, abaikan email ini — kata sandi Anda tidak berubah — dan segera hubungi Sekretariat bila ragu. Petugas tidak pernah meminta kata sandi Anda.

${(0,g.I)(c)}`,html:(0,g.O)({origin:c,preheader:"Tautan pengaturan ulang kata sandi akun Anda. Berlaku 2 jam, sekali pakai.",category:"KEAMANAN AKUN",contentHtml:`<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Pengaturan ulang kata sandi</h1><p style="font-size:15px;line-height:1.8">Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda. Buka tautan berikut untuk membuat kata sandi baru.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:#f4f7f2;border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Tautan berlaku <strong>2 jam</strong> dan hanya <strong>sekali pakai</strong>.</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0"><tr><td style="border-radius:8px;background:#143d2b"><a href="${e(d)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-bold">Atur ulang kata sandi →</a></td></tr></table><p style="font-size:12px;line-height:1.8;color:#647368;word-break:break-all">Jika tombol tidak terbuka, salin tautan ini:<br>${e(d)}</p>`,footerHtml:'<p style="margin:0">Tidak merasa meminta pengaturan ulang? Abaikan email ini — kata sandi Anda tidak berubah — dan hubungi Sekretariat bila ragu. <strong>Petugas tidak pernah meminta kata sandi Anda.</strong></p>'})}}(a,b,c.origin),f=await d.sendMail({...e,from:{name:"Sekretariat Srikandi Buana",address:c.user}});return f.accepted.some(b=>b.toLowerCase()===a.toLowerCase())&&0===f.rejected.length}catch{return console.warn("[password-reset-mail] SMTP did not confirm acceptance"),!1}finally{d.close()}}var j=a.i(13095);let k=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;async function l(a,b){let e=String(b.get("email")??"").trim().toLowerCase();if(!k.test(e)||e.length>254)return{ok:!1,message:"Alamat email tidak valid."};try{let a=(0,d.y)(),b=(0,c.randomBytes)(32).toString("hex"),f=(0,c.createHash)("sha256").update(b).digest("hex"),g=await a`
      WITH target AS (
        SELECT id FROM v9.user_accounts
        WHERE lower(email) = ${e} AND status = 'active'
        LIMIT 1
      )
      INSERT INTO v9.password_reset_tokens (account_id, token_hash, expires_at)
      SELECT id, ${f}, now() + interval '2 hours' FROM target
      RETURNING account_id
    `;if(Array.isArray(g)&&g.length>0)try{await i(e,b)}catch{}return{ok:!0,message:"Bila alamat email tersebut terdaftar, tautan pengaturan ulang kata sandi telah dikirim. Tautan berlaku 2 jam dan hanya sekali pakai. Periksa kotak masuk atau folder spam Anda."}}catch(a){return console.error("[lupa-sandi] Request failed:",a),{ok:!1,message:"Permintaan belum dapat diproses saat ini. Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat."}}}async function m(a,b){let f=String(b.get("token")??""),g=String(b.get("password")??""),h=String(b.get("password_confirmation")??"");if(!/^[a-f0-9]{64}$/.test(f))return{ok:!1,message:"Tautan pengaturan ulang tidak valid."};if(g.length<12||g.length>256)return{ok:!1,message:"Kata sandi minimal 12 karakter."};if(g!==h)return{ok:!1,message:"Ulangi kata sandi harus sama persis."};try{let a=await (0,e.Z)(g),b=(0,c.createHash)("sha256").update(f).digest("hex"),h=(0,d.y)(),i=await h`
      WITH consumed AS (
        UPDATE v9.password_reset_tokens
        SET used_at = now()
        WHERE token_hash = ${b}
          AND used_at IS NULL
          AND expires_at > now()
        RETURNING account_id
      )
      UPDATE v9.user_accounts u
      SET password_hash = ${a},
          password_changed_at = now(),
          must_change_password = false,
          updated_at = now()
      FROM consumed
      WHERE u.id = consumed.account_id
      RETURNING u.id
    `;if(!(Array.isArray(i)&&i.length>0))return{ok:!1,message:"Tautan pengaturan ulang tidak valid atau sudah kedaluwarsa. Ajukan ulang melalui Lupa sandi."};try{let a=i[0].id;await h`DELETE FROM v9.sessions WHERE user_id = ${a}`}catch{}return{ok:!0,message:"Kata sandi berhasil diubah. Silakan masuk dengan kata sandi baru Anda."}}catch(a){return console.error("[reset-sandi] Reset failed:",a),{ok:!1,message:"Kata sandi belum dapat diubah saat ini. Silakan coba lagi; bila gangguan berlanjut, hubungi Sekretariat."}}}(0,j.ensureServerEntryExports)([l,m]),(0,b.registerServerReference)(l,"6015d2cca26b81c1fdf198c23f6e6bdcbc27b946fb",null),(0,b.registerServerReference)(m,"600d7496dbd96b3fddbe27ca7615bdc81e566b7a07",null),a.s(["e",0,l,"O",0,m],10848)}];

//# sourceMappingURL=src_app_actions_lupa-sandi_ts_0tpvw24lsa8jo._.js.map