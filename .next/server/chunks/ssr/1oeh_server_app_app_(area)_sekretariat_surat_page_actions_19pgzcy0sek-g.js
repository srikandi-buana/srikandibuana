module.exports=[37713,a=>{"use strict";var b=a.i(19789),c=a.i(99123),d=a.i(37936),e=a.i(18558);a.i(70396);var f=a.i(73727),g=a.i(61469),h=a.i(49529),i=a.i(66421);async function j(a){let b=await (0,h.H)("secretariat:letters:write"),c=(0,i.M)(a);c||(0,f.redirect)("/app/sekretariat/surat?result=invalid");let{id:d,version:j,subject:k,counterpart:l,number:m,assignee:n,date:o,reason:p}=c,q=!1;try{let a=(0,g.y)(),c=await a`
      WITH before_row AS MATERIALIZED (
        SELECT * FROM v9.secretariat_letters
        WHERE organization_id = ${b.organizationId} AND id = ${d}::uuid
          AND updated_at = ${j}::timestamptz AND status IN ('baru', 'diproses')
        FOR UPDATE
      ), changed AS (
        UPDATE v9.secretariat_letters AS letter
        SET subject = ${k}, counterpart = ${l}, number = NULLIF(${m}, ''),
          assignee_label = ${n}, letter_date = ${o}::date,
          updated_by = ${b.userId}, updated_at = clock_timestamp()
        FROM before_row
        WHERE letter.id = before_row.id AND letter.organization_id = before_row.organization_id
          AND letter.updated_at = before_row.updated_at
          AND (letter.subject, letter.counterpart, letter.number, letter.assignee_label, letter.letter_date)
            IS DISTINCT FROM (${k}, ${l}, NULLIF(${m}, ''), ${n}, ${o}::date)
        RETURNING letter.*
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${b.userId}, 'secretariat_letter.corrected', 'secretariat_letter', changed.id::text,
          jsonb_build_object('number', before_row.number, 'subject', before_row.subject, 'counterpart', before_row.counterpart,
            'assignee', before_row.assignee_label, 'letter_date', before_row.letter_date),
          jsonb_build_object('number', changed.number, 'subject', changed.subject, 'counterpart', changed.counterpart,
            'assignee', changed.assignee_label, 'letter_date', changed.letter_date, 'reason', ${p}::text)
        FROM changed JOIN before_row ON before_row.id = changed.id
        RETURNING id
      ) SELECT id::text FROM audit
    `;q=(0,g._)(c).length>0}catch(a){"23505"===(a&&"object"==typeof a&&"code"in a?a.code:"")&&(0,f.redirect)("/app/sekretariat/surat?result=duplicate"),console.error("[secretariat-letter] Correction failed"),(0,f.redirect)("/app/sekretariat/surat?result=error")}for(let a of(q||(0,f.redirect)("/app/sekretariat/surat?result=correction-blocked"),["/app/sekretariat","/app/sekretariat/surat","/app/sekretariat/ekspedisi","/app/sekretariat/laporan"]))(0,e.revalidatePath)(a);(0,f.redirect)("/app/sekretariat/surat?result=corrected")}(0,a.i(13095).ensureServerEntryExports)([j]),(0,d.registerServerReference)(j,"40a7dfda9f29f8c368dc0d61c4d2a5e920f033db6b",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"4060fc9e6982b67e4cee4c26f7d2cf0db8213d652c",()=>c.t,"40a7dfda9f29f8c368dc0d61c4d2a5e920f033db6b",0,j,"40ec2e691e6b78941719edbdb3331ca51f10a66641",()=>c.c,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m],37713)}];

//# sourceMappingURL=1oeh_server_app_app_%28area%29_sekretariat_surat_page_actions_19pgzcy0sek-g.js.map