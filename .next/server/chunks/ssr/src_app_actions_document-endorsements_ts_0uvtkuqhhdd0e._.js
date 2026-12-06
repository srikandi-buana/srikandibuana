module.exports=[67325,a=>{"use strict";var b=a.i(37936),c=a.i(66680);a.i(70396);var d=a.i(73727),e=a.i(18558),f=a.i(61469),g=a.i(49529),h=a.i(5441),i=a.i(85611);async function j(a){let b=await (0,g.H)("secretariat:documents:write"),j=String(a.get("document_id")??""),k=String(a.get("generation_id")??""),l=String(a.get("version")??""),m=String(a.get("letter_kind")??"strategic"),n=a.get("stage"),o=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;o.test(j)&&o.test(k)&&["routine","strategic"].includes(m)&&l&&!(l.length>64)&&Number.isFinite(Date.parse(l))&&"yes"===a.get("confirm")&&(0,i._)(n)||(0,d.redirect)("/app/sekretariat/dokumen?result=invalid"),i.K[n];let p=await (0,h.Q)(b.organizationId,b.userId);(0,i.T)(n,p)||(0,d.redirect)("/app/sekretariat/dokumen?result=signing-denied");let q=(0,c.randomBytes)(32).toString("hex"),r=!1;try{(0,h.X)(q);let a=(0,f.y)(),c="penyusun"===n?await a`
      WITH locked AS MATERIALIZED (
        SELECT document.* FROM v9.secretariat_documents AS document
        WHERE document.id = ${j}::uuid AND document.organization_id = ${b.organizationId}
          AND document.updated_at = ${l}::timestamptz AND document.status = 'draft'
          AND document.visibility <> 'publik'
          AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = document.organization_id AND status = 'active')
          AND NULLIF(btrim(document.number), '') IS NOT NULL
          AND EXISTS (SELECT 1 FROM v9.role_assignments WHERE organization_id = document.organization_id
            AND user_id = ${b.userId} AND role_key = 'secretary' AND is_active)
        FOR UPDATE
      ), eligible AS MATERIALIZED (
        SELECT locked.id, generation.id AS generation_id, generation.revision_no, generation.content_sha256
        FROM locked
        JOIN LATERAL (
          SELECT id, template_code, revision_no, content_sha256 FROM v9.secretariat_document_generations
          WHERE document_id = locked.id ORDER BY revision_no DESC LIMIT 1
        ) AS generation ON true
        WHERE generation.id = ${k}::uuid
          AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS prior
            WHERE prior.document_id = locked.id AND prior.generation_id = generation.id
              AND prior.signer_role = 'secretary')
      ), receipt AS (
        INSERT INTO v9.secretariat_document_endorsements
          (organization_id, document_id, generation_id, revision_no, content_sha256, verification_token,
            signer_user_id, signer_name, signer_role, letter_kind, signed_at, document_snapshot)
        SELECT locked.organization_id, locked.id, eligible.generation_id, eligible.revision_no,
          eligible.content_sha256, ${q}, ${b.userId}, ${b.name}, 'secretary', ${m},
          clock_timestamp(),
          jsonb_build_object('number', locked.number, 'title', locked.title, 'document_date', locked.document_date,
            'visibility', locked.visibility, 'reference_no', locked.reference_no)
        FROM eligible JOIN locked ON locked.id = eligible.id
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${b.userId}, 'secretariat_document.compiled', 'secretariat_document', document_id::text,
          jsonb_build_object('endorsement_id', id, 'revision_no', revision_no, 'content_sha256', content_sha256,
            'signer_role', signer_role, 'letter_kind', letter_kind, 'stage', 'penyusun')
        FROM receipt RETURNING id
      ) SELECT receipt.id FROM receipt INNER JOIN audit ON true
    `:await a`
      WITH locked AS MATERIALIZED (
        SELECT document.* FROM v9.secretariat_documents AS document
        WHERE document.id = ${j}::uuid AND document.organization_id = ${b.organizationId}
          AND document.updated_at = ${l}::timestamptz AND document.status = 'draft'
          AND document.visibility <> 'publik'
          AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = document.organization_id AND status = 'active')
          AND NULLIF(btrim(document.number), '') IS NOT NULL
          AND EXISTS (SELECT 1 FROM v9.role_assignments WHERE organization_id = document.organization_id
            AND user_id = ${b.userId} AND role_key = 'chair' AND is_active)
        FOR UPDATE
      ), eligible AS MATERIALIZED (
        SELECT locked.id, generation.id AS generation_id, generation.revision_no, generation.content_sha256
        FROM locked
        JOIN LATERAL (
          SELECT id, template_code, revision_no, content_sha256 FROM v9.secretariat_document_generations
          WHERE document_id = locked.id ORDER BY revision_no DESC LIMIT 1
        ) AS generation ON true
        WHERE generation.id = ${k}::uuid
          AND EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS compiler
            WHERE compiler.document_id = locked.id AND compiler.generation_id = generation.id
              AND compiler.signer_role = 'secretary')
          AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS prior
            WHERE prior.document_id = locked.id AND prior.generation_id = generation.id
              AND prior.signer_role = 'chair')
      ), approved AS (
        UPDATE v9.secretariat_documents AS document
        SET status = 'final', finalized_by = ${b.userId}, finalized_at = clock_timestamp(),
          updated_by = ${b.userId}, updated_at = clock_timestamp()
        FROM eligible
        WHERE document.id = eligible.id
        RETURNING document.*
      ), receipt AS (
        INSERT INTO v9.secretariat_document_endorsements
          (organization_id, document_id, generation_id, revision_no, content_sha256, verification_token,
            signer_user_id, signer_name, signer_role, letter_kind, signed_at, document_snapshot)
        SELECT approved.organization_id, approved.id, eligible.generation_id, eligible.revision_no,
          eligible.content_sha256, ${q}, ${b.userId}, ${b.name}, 'chair', ${m}, approved.finalized_at,
          jsonb_build_object('number', approved.number, 'title', approved.title, 'document_date', approved.document_date,
            'visibility', approved.visibility, 'reference_no', approved.reference_no)
        FROM approved JOIN eligible ON eligible.id = approved.id
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${b.userId}, 'secretariat_document.endorsed', 'secretariat_document', document_id::text,
          jsonb_build_object('endorsement_id', id, 'revision_no', revision_no, 'content_sha256', content_sha256,
            'signer_role', signer_role, 'letter_kind', letter_kind, 'stage', 'penanggung_jawab')
        FROM receipt RETURNING id
      ) SELECT receipt.id FROM receipt INNER JOIN audit ON true
    `;r=1===(0,f._)(c).length}catch{console.error(`[document-endorsements] ${i.E[n]} signing failed`),(0,d.redirect)("/app/sekretariat/dokumen?result=signing-error")}r||(0,d.redirect)("/app/sekretariat/dokumen?result=signing-blocked"),(0,e.revalidatePath)("/app/sekretariat/dokumen"),(0,e.revalidatePath)(`/app/sekretariat/dokumen/${j}/cetak`),(0,e.revalidatePath)("/dokumen"),(0,d.redirect)(`/app/sekretariat/dokumen/${j}/cetak?result=${"penyusun"===n?"signed-compiler":"endorsed"}`)}(0,a.i(13095).ensureServerEntryExports)([j]),(0,b.registerServerReference)(j,"40d0e882e7a6d40b8bc1fb6652b1257dd29570b88d",null),a.s(["f",0,j])}];

//# sourceMappingURL=src_app_actions_document-endorsements_ts_0uvtkuqhhdd0e._.js.map