module.exports=[99123,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(66421),h=a.i(13095);let i=["baru","diproses","selesai"];async function j(a){let b=await (0,f.H)("secretariat:letters:write"),h=String(a.get("letter_date")??"").trim();h&&!(0,g.i)(h)&&(0,d.redirect)("/app/sekretariat/surat?result=invalid");let i=String(a.get("direction")??"").trim(),j=String(a.get("subject")??"").trim().replace(/\s+/g," "),k=String(a.get("counterpart")??"").trim().replace(/\s+/g," "),l=String(a.get("number")??"").trim(),m=String(a.get("assignee")??"").trim();["masuk","keluar"].includes(i)||(0,d.redirect)("/app/sekretariat/surat?result=invalid"),(j.length<3||j.length>300)&&(0,d.redirect)("/app/sekretariat/surat?result=invalid"),(k.length<2||k.length>200)&&(0,d.redirect)("/app/sekretariat/surat?result=invalid"),(l.length>100||l.includes("\n"))&&(0,d.redirect)("/app/sekretariat/surat?result=invalid"),(m.length<2||m.length>120)&&(0,d.redirect)("/app/sekretariat/surat?result=invalid");let n=!1;try{let a=(0,e.y)(),c=await a`
      WITH organization AS (
        SELECT id, timezone
        FROM v9.organizations
        WHERE id = ${b.organizationId}
          AND status = 'active'
        LIMIT 1
      ),
      inserted AS (
        INSERT INTO v9.secretariat_letters (
          organization_id,
          direction,
          number,
          subject,
          counterpart,
          letter_date,
          status,
          assignee_label,
          created_by,
          updated_by
        )
        SELECT
          organization.id,
          ${i},
          NULLIF(${l}, ''),
          ${j},
          ${k},
          COALESCE(NULLIF(${h}, '')::date, (now() AT TIME ZONE organization.timezone)::date),
          'baru',
          ${m},
          ${b.userId},
          ${b.userId}
        FROM organization
        RETURNING id, reference_no, organization_id, direction, number, subject, counterpart, status, letter_date
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id,
          actor_user_id,
          action,
          entity_type,
          entity_id,
          after_state
        )
        SELECT
          inserted.organization_id,
          ${b.userId},
          'secretariat_letter.registered',
          'secretariat_letter',
          inserted.id::text,
          jsonb_build_object(
            'reference_no', inserted.reference_no,
            'direction', inserted.direction,
            'number', inserted.number,
            'subject', inserted.subject,
            'counterpart', inserted.counterpart,
            'status', inserted.status,
            'letter_date', inserted.letter_date
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `,d=Array.isArray(c)?c:c.rows;n=!!d[0]?.reference_no}catch(b){let a=b instanceof Error?b.message:"Unknown letter registration error";console.error("[secretariat-letter] Registration failed:",a),a.toLowerCase().includes("unique")&&(0,d.redirect)("/app/sekretariat/surat?result=duplicate"),(0,d.redirect)("/app/sekretariat/surat?result=error")}n||(0,d.redirect)("/app/sekretariat/surat?result=unavailable"),(0,c.revalidatePath)("/app/sekretariat/surat"),(0,c.revalidatePath)("/app/sekretariat/ekspedisi"),(0,c.revalidatePath)("/app/sekretariat"),(0,d.redirect)("/app/sekretariat/surat?result=created")}async function k(a){let b=await (0,f.H)("secretariat:letters:write"),g=String(a.get("id")??"").trim(),h=String(a.get("next")??"").trim();/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(g)||(0,d.redirect)("/app/sekretariat/surat?result=invalid"),i.includes(h)||(0,d.redirect)("/app/sekretariat/surat?result=invalid");let j=[];try{let a=(0,e.y)(),c=await a`
    WITH target AS (
      SELECT id, status
      FROM v9.secretariat_letters
      WHERE id = ${g}
        AND organization_id = ${b.organizationId}
      FOR UPDATE
    ),
    allowed_transition AS (
      SELECT id
      FROM target
      WHERE (status = 'baru' AND ${h} = 'diproses')
         OR (status = 'diproses' AND ${h} = 'selesai')
    ),
    updated AS (
      UPDATE v9.secretariat_letters AS letter
      SET
        status = ${h},
        updated_by = ${b.userId},
        updated_at = now(),
        completed_at = CASE WHEN ${h} = 'selesai' THEN now() ELSE NULL END
      FROM allowed_transition
      WHERE letter.id = allowed_transition.id
      RETURNING letter.id, letter.reference_no, letter.organization_id, letter.status
    ),
    audit AS (
      INSERT INTO v9.audit_events (
        organization_id,
        actor_user_id,
        action,
        entity_type,
        entity_id,
        after_state
      )
      SELECT
        updated.organization_id,
        ${b.userId},
        'secretariat_letter.status.' || updated.status,
        'secretariat_letter',
        updated.id::text,
        jsonb_build_object('reference_no', updated.reference_no, 'status', updated.status)
      FROM updated
      RETURNING id
    )
    SELECT updated.id
    FROM updated
    INNER JOIN audit ON true
  `;j=Array.isArray(c)?c:c.rows}catch{console.error("[secretariat-letter] Status update failed"),(0,d.redirect)("/app/sekretariat/surat?result=error")}j?.length||(0,d.redirect)("/app/sekretariat/surat?result=transition"),(0,c.revalidatePath)("/app/sekretariat"),(0,c.revalidatePath)("/app/sekretariat/surat"),(0,c.revalidatePath)("/app/sekretariat/ekspedisi"),(0,d.redirect)("/app/sekretariat/surat?result=updated")}(0,h.ensureServerEntryExports)([j,k]),(0,b.registerServerReference)(j,"4060fc9e6982b67e4cee4c26f7d2cf0db8213d652c",null),(0,b.registerServerReference)(k,"40ec2e691e6b78941719edbdb3331ca51f10a66641",null),a.s(["c",0,k,"t",0,j])}];

//# sourceMappingURL=src_app_actions_secretariat-letters_ts_1s372lip0es1t._.js.map