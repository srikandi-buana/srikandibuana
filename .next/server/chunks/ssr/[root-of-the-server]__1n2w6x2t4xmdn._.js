module.exports=[43285,(a,b,c)=>{b.exports=a.x("next/dist/server/app-render/dynamic-access-async-storage.external.js",()=>require("next/dist/server/app-render/dynamic-access-async-storage.external.js"))},93695,(a,b,c)=>{b.exports=a.x("next/dist/shared/lib/no-fallback-error.external.js",()=>require("next/dist/shared/lib/no-fallback-error.external.js"))},27028,(a,b,c)=>{b.exports=a.x("node:zlib",()=>require("node:zlib"))},14747,(a,b,c)=>{b.exports=a.x("path",()=>require("path"))},14465,(a,b,c)=>{(()=>{"use strict";var a={86:a=>{a.exports=function(a,b){return"string"==typeof a?g(a):"number"==typeof a?f(a,b):null},a.exports.format=f,a.exports.parse=g;var b=/\B(?=(\d{3})+(?!\d))/g,c=/(?:\.0*|(\.[^0]+)0+)$/,d={b:1,kb:1024,mb:1048576,gb:0x40000000,tb:0x10000000000,pb:0x4000000000000},e=/^((-|\+)?(\d+(?:\.\d+)?)) *(kb|mb|gb|tb|pb)$/i;function f(a,e){if(!Number.isFinite(a))return null;var f=Math.abs(a),g=e&&e.thousandsSeparator||"",h=e&&e.unitSeparator||"",i=e&&void 0!==e.decimalPlaces?e.decimalPlaces:2,j=!!(e&&e.fixedDecimals),k=e&&e.unit||"";k&&d[k.toLowerCase()]||(k=f>=d.pb?"PB":f>=d.tb?"TB":f>=d.gb?"GB":f>=d.mb?"MB":f>=d.kb?"KB":"B");var l=(a/d[k.toLowerCase()]).toFixed(i);return j||(l=l.replace(c,"$1")),g&&(l=l.split(".").map(function(a,c){return 0===c?a.replace(b,g):a}).join(".")),l+h+k}function g(a){if("number"==typeof a&&!isNaN(a))return a;if("string"!=typeof a)return null;var b,c=e.exec(a),f="b";return c?(b=parseFloat(c[1]),f=c[4].toLowerCase()):(b=parseInt(a,10),f="b"),Math.floor(d[f]*b)}}},c={};function d(b){var e=c[b];if(void 0!==e)return e.exports;var f=c[b]={exports:{}},g=!0;try{a[b](f,f.exports,d),g=!1}finally{g&&delete c[b]}return f.exports}d.ab="/ROOT/node_modules/next/dist/compiled/bytes/",b.exports=d(86)})()},3391,a=>{"use strict";var b=a.i(7997),c=a.i(40446),d=a.i(61469),e=a.i(49529),f=a.i(72288),g=a.i(27971);async function h({searchParams:a}){let i,j=await (0,e.H)("secretariat:read"),{result:k}=await a;try{let a=(0,d.y)(),b=await a`
    SELECT
      letter.id::text AS id,
      letter.reference_no,
      letter.updated_at::text AS version,
      letter.direction,
      letter.number,
      letter.subject,
      letter.counterpart,
      letter.letter_date::text AS date,
      letter.status,
      letter.assignee_label AS assignee,
      generated_document.id::text AS document_id
    FROM v9.secretariat_letters AS letter
    LEFT JOIN LATERAL (
      SELECT document.id
      FROM v9.secretariat_documents AS document
      WHERE document.organization_id = letter.organization_id
        AND document.source_letter_id = letter.id
        AND document.status <> 'arsip'
      ORDER BY document.created_at DESC
      LIMIT 1
    ) AS generated_document ON true
    WHERE letter.organization_id = ${j.organizationId}
    ORDER BY letter.letter_date DESC, letter.created_at DESC
    LIMIT 500
  `;i=(0,d._)(b)}catch{return console.warn("[secretariat-letter] Register unavailable"),(0,b.jsxs)("div",{className:"pb-10",children:[(0,b.jsx)(c.K,{eyebrow:"Sekretariat",title:"Register surat tidak dapat dimuat",description:"Tidak menampilkan data kosong seolah-olah belum ada surat."}),(0,b.jsxs)(c.m,{tone:"danger",title:"Koneksi register gagal",children:["Tidak ada perubahan yang disimpan. ",(0,b.jsx)("a",{href:"/app/sekretariat/surat",className:"underline",children:"Muat ulang register"})," sebelum melanjutkan."]})]})}return(0,b.jsx)(g.SuratClient,{initialRows:i,actorName:j.name,result:k,canWrite:(0,f._)(j,"secretariat:letters:write"),canGenerateDocuments:(0,f._)(j,"secretariat:documents:write")})}a.s(["default",0,h,"metadata",0,{title:"Surat Masuk & Keluar"}])},86550,function(a){a.n(a.i(3391))},38660,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call SuratClient() from the server but SuratClient is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/app/app/(area)/sekretariat/surat/surat-client.tsx","SuratClient");a.s(["SuratClient",0,b])},27971,a=>{"use strict";var b=a.i(38660);a.n(b)}];

//# sourceMappingURL=%5Broot-of-the-server%5D__1n2w6x2t4xmdn._.js.map