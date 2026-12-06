module.exports=[71859,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(18558);a.i(70396);var e=a.i(73727),f=a.i(49529),g=a.i(72288),h=a.i(61469),i=a.i(63083),j=a.i(6980),k=a.i(13095);let l=["SK","Laporan","SOP","Surat","Notulen","Publikasi"],m=["publik","internal","terbatas"];function n(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function o(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}async function p(a,b,c){let d=String(a??"").trim();if(!d){if(c)throw Error("Unggah berkas ke Cloudinary terlebih dahulu.");return null}if(!n(d))throw Error("Referensi berkas tidak valid.");let e=(0,h.y)(),f=await e`
    SELECT asset.id::text AS id, asset.file_name, asset.mime_type,
      asset.size_bytes::int AS size_bytes, asset.sha256
    FROM v9.file_assets AS asset
    WHERE asset.id = ${d}
      AND asset.organization_id = ${b.organizationId}
      AND asset.uploaded_by = ${b.userId}
      AND asset.scope_kind = 'organization'
      AND asset.status = 'active'
      AND NOT EXISTS (
        SELECT 1 FROM v9.secretariat_document_files AS existing
        WHERE existing.asset_id = asset.id
      )
    LIMIT 1
  `,g=(0,h._)(f)[0];if(!g)throw Error("Berkas tidak ditemukan, sudah terpakai, atau bukan milik akun ini.");return g}function q(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}async function r(a){let b,c=await (0,f.H)("secretariat:documents:write"),i=String(a.get("number")??"").trim(),j=String(a.get("title")??"").trim().replace(/\s+/g," "),k=String(a.get("category")??"").trim(),n=String(a.get("document_date")??"").trim(),r=String(a.get("owner_label")??"").trim(),s=String(a.get("visibility")??"internal").trim(),t=String(a.get("description")??"").trim();(i.length>100||j.length<3||j.length>300||!l.includes(k)||!o(n)||r.length<2||r.length>160||!m.includes(s)||t.length>4e3)&&(0,e.redirect)("/app/sekretariat/dokumen?result=invalid"),"publik"!==s||(0,g._)(c,"documents:publish")||(0,e.redirect)("/app/sekretariat/dokumen?result=forbidden");try{b=await p(a.get("asset_id"),c,!1)}catch(a){(0,e.redirect)(`/app/sekretariat/dokumen?result=file-invalid&message=${encodeURIComponent(a instanceof Error?a.message:"Berkas tidak valid.")}`)}let u=!1;try{let a=(0,h.y)(),d=await a`
      WITH inserted_document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date,
          owner_label, visibility, status, description, created_by, updated_by
        )
        VALUES (
          ${c.organizationId},
          NULLIF(${i}, ''),
          ${j},
          ${k},
          ${n}::date,
          ${r},
          ${s},
          'draft',
          NULLIF(${t}, ''),
          ${c.userId},
          ${c.userId}
        )
        RETURNING id, reference_no, organization_id, title, number, status, visibility
      ),
      inserted_file AS (
        INSERT INTO v9.secretariat_document_files (
          document_id, revision_no, file_name, mime_type, size_bytes, sha256,
          file_data, asset_id, uploaded_by
        )
        SELECT
          inserted_document.id,
          1,
          asset.file_name,
          asset.mime_type,
          asset.size_bytes,
          asset.sha256,
          NULL,
          asset.id,
          ${c.userId}
        FROM inserted_document
        INNER JOIN v9.file_assets AS asset
          ON asset.id = ${b?.id??null}
          AND asset.organization_id = ${c.organizationId}
          AND asset.uploaded_by = ${c.userId}
          AND asset.status = 'active'
        WHERE ${!!b}
        RETURNING id, document_id, revision_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          inserted_document.organization_id,
          ${c.userId},
          'secretariat_document.registered',
          'secretariat_document',
          inserted_document.id::text,
          jsonb_build_object(
            'reference_no', inserted_document.reference_no,
            'title', inserted_document.title,
            'number', inserted_document.number,
            'status', inserted_document.status,
            'visibility', inserted_document.visibility,
            'file_attached', ${!!b}
          ))
        FROM inserted_document
        LEFT JOIN inserted_file ON true
        RETURNING id
      )
      SELECT inserted_document.id::text AS id
      FROM inserted_document
      INNER JOIN audit ON true
    `;u=1===(0,h._)(d).length}catch(a){q("secretariat-document-register",a),(a instanceof Error?a.message.toLowerCase():"").includes("unique")&&(0,e.redirect)("/app/sekretariat/dokumen?result=duplicate"),(0,e.redirect)("/app/sekretariat/dokumen?result=error")}u||(0,e.redirect)("/app/sekretariat/dokumen?result=error"),(0,d.revalidatePath)("/app/sekretariat/dokumen"),(0,d.revalidatePath)("/dokumen"),(0,e.redirect)("/app/sekretariat/dokumen?result=created")}async function s(a){let b=await (0,f.H)("secretariat:documents:write"),c=String(a.get("document_id")??"").trim(),i=String(a.get("number")??"").trim(),j=String(a.get("title")??"").trim().replace(/\s+/g," "),k=String(a.get("category")??"").trim(),p=String(a.get("document_date")??"").trim(),r=String(a.get("owner_label")??"").trim(),s=String(a.get("visibility")??"internal").trim(),t=String(a.get("description")??"").trim();(!n(c)||i.length>100||j.length<3||j.length>300||!l.includes(k)||!o(p)||r.length<2||r.length>160||!m.includes(s)||t.length>4e3)&&(0,e.redirect)("/app/sekretariat/dokumen?result=invalid"),"publik"!==s||(0,g._)(b,"documents:publish")||(0,e.redirect)("/app/sekretariat/dokumen?result=forbidden");let u=!1;try{let a=(0,h.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.secretariat_documents
        SET
          number = NULLIF(${i}, ''),
          title = ${j},
          category = ${k},
          document_date = ${p}::date,
          owner_label = ${r},
          visibility = ${s},
          description = NULLIF(${t}, ''),
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND status = 'draft'
        RETURNING id, reference_no, organization_id, title, number, category, visibility
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'secretariat_document.metadata_updated',
          'secretariat_document', id::text,
          jsonb_build_object('reference_no', reference_no, 'title', title, 'number', number,
            'category', category, 'visibility', visibility))
        FROM changed
        RETURNING id
      )
      SELECT changed.id FROM changed INNER JOIN audit ON true
    `;u=1===(0,h._)(d).length}catch(a){q("secretariat-document-update",a),(a instanceof Error?a.message.toLowerCase():"").includes("unique")&&(0,e.redirect)("/app/sekretariat/dokumen?result=duplicate"),(0,e.redirect)("/app/sekretariat/dokumen?result=error")}u||(0,e.redirect)("/app/sekretariat/dokumen?result=locked"),(0,d.revalidatePath)("/app/sekretariat/dokumen"),(0,d.revalidatePath)("/dokumen"),(0,e.redirect)("/app/sekretariat/dokumen?result=updated")}async function t(a){let b,c=await (0,f.H)("secretariat:documents:write"),g=String(a.get("document_id")??"").trim();n(g)||(0,e.redirect)("/app/sekretariat/dokumen?result=invalid");try{b=await p(a.get("asset_id"),c,!0)}catch(a){(0,e.redirect)(`/app/sekretariat/dokumen?result=file-invalid&message=${encodeURIComponent(a instanceof Error?a.message:"Berkas tidak valid.")}`)}b||(0,e.redirect)("/app/sekretariat/dokumen?result=file-invalid");let i=!1;try{let a=(0,h.y)(),d=await a`
      WITH target AS (
        SELECT id, status
        FROM v9.secretariat_documents
        WHERE id = ${g}
          AND organization_id = ${c.organizationId}
          AND status <> 'arsip'
        FOR UPDATE
      ),
      reset_final AS (
        UPDATE v9.secretariat_documents AS document
        SET
          status = CASE WHEN document.status = 'final' THEN 'draft' ELSE document.status END,
          finalized_by = CASE WHEN document.status = 'final' THEN NULL ELSE document.finalized_by END,
          finalized_at = CASE WHEN document.status = 'final' THEN NULL ELSE document.finalized_at END,
          updated_by = ${c.userId},
          updated_at = now()
        FROM target
        WHERE document.id = target.id
        RETURNING document.id, document.reference_no, document.status
      ),
      next_revision AS (
        SELECT reset_final.id AS document_id,
          COALESCE((SELECT max(revision_no) FROM v9.secretariat_document_files files
            WHERE files.document_id = reset_final.id), 0) + 1 AS revision_no
        FROM reset_final
      ),
      inserted_file AS (
        INSERT INTO v9.secretariat_document_files (
          document_id, revision_no, file_name, mime_type, size_bytes, sha256,
          file_data, asset_id, uploaded_by
        )
        SELECT
          next_revision.document_id,
          next_revision.revision_no,
          ${b.file_name},
          ${b.mime_type},
          ${b.size_bytes},
          ${b.sha256},
          NULL,
          ${b.id},
          ${c.userId}
        FROM next_revision
        RETURNING id, document_id, revision_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${c.organizationId},
          ${c.userId},
          'secretariat_document.file_revision_uploaded',
          'secretariat_document',
          reset_final.id::text,
          jsonb_build_object('reference_no', reset_final.reference_no,
            'status_after_upload', reset_final.status,
            'revision_no', inserted_file.revision_no,
            'file_name', ${b.file_name}::text,
            'sha256', ${b.sha256}::text))
        FROM reset_final
        INNER JOIN inserted_file ON inserted_file.document_id = reset_final.id
        RETURNING id
      )
      SELECT inserted_file.id FROM inserted_file INNER JOIN audit ON true
    `;i=1===(0,h._)(d).length}catch(a){q("secretariat-document-upload",a),(0,e.redirect)("/app/sekretariat/dokumen?result=error")}i||(0,e.redirect)("/app/sekretariat/dokumen?result=locked"),(0,d.revalidatePath)("/app/sekretariat/dokumen"),(0,d.revalidatePath)("/dokumen"),(0,e.redirect)("/app/sekretariat/dokumen?result=file-uploaded")}async function u(a){let b=await (0,f.H)("secretariat:documents:write"),c=String(a.get("document_id")??"").trim();n(c)||(0,e.redirect)("/app/sekretariat/dokumen?result=invalid");let i=!1;try{let a=(0,h.y)(),d=await a`
      WITH target AS (
        UPDATE v9.secretariat_documents AS document
        SET
          status = 'final',
          finalized_by = ${b.userId},
          finalized_at = now(),
          updated_by = ${b.userId},
          updated_at = now()
        WHERE document.id = ${c}
          AND document.organization_id = ${b.organizationId}
          AND document.status = 'draft'
          -- Generated revisions require officer endorsement, never generic finalization.
          AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_generations WHERE document_id = document.id)
          AND (
            EXISTS (
              SELECT 1 FROM v9.secretariat_document_files AS file
              WHERE file.document_id = document.id
            )
            OR (
              document.visibility <> 'publik'
              AND EXISTS (
                SELECT 1 FROM v9.secretariat_document_generations AS generation
                WHERE generation.document_id = document.id
              )
            )
          )
          AND (
            document.visibility <> 'publik'
            OR ${(0,g._)(b,"documents:publish")}
          )
        RETURNING document.id, document.reference_no, document.title, document.visibility
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'secretariat_document.finalized',
          'secretariat_document',
          target.id::text,
          jsonb_build_object(
            'reference_no', target.reference_no,
            'title', target.title,
            'visibility', target.visibility,
            'generated_content', EXISTS (
              SELECT 1 FROM v9.secretariat_document_generations AS generation
              WHERE generation.document_id = target.id
            )
          ))
        FROM target
        RETURNING id
      )
      SELECT target.id FROM target INNER JOIN audit ON true
    `;i=1===(0,h._)(d).length}catch(a){q("secretariat-document-finalize",a),(0,e.redirect)("/app/sekretariat/dokumen?result=error")}i||(0,e.redirect)("/app/sekretariat/dokumen?result=not-ready"),(0,d.revalidatePath)("/app/sekretariat/dokumen"),(0,d.revalidatePath)("/dokumen"),(0,e.redirect)("/app/sekretariat/dokumen?result=finalized")}async function v(a){let b=await (0,f.H)("secretariat:documents:write"),c=String(a.get("document_id")??"").trim();n(c)||(0,e.redirect)("/app/sekretariat/dokumen?result=invalid");let g=!1;try{let a=(0,h.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.secretariat_documents
        SET
          status = 'arsip',
          archived_by = ${b.userId},
          archived_at = now(),
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND status <> 'arsip'
        RETURNING id, reference_no, title, visibility
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${b.organizationId}, ${b.userId}, 'secretariat_document.archived',
          'secretariat_document', id::text,
          jsonb_build_object('reference_no', reference_no, 'title', title, 'visibility', visibility))
        FROM changed
        RETURNING id
      )
      SELECT changed.id FROM changed INNER JOIN audit ON true
    `;g=1===(0,h._)(d).length}catch(a){q("secretariat-document-archive",a),(0,e.redirect)("/app/sekretariat/dokumen?result=error")}g||(0,e.redirect)("/app/sekretariat/dokumen?result=stale"),(0,d.revalidatePath)("/app/sekretariat/dokumen"),(0,d.revalidatePath)("/dokumen"),(0,e.redirect)("/app/sekretariat/dokumen?result=archived")}async function w(a){let b,g,k,l=await (0,f.H)("secretariat:documents:write"),m=String(a.get("template_code")??"").trim(),p=(0,j.c)(m),r=String(a.get("document_id")??"").trim(),s=String(a.get("source_meeting_id")??"").trim(),t=String(a.get("source_minutes_id")??"").trim(),u=String(a.get("source_letter_id")??"").trim(),v=String(a.get("source_field_activity_id")??"").trim(),w=String(a.get("source_field_program_id")??"").trim(),x=String(a.get("document_title")??"").trim().replace(/\s+/g," "),y=String(a.get("number")??"").trim(),z=String(a.get("document_date")??"").trim(),A=String(a.get("owner_label")??"").trim().replace(/\s+/g," "),B=String(a.get("visibility")??"internal").trim(),C=(0,i.Z)(a),D=a=>{let b=new URLSearchParams({result:a});r&&n(r)&&b.set("document_id",r);let c=[["source_meeting_id",s],["source_minutes_id",t],["source_letter_id",u],["source_field_activity_id",v],["source_field_program_id",w]].filter(([,a])=>a);return 1===c.length&&n(c[0][1])&&b.set(c[0][0],c[0][1]),`/app/sekretariat/template${p?"/"+p.code:""}?${b.toString()}`};(!C||!p||x.length<3||x.length>300||y.length>100||!o(z)||A.length<2||A.length>160||!["internal","terbatas"].includes(B)||r&&!n(r)||[s,t,u,v,w].some(a=>a&&!n(a))||[s,t,u,v,w].filter(Boolean).length>1)&&(0,e.redirect)(D("invalid"));let E=(0,h.y)();if(r){try{let a=await E`
        SELECT source_meeting_id::text AS source_meeting_id,
          source_minutes_id::text AS source_minutes_id,
          source_letter_id::text AS source_letter_id,
          source_field_activity_id::text AS source_field_activity_id,
          source_field_program_id::text AS source_field_program_id,
          source_field_key
        FROM v9.secretariat_documents
        WHERE id = ${r}
          AND organization_id = ${l.organizationId}
          AND status <> 'arsip'
          AND visibility <> 'publik'
        LIMIT 1
      `;b=(0,h._)(a)[0]}catch(a){q("secretariat-document-source-check",a),(0,e.redirect)(D("error"))}b||(0,e.redirect)(D("unavailable")),(s&&s!==b.source_meeting_id||t&&t!==b.source_minutes_id||u&&u!==b.source_letter_id||v&&v!==b.source_field_activity_id||w&&w!==b.source_field_program_id)&&(0,e.redirect)(D("source-invalid"))}let F=b?.source_meeting_id??s,G=b?.source_minutes_id??t,H=b?.source_letter_id??u,I=b?.source_field_activity_id??v,J=b?.source_field_program_id??w,K=b?.source_field_key??null,L=[F,G,H,I,J].filter(Boolean).length;(L>1||F&&"TPL-UND"!==p.code||G&&"TPL-NOT"!==p.code||H&&"TPL-KEL"!==p.code||(I||J)&&"TPL-LAP"!==p.code)&&(0,e.redirect)(D("source-invalid"));let M=null,N=K;try{if(F){let a=await E`
        SELECT reference_no FROM v9.secretariat_meetings
        WHERE id = ${F}
          AND organization_id = ${l.organizationId}
          AND status <> 'cancelled'
        LIMIT 1
      `;M=(0,h._)(a)[0]?.reference_no??null}else if(G){let a=await E`
        SELECT meeting.reference_no || ' · revisi notulen ' || minutes.revision_no::text AS reference_no
        FROM v9.secretariat_minutes AS minutes
        INNER JOIN v9.secretariat_meetings AS meeting ON meeting.id = minutes.meeting_id
        WHERE minutes.id = ${G}
          AND meeting.organization_id = ${l.organizationId}
          AND meeting.status <> 'cancelled'
        LIMIT 1
      `;M=(0,h._)(a)[0]?.reference_no??null}else if(H){let a=await E`
        SELECT reference_no FROM v9.secretariat_letters
        WHERE id = ${H}
          AND organization_id = ${l.organizationId}
          AND direction = 'keluar'
        LIMIT 1
      `;M=(0,h._)(a)[0]?.reference_no??null}else if(I){let a=await E`
        SELECT reference_no, field_key
        FROM v9.field_activities
        WHERE id = ${I}
          AND organization_id = ${l.organizationId}
          AND status IN ('in_progress', 'completed')
        LIMIT 1
      `,b=(0,h._)(a)[0];M=b?.reference_no??null,b&&(N=b.field_key)}else if(J){let a=await E`
        SELECT reference_no, field_key
        FROM v9.field_programs
        WHERE id = ${J}
          AND organization_id = ${l.organizationId}
          AND status IN ('active', 'completed')
        LIMIT 1
      `,b=(0,h._)(a)[0];M=b?.reference_no??null,b&&(N=b.field_key)}}catch(a){q("secretariat-document-source-validate",a),(0,e.redirect)(D("error"))}L&&(!M||(I||J)&&!N)&&(0,e.redirect)(D("source-invalid"));let O=new Map,P=x.length+y.length+A.length;for(let b of p.fields){let c=String(a.get(`field_${b.key}`)??""),d="textarea"===b.type?c.replace(/\r\n?/g,"\n").trim():c.trim().replace(/\s+/g," ");(b.required&&!d||d.length>b.maxLength)&&(0,e.redirect)(D("invalid")),"date"===b.type&&d&&!o(d)&&(0,e.redirect)(D("invalid")),P+=d.length,O.set(b.key,d)}P>3e4&&(0,e.redirect)(D("too-long"));let Q=p.sections.map(a=>({title:a.title,fields:a.fields.map(a=>{let b=p.fields.find(b=>b.key===a);if(!b)throw Error(`Template field definition missing: ${a}`);return{key:b.key,label:b.label,value:O.get(a)??"",type:b.type}}).filter(a=>""!==a.value)})).filter(a=>a.fields.length>0);try{let a=await E`
      SELECT legal_name, short_name, address
      FROM v9.organizations
      WHERE id = ${l.organizationId}
        AND status = 'active'
      LIMIT 1
    `;g=(0,h._)(a)[0]}catch(a){q("secretariat-document-generator-organization",a),(0,e.redirect)(D("error"))}g||(0,e.redirect)(D("unavailable"));let R=JSON.stringify({version:1,templateCode:p.code,templateName:p.name,documentHeading:p.documentHeading,title:x,documentNumber:y||null,documentDate:z,ownerLabel:A,organization:{legalName:g.legal_name,shortName:g.short_name,address:g.address},distribution:C,groups:Q,source:L?{kind:F?"meeting":G?"minutes":H?"letter":I?"field_activity":"field_program",id:F||G||H||I||J,reference:M,fieldKey:N}:void 0}),S=(0,c.createHash)("sha256").update(R).digest("hex");Buffer.byteLength(R,"utf8")>1e5&&(0,e.redirect)(D("too-long"));try{let a=await E`
      WITH organization AS (
        SELECT id
        FROM v9.organizations
        WHERE id = ${l.organizationId}
          AND status = 'active'
      ),
      new_document AS (
        INSERT INTO v9.secretariat_documents (
          organization_id, number, title, category, document_date,
          owner_label, visibility, status, description,
          source_meeting_id, source_minutes_id, source_letter_id,
          source_field_activity_id, source_field_program_id, source_field_key,
          created_by, updated_by
        )
        SELECT
          organization.id,
          NULLIF(${y}, ''),
          ${x},
          ${p.category},
          ${z}::date,
          ${A},
          ${B},
          'draft',
          ${"Dibuat melalui Generator "+p.name+". Periksa isi dan hak penandatangan sebelum difinalkan."},
          NULLIF(${F}, '')::uuid,
          NULLIF(${G}, '')::uuid,
          NULLIF(${H}, '')::uuid,
          NULLIF(${I}, '')::uuid,
          NULLIF(${J}, '')::uuid,
          ${N},
          ${l.userId},
          ${l.userId}
        FROM organization
        WHERE ${r} = ''
        RETURNING id, reference_no, organization_id, title, number, category, visibility, status
      ),
      existing_target AS (
        SELECT document.id, document.reference_no, document.organization_id,
          document.title, document.number, document.category, document.visibility, document.status
        FROM v9.secretariat_documents AS document
        WHERE document.id = NULLIF(${r}, '')::uuid
          AND document.organization_id = ${l.organizationId}
          AND document.status <> 'arsip'
          AND document.visibility <> 'publik'
          AND document.source_meeting_id IS NOT DISTINCT FROM NULLIF(${F}, '')::uuid
          AND document.source_minutes_id IS NOT DISTINCT FROM NULLIF(${G}, '')::uuid
          AND document.source_letter_id IS NOT DISTINCT FROM NULLIF(${H}, '')::uuid
          AND document.source_field_activity_id IS NOT DISTINCT FROM NULLIF(${I}, '')::uuid
          AND document.source_field_program_id IS NOT DISTINCT FROM NULLIF(${J}, '')::uuid
          AND document.source_field_key IS NOT DISTINCT FROM ${N}
          AND ${r} <> ''
          AND EXISTS (
            SELECT 1
            FROM v9.secretariat_document_generations AS generation
            WHERE generation.document_id = document.id
              AND generation.template_code = ${p.code}
          )
        FOR UPDATE
      ),
      updated_document AS (
        UPDATE v9.secretariat_documents AS document
        SET number = NULLIF(${y}, ''),
            title = ${x},
            category = ${p.category},
            document_date = ${z}::date,
            owner_label = ${A},
            visibility = ${B},
            description = ${"Dibuat melalui Generator "+p.name+". Periksa isi dan hak penandatangan sebelum difinalkan."},
            status = CASE WHEN document.status = 'final' THEN 'draft' ELSE document.status END,
            finalized_by = CASE WHEN document.status = 'final' THEN NULL ELSE document.finalized_by END,
            finalized_at = CASE WHEN document.status = 'final' THEN NULL ELSE document.finalized_at END,
            updated_by = ${l.userId},
            updated_at = now()
        FROM existing_target
        WHERE document.id = existing_target.id
        RETURNING document.id, document.reference_no, document.organization_id,
          document.title, document.number, document.category, document.visibility, document.status
      ),
      target_document AS (
        SELECT id, reference_no, organization_id, title, number, category, visibility, status,
          'created'::text AS operation
        FROM new_document
        UNION ALL
        SELECT id, reference_no, organization_id, title, number, category, visibility, status,
          'revised'::text AS operation
        FROM updated_document
      ),
      next_revision AS (
        SELECT target_document.*,
          COALESCE(MAX(previous.revision_no), 0) + 1 AS revision_no
        FROM target_document
        LEFT JOIN v9.secretariat_document_generations AS previous
          ON previous.document_id = target_document.id
        GROUP BY target_document.id, target_document.reference_no, target_document.organization_id,
          target_document.title, target_document.number, target_document.category,
          target_document.visibility, target_document.status, target_document.operation
      ),
      generation AS (
        INSERT INTO v9.secretariat_document_generations (
          document_id, revision_no, template_code, content_json, content_sha256, created_by
        )
        SELECT id, revision_no, ${p.code}, ${R}::jsonb, ${S}, ${l.userId}
        FROM next_revision
        RETURNING id, document_id, revision_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT next_revision.organization_id, ${l.userId},
          CASE WHEN next_revision.operation = 'created'
            THEN 'secretariat_document.generated'
            ELSE 'secretariat_document.content_revision_created' END,
          'secretariat_document', next_revision.id::text,
          CASE WHEN next_revision.operation = 'created' THEN NULL
            ELSE (
              SELECT jsonb_build_object(
                'previous_status', existing_target.status,
                'previous_title', existing_target.title,
                'previous_number', existing_target.number
              ))
              FROM existing_target
              WHERE existing_target.id = next_revision.id
            ) END,
          jsonb_build_object(
            'reference_no', next_revision.reference_no,
            'template_code', ${p.code}::text,
            'template_name', ${p.name}::text,
            'title', next_revision.title,
            'revision_no', generation.revision_no,
            'content_sha256', ${S}::text,
            'status', next_revision.status,
            'source_reference', ${M}::text,
            'source_field_key', ${N}::text
          ))
        FROM next_revision
        INNER JOIN generation ON generation.document_id = next_revision.id
        RETURNING id
      )
      SELECT next_revision.id::text AS id,
        next_revision.revision_no,
        next_revision.operation
      FROM next_revision
      INNER JOIN generation ON generation.document_id = next_revision.id
      INNER JOIN audit ON true
    `;k=(0,h._)(a)[0]}catch(b){q("secretariat-document-generator-save",b);let a=b instanceof Error?b.message.toLowerCase():"";a.includes("unique")&&(0,e.redirect)(D("duplicate")),(a.includes("foreign key")||a.includes("source"))&&(0,e.redirect)(D("source-invalid")),(0,e.redirect)(D("error"))}k||(0,e.redirect)(D("unavailable")),(0,d.revalidatePath)("/app/sekretariat/dokumen"),(0,d.revalidatePath)("/app/sekretariat/template"),(0,d.revalidatePath)("/app/sekretariat/program"),(0,d.revalidatePath)("/app/sekretariat/rapat"),(0,d.revalidatePath)("/app/sekretariat/notulen"),(0,d.revalidatePath)("/app/sekretariat/presensi"),(0,d.revalidatePath)("/app/sekretariat/surat"),(0,d.revalidatePath)("/app/pengurus/program"),N&&((0,d.revalidatePath)(`/app/bidang/${N}/rencana`),(0,d.revalidatePath)(`/app/bidang/${N}/kegiatan`)),(0,e.redirect)(`/app/sekretariat/dokumen/${k.id}/cetak?result=${k.operation}`)}(0,k.ensureServerEntryExports)([r,s,t,u,v,w]),(0,b.registerServerReference)(r,"40545e673c6d89591876dbc8d93206cf0eb8e32d62",null),(0,b.registerServerReference)(s,"40809474b4e980c85fee1bf5ec173fccca7d274d9a",null),(0,b.registerServerReference)(t,"40db18b7384f2ce9a211c454cf8465ec41d851b563",null),(0,b.registerServerReference)(u,"408fb2db8ac69eb38328d87e7dbb04f7a0d87ccfa6",null),(0,b.registerServerReference)(v,"406674fadcacd8a120cf0a0a7180faa80c8ff4e6c2",null),(0,b.registerServerReference)(w,"40e3402092ae73342e1a39add4c65a4c1764a0a57e",null),a.s(["T",0,v,"b",0,u,"R",0,r,"C",0,w,"u",0,s,"z",0,t])}];

//# sourceMappingURL=src_app_actions_secretariat-documents_ts_0vy62zcxnqmiv._.js.map