module.exports=[48499,a=>{"use strict";let b,c,d;var e,f=a.i(19789),g=a.i(37936),h=a.i(66680),i=a.i(18558);a.i(70396);var j=a.i(73727),k={get url(){return a.F("node_modules/unpdf/dist/index.mjs")},env:{DEV:!1,PROD:!0,MODE:"production",BASE_URL:"/",SSR:!0}};let l="object"==typeof(e=globalThis.process)&&"[object process]"==`${e}`&&!e.versions.nw&&!(e.versions.electron&&e.type&&"browser"!==e.type);async function m(a,e={}){let{getDocument:f}=await (c??=p(b).catch(a=>{throw c=void 0,a}));globalThis.Buffer?.isBuffer(a)&&(a=new Uint8Array(a.buffer,a.byteOffset,a.byteLength));let g={};if(l)try{let a=globalThis.process,{dirname:b,join:c}=a.getBuiltinModule("node:path"),{fileURLToPath:d}=a.getBuiltinModule("node:url"),e=b(d(k.resolve("pdfjs-dist/package.json")));g={useSystemFonts:!1,standardFontDataUrl:`${c(e,"standard_fonts")}/`,cMapUrl:`${c(e,"cmaps")}/`,cMapPacked:!0,wasmUrl:`${c(e,"wasm")}/`}}catch{}return await f({data:a,useSystemFonts:!0,useWasm:function(){if(void 0===d)try{new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0])),d=!0}catch{d=!1}return d}(),...g,...e}).promise}async function n(a,b,c){var d;let e="object"==typeof(d=a)&&null!==d&&"_pdfInfo"in d?a:await m(a,c);try{return await b(e)}finally{e!==a&&await e.loadingTask.destroy()}}async function o(a){let b=await a;return b.default||b}async function p(b){try{let c=await o(b?b():a.A(69168));return void 0===globalThis.DOMMatrix&&(globalThis.DOMMatrix=class{constructor(a){Array.isArray(a)&&6===a.length?(this.a=a[0],this.b=a[1],this.c=a[2],this.d=a[3],this.e=a[4],this.f=a[5]):(this.a=1,this.b=0,this.c=0,this.d=1,this.e=0,this.f=0)}translateSelf(a,b=0){return this.e=this.a*a+this.c*b+this.e,this.f=this.b*a+this.d*b+this.f,this}scaleSelf(a,b=a){return this.a*=a,this.b*=a,this.c*=b,this.d*=b,this}}),c}catch(a){throw Error(`PDF.js could not be resolved: ${a}`,{cause:a})}}async function q(a,b={}){let{mergePages:c=!1}=b;return await n(a,async a=>{let b=[];for(let c=1;c<=a.numPages;c++)b.push(await r(a,c));return{totalPages:a.numPages,text:c?b.join("\n").replace(/[^\S\n]+/g," ").replace(/ ?\n ?/g,"\n").replace(/\n{3,}/g,"\n\n"):b}})}async function r(a,b){return(await (await a.getPage(b)).getTextContent()).items.filter(a=>null!=a.str).map(a=>a.str+(a.hasEOL?"\n":"")).join("")}var s=a.i(61469),t=a.i(49529),u=a.i(66421);let v={januari:1,februari:2,maret:3,april:4,mei:5,juni:6,juli:7,agustus:8,september:9,oktober:10,november:11,desember:12},w="(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)";function x(a,b,c){let d=v[b.toLowerCase()];if(!d)return"";let e=Number(a),f=Number(c);return!Number.isInteger(e)||e<1||e>31||!Number.isInteger(f)||f<1900||f>2100?"":`${f}-${String(d).padStart(2,"0")}-${String(e).padStart(2,"0")}`}function y(a,b){let c=a.exec(b);return(c?.[1]??"").trim()}var z=a.i(13095);let A=["pengurus","bidang","anggota"];async function B(a){let b,c=a.get("file");if(!(c instanceof File))return{error:"Berkas PDF belum dipilih."};let d=Buffer.from(await c.arrayBuffer()),e={fileName:c.name,mimeType:c.type||"application/pdf",sizeBytes:d.length},f=(b=e.fileName.trim()).length<1||b.length>180?"Nama berkas tidak valid.":"application/pdf"!==e.mimeType?"Berkas harus berformat PDF.":e.sizeBytes<1?"Berkas kosong.":e.sizeBytes>3145728?"Ukuran berkas maksimal 3 MB.":null;return f?{error:f}:{bytes:d,fileName:e.fileName.trim(),mimeType:"application/pdf"}}async function C(a){await (0,t.H)("secretariat:read");let b=await B(a);if("error"in b)return{ok:!1,error:b.error};try{let a=await m(new Uint8Array(b.bytes)),c=await q(a,{mergePages:!0}),d=function(a){let b,c,d=["Hasil pembacaan mesin atas berkas PDF. Periksa kembali seluruh isian sebelum mendaftarkan."],e=[],f=y(/Nomor\s*:\s*([^\n]+)/i,a),g=y(/\bHal\s*:\s*([^\n]+)/i,a),h=y(/Kepada\s+Yth\.?\s*\n+\s*([^\n]+)/i,a),i=(b=RegExp(`(\\d{1,2})\\s+${w}\\s+(\\d{4})`,"i").exec(a))?{iso:x(b[1],b[2],b[3]),source:b[0]}:{iso:"",source:""},j=(c=RegExp(`Hari,?\\s*tanggal\\s*:[^\\n]*?(\\d{1,2})\\s+${w}\\s+(\\d{4})`,"i").exec(a))?x(c[1],c[2],c[3]):"",k=y(/Waktu\s*:\s*([^\n]+)/i,a),l=y(/Tempat\s*:\s*([^\n]+)/i,a),m=/Nomor\s*:/i.test(a)&&/Kepada\s+Yth/i.test(a)&&/\bHal\s*:/i.test(a),n=/MATERI\s+PERTEMUAN/i.test(a)||/Tujuan\s+Pertemuan/i.test(a),o=m?"surat-keluar":n?"materi-rapat":"tidak-dikenal",p="",q="",r="",s="",t="",u="";if("surat-keluar"===o){t=i.iso,u=j;let b=(function(a){let b=/Agenda\s*:/i.exec(a);if(!b)return[];let c=a.slice(b.index+b[0].length),d=[],e=1;for(let a of c.split("\n")){let b=a.trim();if(!b)break;let c=/^(\d+)\.\s+(.*)$/.exec(b);if(!c)break;let f=Number(c[1]);if(f!==e||(d.push(`${f}. ${c[2].trim()}`),e+=1,d.length>=12))break}return d})(a).join("\n");p=g.replace(/^Undangan\s+/i,""),q=b,r=g?`Surat ${g}`:"Surat terimpor",s=`Arsip PDF dari surat${f?` nomor ${f}`:""}${i.iso?` tanggal ${i.iso}`:""}.`,u&&b&&d.push("Berkas ini juga memuat rincian acara (tanggal, waktu, tempat, agenda); rincian diusulkan sebagai agenda rapat terkait."),t||e.push("Tanggal surat"),g||e.push("Hal/perihal"),h||e.push("Tujuan surat"),f||d.push("Nomor surat tidak ditemukan; kolom nomor boleh dikosongkan (kebijakan penomoran dipegang Sekretariat)."),t&&i.source&&d.push(`Tanggal surat dibaca dari baris "${i.source}".`)}else if("materi-rapat"===o){u=j||i.iso;let b=y(/MATERI\s+PERTEMUAN\s+DAN\s+PENDAMPINGAN\s*\n+\s*([^\n]+)/i,a);if(p=b||y(/(?:^|\n)(\d+\.\s+)?([A-Z][^\n]*Pertemuan[^\n]*)/i,a).replace(/^\d+\.\s+/,""),!l){let b=/·\s*([^\n·]+)\s*·\s*([^\n·]+)\s*·\s*([^\n·]+)/.exec(a);b&&d.push(`Baris waktu/tempat dibaca dari format "\xb7": "${b[0].trim()}".`)}let c=function(a){let b,c=[],d=/(?:^|\n)(\d+)\.\s+([A-Z][^\n]{2,80})$/gm;for(;null!==(b=d.exec(a));){let a=b[2].trim();if(c.includes(a)||c.push(`${b[1]}. ${a}`),c.length>=12)break}return c}(a);q=c.length?`Pokok bahasan bahan pertemuan:
${c.join("\n")}`:"",r=b?`Materi Pertemuan dan Pendampingan ${b}`:"Materi pertemuan terimpor",s="Bahan pertemuan dan pendampingan (PDF asli) hasil impor arsip digital.",u||e.push("Tanggal pertemuan"),p||e.push("Judul pertemuan")}return{kind:o,number:f,letterDate:t,subject:g,counterpart:h,assignee:"surat-keluar"===o?"Sekretaris":"",meetingTitle:p,meetingDate:u,timeLabel:k,location:l,meetingDescription:q,meetingType:"anggota",documentTitle:r,documentDescription:s,missing:e,notes:d}}(c.text);return{ok:!0,draft:d,fileName:b.fileName,sha256:(0,h.createHash)("sha256").update(b.bytes).digest("hex")}}catch{return{ok:!1,error:"Teks dokumen tidak dapat dibaca. Pastikan berkas PDF tidak rusak atau berupa hasil pindai gambar."}}}function D(a,b){return String(a??"").trim().replace(/\s+/g," ").slice(0,b)}async function E(a){let b=await (0,t.H)("secretariat:letters:write"),c=D(a.get("number"),100),d=D(a.get("subject"),300),e=D(a.get("counterpart"),200),f=D(a.get("letter_date"),10),g=D(a.get("assignee"),120),h=D(a.get("meeting_title"),300),k=D(a.get("meeting_date"),10),l=D(a.get("time_label"),80),m=D(a.get("location"),300),n=D(a.get("meeting_description"),4e3),o=D(a.get("meeting_type"),20),p=D(a.get("document_title"),300),q=D(a.get("document_description"),4e3),r=await B(a);"error"in r&&(0,j.redirect)(`/app/sekretariat/impor?result=invalid&message=${encodeURIComponent(r.error)}`),(d.length<3||e.length<2||g.length<2||c.includes("\n")||f&&!(0,u.i)(f)||k&&!(0,u.i)(k))&&(0,j.redirect)("/app/sekretariat/impor?result=invalid"),h&&k&&!A.includes(o)&&(0,j.redirect)("/app/sekretariat/impor?result=invalid"),p.length<3&&(0,j.redirect)("/app/sekretariat/impor?result=invalid");let v=!1;try{let a=(0,s.y)(),i=await a`
      WITH organization AS (
        SELECT id, timezone
        FROM v9.organizations
        WHERE id = ${b.organizationId}
          AND status = 'active'
        LIMIT 1
      ),
      letter AS (
        INSERT INTO v9.secretariat_letters (
          organization_id, direction, number, subject, counterpart, letter_date,
          status, assignee_label, created_by, updated_by
        )
        SELECT
          organization.id, 'keluar', NULLIF(${c}, ''), ${d}, ${e},
          COALESCE(NULLIF(${f}, '')::date, (now() AT TIME ZONE organization.timezone)::date),
          'baru', ${g}, ${b.userId}, ${b.userId}
        FROM organization
        RETURNING id, reference_no, organization_id, direction, number, subject, counterpart, status, letter_date
      ),
      letter_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          letter.organization_id, ${b.userId}, 'secretariat_letter.registered', 'secretariat_letter', letter.id::text,
          jsonb_build_object('reference_no', letter.reference_no, 'direction', letter.direction, 'number', letter.number, 'subject', letter.subject, 'counterpart', letter.counterpart, 'status', letter.status, 'letter_date', letter.letter_date)
        FROM letter
        RETURNING id
      ),
      meeting AS (
        INSERT INTO v9.secretariat_meetings (
          organization_id, title, meeting_type, meeting_date, time_label, location,
          description, unit_id, open_to_public, created_by, updated_by
        )
        SELECT
          organization.id, ${h}, ${o}, NULLIF(${k}, '')::date,
          NULLIF(${l}, ''), NULLIF(${m}, ''), NULLIF(${n}, ''),
          NULL, false, ${b.userId}, ${b.userId}
        FROM organization
        WHERE NULLIF(${k}, '') IS NOT NULL
          AND btrim(${h}) <> ''
        RETURNING id, reference_no, organization_id, title, meeting_date, status
      ),
      draft_minutes AS (
        INSERT INTO v9.secretariat_minutes (meeting_id, revision_no, status, prepared_by, prepared_by_label)
        SELECT meeting.id, 1, 'draft', ${b.userId}, ${b.name}
        FROM meeting
        RETURNING id
      ),
      meeting_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          meeting.organization_id, ${b.userId}, 'secretariat_meeting.created', 'secretariat_meeting', meeting.id::text,
          jsonb_build_object('reference_no', meeting.reference_no, 'title', meeting.title, 'meeting_date', meeting.meeting_date, 'status', meeting.status)
        FROM meeting
        RETURNING id
      ),
      document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date, owner_label, visibility,
          status, description, created_by, updated_by, source_letter_id
        )
        SELECT
          organization.id, NULLIF(${c}, ''), ${p}, 'Surat',
          COALESCE(NULLIF(${f}, '')::date, NULLIF(${k}, '')::date, (now() AT TIME ZONE organization.timezone)::date),
          'Sekretariat', 'internal', 'draft', NULLIF(${q}, ''),
          ${b.userId}, ${b.userId}, letter.id
        FROM organization
        INNER JOIN letter ON true
        RETURNING id, reference_no, organization_id, title, number, status, visibility
      ),
      file AS (
        INSERT INTO v9.secretariat_document_files (
          document_id, revision_no, file_name, mime_type, size_bytes, sha256,
          file_data, asset_id, uploaded_by
        )
        SELECT
          document.id, 1, ${r.fileName}, ${r.mimeType},
          octet_length(${r.bytes}), encode(sha256(${r.bytes}), 'hex'),
          ${r.bytes}, NULL, ${b.userId}
        FROM document
        RETURNING id
      ),
      document_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          document.organization_id, ${b.userId}, 'secretariat_document.registered', 'secretariat_document', document.id::text,
          jsonb_build_object('reference_no', document.reference_no, 'title', document.title, 'number', document.number, 'status', document.status, 'visibility', document.visibility, 'file_attached', true)
        FROM document
        RETURNING id
      )
      SELECT letter.reference_no AS letter_ref
      FROM letter
      INNER JOIN letter_audit ON true
    `;v=1===(0,s._)(i).length}catch(b){let a=b instanceof Error?b.message:"Unknown import error";console.error("[secretariat-import] Letter registration failed:",a),a.toLowerCase().includes("unique")&&(0,j.redirect)("/app/sekretariat/impor?result=duplicate"),(0,j.redirect)("/app/sekretariat/impor?result=error")}v||(0,j.redirect)("/app/sekretariat/impor?result=error"),(0,i.revalidatePath)("/app/sekretariat/surat"),(0,i.revalidatePath)("/app/sekretariat/rapat"),(0,i.revalidatePath)("/app/sekretariat/dokumen"),(0,i.revalidatePath)("/app/sekretariat/ekspedisi"),(0,j.redirect)("/app/sekretariat/surat?result=created")}async function F(a){let b=await (0,t.H)("secretariat:meetings:write"),c=D(a.get("meeting_title"),300),d=D(a.get("meeting_date"),10),e=D(a.get("time_label"),80),f=D(a.get("location"),300),g=D(a.get("meeting_description"),4e3),h=D(a.get("meeting_type"),20),k=D(a.get("document_title"),300),l=D(a.get("document_description"),4e3),m=await B(a);"error"in m&&(0,j.redirect)(`/app/sekretariat/impor?result=invalid&message=${encodeURIComponent(m.error)}`),(c.length<3||!A.includes(h)||!(0,u.i)(d)||k.length<3)&&(0,j.redirect)("/app/sekretariat/impor?result=invalid");let n=!1;try{let a=(0,s.y)(),i=await a`
      WITH organization AS (
        SELECT id, timezone
        FROM v9.organizations
        WHERE id = ${b.organizationId}
          AND status = 'active'
        LIMIT 1
      ),
      meeting AS (
        INSERT INTO v9.secretariat_meetings (
          organization_id, title, meeting_type, meeting_date, time_label, location,
          description, unit_id, open_to_public, created_by, updated_by
        )
        SELECT
          organization.id, ${c}, ${h}, ${d}::date,
          NULLIF(${e}, ''), NULLIF(${f}, ''), NULLIF(${g}, ''),
          NULL, false, ${b.userId}, ${b.userId}
        FROM organization
        RETURNING id, reference_no, organization_id, title, meeting_date, status
      ),
      draft_minutes AS (
        INSERT INTO v9.secretariat_minutes (meeting_id, revision_no, status, prepared_by, prepared_by_label)
        SELECT meeting.id, 1, 'draft', ${b.userId}, ${b.name}
        FROM meeting
        RETURNING id
      ),
      meeting_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          meeting.organization_id, ${b.userId}, 'secretariat_meeting.created', 'secretariat_meeting', meeting.id::text,
          jsonb_build_object('reference_no', meeting.reference_no, 'title', meeting.title, 'meeting_date', meeting.meeting_date, 'status', meeting.status)
        FROM meeting
        RETURNING id
      ),
      document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date, owner_label, visibility,
          status, description, created_by, updated_by, source_meeting_id
        )
        SELECT
          organization.id, NULL, ${k}, 'Publikasi', ${d}::date,
          'Sekretariat', 'internal', 'draft', NULLIF(${l}, ''),
          ${b.userId}, ${b.userId}, meeting.id
        FROM organization
        INNER JOIN meeting ON true
        RETURNING id, reference_no, organization_id, title, number, status, visibility
      ),
      file AS (
        INSERT INTO v9.secretariat_document_files (
          document_id, revision_no, file_name, mime_type, size_bytes, sha256,
          file_data, asset_id, uploaded_by
        )
        SELECT
          document.id, 1, ${m.fileName}, ${m.mimeType},
          octet_length(${m.bytes}), encode(sha256(${m.bytes}), 'hex'),
          ${m.bytes}, NULL, ${b.userId}
        FROM document
        RETURNING id
      ),
      document_audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT
          document.organization_id, ${b.userId}, 'secretariat_document.registered', 'secretariat_document', document.id::text,
          jsonb_build_object('reference_no', document.reference_no, 'title', document.title, 'number', document.number, 'status', document.status, 'visibility', document.visibility, 'file_attached', true)
        FROM document
        RETURNING id
      )
      SELECT meeting.reference_no AS meeting_ref
      FROM meeting
      INNER JOIN draft_minutes ON true
      INNER JOIN meeting_audit ON true
    `;n=1===(0,s._)(i).length}catch(a){console.error("[secretariat-import] Meeting registration failed:",a instanceof Error?a.message:"Unknown import error"),(0,j.redirect)("/app/sekretariat/impor?result=error")}n||(0,j.redirect)("/app/sekretariat/impor?result=error"),(0,i.revalidatePath)("/app/sekretariat/rapat"),(0,i.revalidatePath)("/app/sekretariat/dokumen"),(0,i.revalidatePath)("/app/sekretariat/notulen"),(0,j.redirect)("/app/sekretariat/rapat?result=created")}(0,z.ensureServerEntryExports)([C,E,F]),(0,g.registerServerReference)(C,"40a38881900f2ea67fd7a3550301dc10b58d7da4e7",null),(0,g.registerServerReference)(E,"406dbe5989862045b6e875638ebf6a0195f46acb64",null),(0,g.registerServerReference)(F,"4082768c3cd9facaea694aa4cdb014112d32138321",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>f.C,"406dbe5989862045b6e875638ebf6a0195f46acb64",0,E,"4082768c3cd9facaea694aa4cdb014112d32138321",0,F,"40a38881900f2ea67fd7a3550301dc10b58d7da4e7",0,C,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>f.m],48499)}];

//# sourceMappingURL=1oeh_server_app_app_%28area%29_sekretariat_impor_page_actions_0u5c_2r3rk6ix.js.map