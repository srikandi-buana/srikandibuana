module.exports=[70852,a=>{"use strict";var b=a.i(66680),c=a.i(5246),d=a.i(61469);a.i(49529);var e=a.i(72288);async function f(){let a=await (0,c.cookies)(),f=a.get(e.J)?.value;if(!f)return null;let g=(0,b.createHash)("sha256").update(f).digest("hex"),h=(0,d.y)(),i=(0,d._)(await h`
    SELECT
      account.id AS user_id,
      COALESCE(person.full_name, account.email) AS name,
      account.email,
      EXISTS (SELECT 1 FROM komunitas.anggota_komunitas AS a WHERE a.user_id = account.id) AS is_anggota,
      (SELECT a.peran FROM komunitas.anggota_komunitas AS a WHERE a.user_id = account.id) AS peran
    FROM v9.sessions AS session
    INNER JOIN v9.user_accounts AS account ON account.id = session.user_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE session.token_hash = ${g}
      AND session.expires_at > now()
      AND account.status = 'active'
    LIMIT 1
  `)[0];return i?{userId:i.user_id,name:i.name,email:i.email,isAnggota:i.is_anggota,peran:i.peran}:null}async function g(a){let b=(0,d.y)();a.userId?await b`
      INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
      VALUES (${a.userId}, 'kmt')
      ON CONFLICT (user_id) DO NOTHING
    `:a.email&&await b`
      INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
      SELECT account.id, 'kmt' FROM v9.user_accounts AS account
      WHERE lower(account.email) = lower(${a.email})
      ON CONFLICT (user_id) DO NOTHING
    `}async function h(a="terbaru"){let b,c=(0,d.y)(),e=(0,d._)(await c`
    SELECT
      topik.slug, topik.judul,
      COALESCE(person.full_name, account.email) AS penulis,
      kategori.nama AS kategori, kategori.slug AS kategori_slug,
      topik.jenis,
      to_char(topik.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS dibuat_pada,
      topik.jumlah_balasan, topik.jumlah_dilihat,
      (SELECT to_char(b.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI')
         FROM komunitas.balasan AS b WHERE b.topik_id = topik.id AND b.status = 'aktif'
         ORDER BY b.dibuat_pada DESC LIMIT 1) AS aktivitas_terakhir,
      (SELECT COALESCE(p2.full_name, a2.email)
         FROM komunitas.balasan AS b
         INNER JOIN v9.user_accounts AS a2 ON a2.id = b.penulis_id
         LEFT JOIN v9.people AS p2 ON p2.id = a2.person_id
         WHERE b.topik_id = topik.id AND b.status = 'aktif'
         ORDER BY b.dibuat_pada DESC LIMIT 1) AS penulis_terakhir
    FROM komunitas.topik AS topik
    INNER JOIN komunitas.kategori AS kategori ON kategori.id = topik.kategori_id
    INNER JOIN v9.user_accounts AS account ON account.id = topik.penulis_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE topik.status = 'aktif'
    ORDER BY topik.dibuat_pada DESC
    LIMIT 24
  `),f=(0,d._)(await c`
    SELECT k.slug, k.nama, k.deskripsi, k.ikon,
      (SELECT count(*) FROM komunitas.topik AS t WHERE t.kategori_id = k.id AND t.status = 'aktif') AS jumlah_topik
    FROM komunitas.kategori AS k
    ORDER BY k.urutan, k.nama
  `),g=(0,d._)(await c`
    SELECT
      (SELECT count(*) FROM komunitas.topik WHERE status = 'aktif') AS topik,
      (SELECT count(*) FROM komunitas.balasan WHERE status = 'aktif') AS balasan,
      (SELECT count(*) FROM komunitas.anggota_komunitas) AS anggota,
      (SELECT count(*) FROM komunitas.kategori) AS kategori
  `);return{statistik:{totalTopik:Number(g[0]?.topik??0),totalBalasan:Number(g[0]?.balasan??0),totalAnggota:Number(g[0]?.anggota??0),totalKategori:Number(g[0]?.kategori??0)},kategori:f.map(a=>({slug:a.slug,nama:a.nama,deskripsi:a.deskripsi,ikon:a.ikon,jumlahTopik:Number(a.jumlah_topik)})),topik:(b=[...e],"terpopuler"===a?b.sort((a,b)=>b.jumlah_dilihat-a.jumlah_dilihat):"belum"===a?b.sort((a,b)=>a.jumlah_balasan-b.jumlah_balasan):b).slice(0,6).map(a=>({slug:a.slug,judul:a.judul,penulis:a.penulis,kategori:a.kategori,kategoriSlug:a.kategori_slug,jenis:a.jenis,waktu:a.dibuat_pada,balasan:Number(a.jumlah_balasan),dilihat:Number(a.jumlah_dilihat),aktivitasTerakhir:a.aktivitas_terakhir??"",penulisTerakhir:a.penulis_terakhir}))}}async function i(a,b){let c=(0,d.y)(),e=(0,d._)(await c`
    SELECT
      topik.id, topik.slug, topik.judul, topik.isi,
      COALESCE(person.full_name, account.email) AS penulis,
      topik.penulis_id,
      kategori.nama AS kategori, kategori.slug AS kategori_slug,
      topik.jenis, topik.status, topik.catatan_moderasi,
      to_char(topik.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      topik.jumlah_dilihat,
      (SELECT count(*) FROM komunitas.suka AS s WHERE s.topik_id = topik.id) AS jumlah_suka,
      (SELECT count(*) > 0 FROM komunitas.suka AS s
        WHERE s.topik_id = topik.id AND s.pengguna_id = ${b??null}::uuid) AS disukai_saya
    FROM komunitas.topik AS topik
    INNER JOIN komunitas.kategori AS kategori ON kategori.id = topik.kategori_id
    INNER JOIN v9.user_accounts AS account ON account.id = topik.penulis_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE topik.slug = ${a}
    LIMIT 1
  `)[0];if(!e)return null;"aktif"===e.status&&await c`
      UPDATE komunitas.topik SET jumlah_dilihat = jumlah_dilihat + 1
      WHERE id = ${e.id}
    `;let f=(0,d._)(await c`
    SELECT
      b.id,
      COALESCE(person.full_name, account.email) AS penulis,
      b.penulis_id,
      b.isi,
      to_char(b.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
      b.status, b.catatan_moderasi,
      (SELECT count(*) FROM komunitas.suka AS s WHERE s.balasan_id = b.id) AS jumlah_suka,
      (SELECT count(*) > 0 FROM komunitas.suka AS s
        WHERE s.balasan_id = b.id AND s.pengguna_id = ${b??null}::uuid) AS disukai_saya
    FROM komunitas.balasan AS b
    INNER JOIN v9.user_accounts AS account ON account.id = b.penulis_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE b.topik_id = ${e.id}
    ORDER BY b.dibuat_pada ASC
  `);return{id:e.id,slug:e.slug,judul:e.judul,isi:e.isi,penulis:e.penulis,penulisId:e.penulis_id,kategori:e.kategori,kategoriSlug:e.kategori_slug,jenis:e.jenis,status:e.status,catatanModerasi:e.catatan_moderasi,waktu:e.waktu,dilihat:Number(e.jumlah_dilihat),jumlahSuka:Number(e.jumlah_suka),disukaiSaya:!!e.disukai_saya,balasan:f.map(a=>({id:a.id,penulis:a.penulis,penulisId:a.penulis_id,isi:a.isi,waktu:a.waktu,status:a.status,catatanModerasi:a.catatan_moderasi,jumlahSuka:Number(a.jumlah_suka),disukaiSaya:!!a.disukai_saya}))}}async function j(){let a=(0,d.y)(),b=(0,d._)(await a`
    SELECT
      l.id,
      CASE WHEN l.topik_id IS NOT NULL THEN 'topik' ELSE 'balasan' END AS sasaran,
      COALESCE(l.topik_id, l.balasan_id)::text AS sasaran_id,
      t.judul AS judul_topik, t.slug AS slug_topik,
      LEFT(COALESCE(t.isi, b.isi), 180) AS cuplikan,
      COALESCE(pa.full_name, aa.email) AS penulis,
      COALESCE(pl.full_name, al.email) AS pelapor,
      l.alasan, l.detail, l.status,
      to_char(l.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu
    FROM komunitas.laporan AS l
    LEFT JOIN komunitas.topik AS t ON t.id = l.topik_id
    LEFT JOIN komunitas.balasan AS b ON b.id = l.balasan_id
    INNER JOIN v9.user_accounts AS aa ON aa.id = COALESCE(t.penulis_id, b.penulis_id)
    LEFT JOIN v9.people AS pa ON pa.id = aa.person_id
    INNER JOIN v9.user_accounts AS al ON al.id = l.pelapor_id
    LEFT JOIN v9.people AS pl ON pl.id = al.person_id
    ORDER BY (l.status = 'terbuka') DESC, l.dibuat_pada DESC
    LIMIT 60
  `);return{laporan:b.map(a=>({id:a.id,sasaran:"topik"===a.sasaran?"topik":"balasan",sasaranId:a.sasaran_id,judulTopik:a.judul_topik,slugTopik:a.slug_topik,cuplikan:a.cuplikan,penulis:a.penulis,pelapor:a.pelapor,alasan:a.alasan,detail:a.detail,status:a.status,waktu:a.waktu})),terbuka:b.filter(a=>"terbuka"===a.status).length,total:b.length}}async function k(){let a=(0,d.y)(),b=await f(),c=(0,d._)(await a`
    SELECT id, judul, isi,
      to_char(dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS waktu
    FROM komunitas.pengumuman
    WHERE aktif
    ORDER BY dibuat_pada DESC
    LIMIT 5
  `),e=(0,d._)(await a`
    SELECT id, judul, deskripsi, lokasi,
      to_char(mulai_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS mulai,
      to_char(selesai_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS selesai,
      (mulai_pada >= now()) AS mendatang
    FROM komunitas.agenda
    WHERE aktif
    ORDER BY (mulai_pada >= now()) DESC, mulai_pada ASC
    LIMIT 6
  `),g=(0,d._)(await a`
    SELECT
      (SELECT count(*) FROM komunitas.anggota_komunitas) AS anggota,
      (SELECT count(*) FROM komunitas.anggota_komunitas WHERE peran = 'moderator') AS moderator,
      (SELECT count(*) FROM komunitas.pengumuman WHERE aktif) AS pengumuman,
      (SELECT count(*) FROM komunitas.agenda WHERE aktif) AS agenda
  `);return{statistik:{totalAnggota:Number(g[0]?.anggota??0),totalModerator:Number(g[0]?.moderator??0),totalPengumuman:Number(g[0]?.pengumuman??0),totalAgenda:Number(g[0]?.agenda??0)},pengumuman:c.map(a=>({id:a.id,judul:a.judul,isi:a.isi,waktu:a.waktu})),agenda:e.map(a=>({id:a.id,judul:a.judul,deskripsi:a.deskripsi,lokasi:a.lokasi,mulai:a.mulai,selesai:a.selesai,mendatang:a.mendatang})),peranSaya:b?.peran??null,jumlahAnggota:Number(g[0]?.anggota??0)}}async function l(){let a=(0,d.y)();return(0,d._)(await a`
    SELECT a.user_id,
      COALESCE(person.full_name, account.email) AS nama,
      a.peran,
      to_char(a.bergabung_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY') AS bergabung,
      a.sumber
    FROM komunitas.anggota_komunitas AS a
    INNER JOIN v9.user_accounts AS account ON account.id = a.user_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    ORDER BY a.bergabung_pada ASC
  `).map(a=>({userId:a.user_id,nama:a.nama,peran:a.peran,bergabung:a.bergabung,sumber:a.sumber}))}async function m(){let a=(0,d.y)();return(0,d._)(await a`
    SELECT id, judul,
      to_char(dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS waktu
    FROM komunitas.pengumuman WHERE aktif ORDER BY dibuat_pada DESC LIMIT 20
  `)}async function n(){let a=(0,d.y)();return(0,d._)(await a`
    SELECT id, judul,
      to_char(mulai_pada AT TIME ZONE 'Asia/Jakarta', 'DD MMM YYYY, HH24:MI') AS waktu
    FROM komunitas.agenda WHERE aktif ORDER BY mulai_pada ASC LIMIT 20
  `)}a.s(["p",0,{diskusi:"Diskusi",pengetahuan:"Pengetahuan",kolaborasi:"Kolaborasi"},"l",0,{aktif:"Terbit",terkunci:"Terkunci",menunggu:"Menunggu moderasi",ditolak:"Ditolak",disembunyikan:"Disembunyikan",ditarik:"Ditarik penulis",dihapus:"Dihapus"},"f",0,function(a){let b=a.toLowerCase().replace(/[^a-z0-9\s-]/g,"").trim().replace(/\s+/g,"-").slice(0,60)||"topik";return`${b}-${Math.random().toString(36).slice(2,8)}`},"P",0,g,"A",0,n,"L",0,l,"F",0,f,"X",0,h,"S",0,j,"J",0,k,"H",0,m,"z",0,i,"Q",0,function(a){return"moderator"===a||"pengelola"===a}])}];

//# sourceMappingURL=src_lib_community-forum_ts_1dkb2ce9q9kms._.js.map