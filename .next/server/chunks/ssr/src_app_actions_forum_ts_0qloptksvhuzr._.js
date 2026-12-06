module.exports=[94890,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(72288),h=a.i(70852),i=a.i(13095);let j={ok:!1,message:""};function k(a,b,c){let d=String(a??"").trim().slice(0,c);return d.length>=b?d:""}let l=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,m={spam:"Spam",pelecehan:"Pelecehan",data_pribadi:"Data pribadi",informasi_salah:"Informasi menyesatkan",lainnya:"Lainnya"};async function n(){let a=await (0,h.F)();if(!a)return null;let b=await (0,f.k)();return b&&(0,g._)(b,"member:community:moderate")||(0,h.Q)(a.peran)?{userId:a.userId}:null}async function o(){return(0,h.F)()}async function p(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("judul"),8,160),i=k(b.get("isi"),10,8e3),l=k(b.get("kategori"),2,80),m=k(b.get("jenis"),4,20);if(!g||!i||!l)return{...j,message:"Judul (min. 8 karakter), isi (min. 10 karakter), dan kategori wajib diisi."};if(!["diskusi","pengetahuan","kolaborasi"].includes(m))return{...j,message:"Jenis topik tidak dikenal."};let n=(0,e.y)();try{await (0,h.P)({userId:f.userId});let a=(0,e._)(await n`
      SELECT id FROM komunitas.kategori WHERE slug = ${l} LIMIT 1
    `)[0];if(!a)return{...j,message:"Kategori tidak ditemukan."};let b=(0,h.f)(g);if(await n`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.topik:' || ${f.userId}::text))
      ), recent AS (
        SELECT 1 FROM komunitas.topik
        WHERE penulis_id = ${f.userId} AND dibuat_pada > now() - interval '30 seconds'
        LIMIT 1
      )
      INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis)
      SELECT ${a.id}, ${f.userId}, ${b}, ${g}, ${i}, ${m}
      WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
    `,!(0,e._)(await n`
      SELECT id FROM komunitas.topik WHERE slug = ${b} LIMIT 1
    `)[0])return{...j,message:"Tunggu sejenak sebelum membuat topik berikutnya."};(0,c.revalidatePath)("/forum"),(0,d.redirect)(`/forum/topik/${b}`)}catch(a){if(a&&"object"==typeof a&&"digest"in a)throw a;return{...j,message:"Topik belum tersimpan. Silakan coba lagi."}}}async function q(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("isi"),2,8e3),i=k(b.get("topik_slug"),2,120);if(!g||!i)return{...j,message:"Balasan tidak boleh kosong."};let l=(0,e.y)();try{await (0,h.P)({userId:f.userId});let a=(0,e._)(await l`
      SELECT id FROM komunitas.topik WHERE slug = ${i} AND status IN ('aktif', 'terkunci') LIMIT 1
    `)[0];if(!a)return{...j,message:"Topik tidak ditemukan atau sudah ditutup."};return await l`
      WITH lock AS (
        SELECT pg_advisory_xact_lock(hashtext('komunitas.balasan:' || ${f.userId}::text))
      ), recent AS (
        SELECT 1 FROM komunitas.balasan
        WHERE penulis_id = ${f.userId} AND dibuat_pada > now() - interval '15 seconds'
        LIMIT 1
      ), inserted AS (
        INSERT INTO komunitas.balasan (topik_id, penulis_id, isi)
        SELECT ${a.id}, ${f.userId}, ${g}
        WHERE EXISTS (SELECT 1 FROM lock) AND NOT EXISTS (SELECT 1 FROM recent)
        RETURNING id
      )
      UPDATE komunitas.topik
      SET jumlah_balasan = jumlah_balasan + 1, diperbarui_pada = now()
      WHERE id = ${a.id} AND EXISTS (SELECT 1 FROM inserted)
    `,(0,c.revalidatePath)(`/forum/topik/${i}`),{ok:!0,message:"Balasan terkirim."}}catch{return{...j,message:"Balasan belum tersimpan. Silakan coba lagi."}}}async function r(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("topik_id"),4,40),h=k(b.get("judul"),8,160),i=k(b.get("isi"),10,8e3),m="1"===String(b.get("ajukan_ulang")??"");if(!l.test(g)||!h||!i)return{...j,message:"Perubahan belum lengkap. Judul dan isi wajib diisi."};let n=(0,e.y)();try{if(!(0,e._)(await n`
      UPDATE komunitas.topik
      SET judul = ${h}, isi = ${i}, diperbarui_pada = now(),
          status = CASE WHEN ${m} AND status IN ('ditarik', 'ditolak', 'disembunyikan')
                        THEN 'aktif' ELSE status END
      WHERE id = ${g}::uuid AND penulis_id = ${f.userId}
        AND status <> 'dihapus'
      RETURNING id, status
    `)[0])return{...j,message:"Hanya penulis yang dapat menyunting topik ini."};return(0,c.revalidatePath)("/forum"),{ok:!0,message:m?"Topik diperbarui dan diterbitkan ulang.":"Topik diperbarui."}}catch{return{...j,message:"Topik belum tersimpan. Silakan coba lagi."}}}async function s(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("topik_id"),4,40);if(!l.test(g))return{...j,message:"Topik tidak dikenal."};let h=(0,e.y)();try{if(!(0,e._)(await h`
      UPDATE komunitas.topik SET status = 'ditarik', diperbarui_pada = now()
      WHERE id = ${g}::uuid AND penulis_id = ${f.userId} AND status IN ('aktif', 'terkunci')
      RETURNING id
    `)[0])return{...j,message:"Hanya penulis yang dapat menarik topik ini."};return(0,c.revalidatePath)("/forum"),{ok:!0,message:"Topik ditarik dari forum."}}catch{return{...j,message:"Topik belum tertarik. Silakan coba lagi."}}}async function t(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("balasan_id"),4,40),h=k(b.get("isi"),2,8e3),i=k(b.get("topik_slug"),2,120),m="1"===String(b.get("ajukan_ulang")??"");if(!l.test(g)||!h)return{...j,message:"Balasan tidak boleh kosong."};let n=(0,e.y)();try{if(!(0,e._)(await n`
      UPDATE komunitas.balasan
      SET isi = ${h}, diubah_pada = now(),
          status = CASE WHEN ${m} AND status IN ('ditarik', 'ditolak', 'disembunyikan')
                        THEN 'aktif' ELSE status END
      WHERE id = ${g}::uuid AND penulis_id = ${f.userId} AND status <> 'dihapus'
      RETURNING id
    `)[0])return{...j,message:"Hanya penulis yang dapat menyunting balasan ini."};return(0,c.revalidatePath)(`/forum/topik/${i}`),{ok:!0,message:m?"Balasan diperbarui dan diterbitkan ulang.":"Balasan diperbarui."}}catch{return{...j,message:"Balasan belum tersimpan. Silakan coba lagi."}}}async function u(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("balasan_id"),4,40),h=k(b.get("topik_slug"),2,120);if(!l.test(g))return{...j,message:"Balasan tidak dikenal."};let i=(0,e.y)();try{if(!(0,e._)(await i`
      UPDATE komunitas.balasan SET status = 'ditarik', diubah_pada = now()
      WHERE id = ${g}::uuid AND penulis_id = ${f.userId} AND status = 'aktif'
      RETURNING id
    `)[0])return{...j,message:"Hanya penulis yang dapat menarik balasan ini."};return(0,c.revalidatePath)(`/forum/topik/${h}`),{ok:!0,message:"Balasan ditarik."}}catch{return{...j,message:"Balasan belum tertarik. Silakan coba lagi."}}}async function v(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("target_type"),4,10),h=k(b.get("target_id"),4,40),i=k(b.get("alasan"),3,20),n=String(b.get("detail")??"").trim().slice(0,1500),p=k(b.get("topik_slug"),2,120);if(!["topik","balasan"].includes(g)||!l.test(h)||!(i in m))return{...j,message:"Laporan belum lengkap."};let q=(0,e.y)();try{return await q`
      WITH inserted AS (
        INSERT INTO komunitas.laporan (topik_id, balasan_id, pelapor_id, alasan, detail)
        VALUES (
          CASE WHEN ${g} = 'topik' THEN ${h}::uuid ELSE NULL END,
          CASE WHEN ${g} = 'balasan' THEN ${h}::uuid ELSE NULL END,
          ${f.userId}, ${m[i]}, NULLIF(${n}, '')
        )
        RETURNING id, topik_id, balasan_id, alasan
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${f.userId}, 'forum.laporan.dibuat', 'forum_laporan', id::text,
          jsonb_build_object('topik_id', topik_id, 'balasan_id', balasan_id, 'alasan', alasan)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `,p&&(0,c.revalidatePath)(`/forum/topik/${p}`),{ok:!0,message:"Laporan terkirim. Pengurus akan menindaklanjuti."}}catch(b){let a=b instanceof Error?b.message.toLowerCase():"";if(a.includes("from another author only"))return{...j,message:"Anda tidak dapat melaporkan konten milik sendiri."};if(a.includes("laporan_topik_pelapor_once")||a.includes("laporan_balasan_pelapor_once"))return{...j,message:"Anda sudah melaporkan konten ini."};return{...j,message:"Laporan belum terkirim. Silakan coba lagi."}}}async function w(a,b){let f=await o();f||(0,d.redirect)("/masuk");let g=k(b.get("target_type"),4,10),h=k(b.get("target_id"),4,40),i=k(b.get("topik_slug"),2,120);if(!["topik","balasan"].includes(g)||!l.test(h))return j;let m=(0,e.y)();try{return"topik"===g?(0,e._)(await m`
        DELETE FROM komunitas.suka
        WHERE topik_id = ${h}::uuid AND pengguna_id = ${f.userId}
        RETURNING id
      `)[0]||await m`
          INSERT INTO komunitas.suka (topik_id, pengguna_id) VALUES (${h}::uuid, ${f.userId})
          ON CONFLICT (topik_id, pengguna_id) WHERE topik_id IS NOT NULL DO NOTHING
        `:(0,e._)(await m`
        DELETE FROM komunitas.suka
        WHERE balasan_id = ${h}::uuid AND pengguna_id = ${f.userId}
        RETURNING id
      `)[0]||await m`
          INSERT INTO komunitas.suka (balasan_id, pengguna_id) VALUES (${h}::uuid, ${f.userId})
          ON CONFLICT (balasan_id, pengguna_id) WHERE balasan_id IS NOT NULL DO NOTHING
        `,i&&(0,c.revalidatePath)(`/forum/topik/${i}`),{ok:!0,message:""}}catch{return j}}async function x(a,b){let d=await n();if(!d)return{...j,message:"Hanya pengurus yang dapat memoderasi."};let f=k(b.get("topik_id"),4,40),g=k(b.get("keputusan"),4,20),h=String(b.get("catatan_moderasi")??"").trim().slice(0,1e3),i=k(b.get("topik_slug"),2,120),m={aktif:"aktif",disembunyikan:"disembunyikan",ditolak:"ditolak",dihapus:"dihapus"};if(!l.test(f)||!(g in m))return{...j,message:"Keputusan moderasi tidak dikenal."};let o=(0,e.y)();try{if(!(0,e._)(await o`
      WITH updated AS (
        UPDATE komunitas.topik
        SET status = ${m[g]},
            catatan_moderasi = NULLIF(${h}, ''),
            dimoderasi_oleh = ${d.userId},
            diperbarui_pada = now()
        WHERE id = ${f}::uuid AND penulis_id <> ${d.userId}
        RETURNING id, status, catatan_moderasi
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${d.userId}, 'forum.topik.dimoderasi', 'forum_topik', id::text,
          jsonb_build_object('status', status, 'catatan_moderasi', catatan_moderasi)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `)[0])return{...j,message:"Moderator tidak boleh memoderasi konten miliknya sendiri."};return(0,c.revalidatePath)("/forum"),i&&(0,c.revalidatePath)(`/forum/topik/${i}`),{ok:!0,message:"Keputusan moderasi tersimpan."}}catch(a){if((a instanceof Error?a.message.toLowerCase():"").includes("own community topic"))return{...j,message:"Moderator tidak boleh memoderasi konten miliknya sendiri."};return{...j,message:"Keputusan belum tersimpan. Silakan coba lagi."}}}async function y(a,b){let d=await n();if(!d)return{...j,message:"Hanya pengurus yang dapat memoderasi."};let f=k(b.get("balasan_id"),4,40),g=k(b.get("keputusan"),4,20),h=String(b.get("catatan_moderasi")??"").trim().slice(0,1e3),i=k(b.get("topik_slug"),2,120),m={aktif:"aktif",disembunyikan:"disembunyikan",ditolak:"ditolak",dihapus:"dihapus"};if(!l.test(f)||!(g in m))return{...j,message:"Keputusan moderasi tidak dikenal."};let o=(0,e.y)();try{if(!(0,e._)(await o`
      WITH updated AS (
        UPDATE komunitas.balasan
        SET status = ${m[g]},
            catatan_moderasi = NULLIF(${h}, ''),
            dimoderasi_oleh = ${d.userId},
            diubah_pada = now()
        WHERE id = ${f}::uuid AND penulis_id <> ${d.userId}
        RETURNING id, status, catatan_moderasi
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${d.userId}, 'forum.balasan.dimoderasi', 'forum_balasan', id::text,
          jsonb_build_object('status', status, 'catatan_moderasi', catatan_moderasi)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `)[0])return{...j,message:"Moderator tidak boleh memoderasi konten miliknya sendiri."};return i&&(0,c.revalidatePath)(`/forum/topik/${i}`),{ok:!0,message:"Keputusan moderasi tersimpan."}}catch(a){if((a instanceof Error?a.message.toLowerCase():"").includes("own community reply"))return{...j,message:"Moderator tidak boleh memoderasi konten miliknya sendiri."};return{...j,message:"Keputusan belum tersimpan. Silakan coba lagi."}}}async function z(a,b){let d=await n();if(!d)return{...j,message:"Hanya pengurus yang dapat menindak laporan."};let f=k(b.get("laporan_id"),4,40),g=k(b.get("status"),4,20);if(!l.test(f)||!["diproses","selesai"].includes(g))return{...j,message:"Tindakan tidak dikenal."};let h=(0,e.y)();try{if(!(0,e._)(await h`
      WITH updated AS (
        UPDATE komunitas.laporan
        SET status = ${g}, ditindak_pada = now(), ditindak_oleh = ${d.userId}
        WHERE id = ${f}::uuid AND status <> 'selesai'
          AND pelapor_id <> ${d.userId}
          AND COALESCE(topik_id, balasan_id) NOT IN (
            SELECT id FROM komunitas.topik WHERE penulis_id = ${d.userId}
            UNION
            SELECT id FROM komunitas.balasan WHERE penulis_id = ${d.userId}
          )
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${d.userId}, 'forum.laporan.ditindak', 'forum_laporan', id::text,
          jsonb_build_object('status', ${g})
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `)[0])return{...j,message:"Laporan tidak dapat ditindak — mungkin Anda pelapor atau penulis kontennya."};return(0,c.revalidatePath)("/forum/laporan"),{ok:!0,message:"selesai"===g?"Laporan diselesaikan.":"Laporan sedang diproses."}}catch(a){if((a instanceof Error?a.message.toLowerCase():"").includes("own community report"))return{...j,message:"Pelapor tidak boleh meninjau laporannya sendiri."};return{...j,message:"Tindakan belum tersimpan. Silakan coba lagi."}}}(0,i.ensureServerEntryExports)([p,q,r,s,t,u,v,w,x,y,z]),(0,b.registerServerReference)(p,"608c8cf4c379b7c382ad2250eb7380cfb1ab647e00",null),(0,b.registerServerReference)(q,"60d39fa73ba8d53ef277c73e77b8ac65617c25e5c2",null),(0,b.registerServerReference)(r,"6022daeae8a0ed32c5ebde4d6b45710675c14c583f",null),(0,b.registerServerReference)(s,"60e3b2e511b8da736aa10547931ed0d3a79ee003fa",null),(0,b.registerServerReference)(t,"6089df84717fabe67a729cc1aaac9ea00c7caeb37a",null),(0,b.registerServerReference)(u,"60740a3e1eb8a28152a2e96c9eb47f9c4e8d5f77fb",null),(0,b.registerServerReference)(v,"60c7ebf69f2de063993eeea94ce040892367c22b7f",null),(0,b.registerServerReference)(w,"6078222b845c9863a0003b1c58220ed1d0c6b1ceeb",null),(0,b.registerServerReference)(x,"601875bdaca5f95024e46d804cc806bf7a970dfa93",null),(0,b.registerServerReference)(y,"602412ba226ffe00a0cb27dd86d7e53f28a5b7ee07",null),(0,b.registerServerReference)(z,"60272dc5106199c5c674c3bf0fd9897010815a4afd",null),a.s(["R",0,q,"a",0,p,"t",0,v,"b",0,y,"C",0,x,"r",0,u,"V",0,s,"p",0,z,"W",0,w,"$",0,t,"c",0,r])}];

//# sourceMappingURL=src_app_actions_forum_ts_0qloptksvhuzr._.js.map