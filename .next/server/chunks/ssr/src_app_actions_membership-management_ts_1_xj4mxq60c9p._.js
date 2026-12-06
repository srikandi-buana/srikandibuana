module.exports=[1016,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529);async function g(a){let b,g=await (0,f.H)("membership:activate"),h=String(a.get("id")??"").trim(),i=String(a.get("decision")??"").trim(),j=String(a.get("member_number")??"").trim(),k=String(a.get("note")??"").trim();/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(h)||(0,d.redirect)("/app/sekretariat/anggota?result=invalid"),["active","inactive","left"].includes(i)||(0,d.redirect)("/app/sekretariat/anggota?result=invalid"),j&&!/^[A-Za-z0-9][A-Za-z0-9./-]{1,39}$/.test(j)&&(0,d.redirect)("/app/sekretariat/anggota?result=invalid"),k.length>1e3&&(0,d.redirect)("/app/sekretariat/anggota?result=invalid");let l=j?j.toUpperCase():null,m=(0,e.y)();try{b=await m`
    WITH target AS (
      SELECT membership.id
      FROM v9.memberships AS membership
      WHERE membership.id = ${h}
        AND membership.organization_id = ${g.organizationId}
        AND membership.status IN ('pending', 'active', 'inactive', 'left')
      FOR UPDATE
    ),
    updated AS (
      UPDATE v9.memberships AS membership
      SET
        status = ${i},
        member_number = COALESCE(${l}, membership.member_number),
        valid_from = CASE
          WHEN ${i} = 'active' THEN COALESCE(membership.valid_from, current_date)
          ELSE membership.valid_from
        END,
        valid_until = CASE
          WHEN ${i} IN ('inactive', 'left') THEN current_date
          ELSE NULL
        END,
        updated_at = now()
      FROM target
      WHERE membership.id = target.id
      RETURNING
        membership.id,
        membership.organization_id,
        membership.person_id,
        membership.member_number,
        membership.status,
        membership.valid_from,
        membership.valid_until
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
        ${g.userId},
        'membership.status.' || updated.status,
        'membership',
        updated.id::text,
        jsonb_build_object(
          'member_number', updated.member_number,
          'status', updated.status,
          'valid_from', updated.valid_from,
          'valid_until', updated.valid_until,
          'note', NULLIF(${k}, '')
        )
      FROM updated
      RETURNING id
    )
    SELECT updated.id::text AS id, updated.status
    FROM updated
    INNER JOIN audit ON true
    `}catch(b){let a=b instanceof Error?b.message:"Unknown membership update error";console.error("[membership-status] Update failed:",a),a.toLowerCase().includes("unique")&&(0,d.redirect)("/app/sekretariat/anggota?result=duplicate"),(0,d.redirect)("/app/sekretariat/anggota?result=error")}1!==(0,e._)(b).length&&(0,d.redirect)("/app/sekretariat/anggota?result=stale"),(0,c.revalidatePath)("/app/sekretariat/anggota"),(0,c.revalidatePath)("/app/pengurus/anggota"),(0,c.revalidatePath)("/app/anggota"),(0,d.redirect)(`/app/sekretariat/anggota?result=${i}`)}(0,a.i(13095).ensureServerEntryExports)([g]),(0,b.registerServerReference)(g,"40c50d7ce936aae48bc2da814dbc3f062c8b7d3642",null),a.s(["f",0,g])}];

//# sourceMappingURL=src_app_actions_membership-management_ts_1_xj4mxq60c9p._.js.map