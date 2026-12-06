module.exports=[55089,a=>{"use strict";var b=a.i(19789),c=a.i(88705),d=a.i(19447),e=a.i(88641),f=a.i(37936),g=a.i(18558);a.i(70396);var h=a.i(73727),i=a.i(61469),j=a.i(49529),k=a.i(72288);async function l(a){let b,c=await (0,j.H)("organization:read");(0,k._)(c,"organization:team:approve")||(0,h.redirect)("/app");let d=String(a.get("workplan_id")??"").trim(),e=String(a.get("review_note")??"").trim();(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d)||e.length<3||e.length>1e3)&&(0,h.redirect)("/app/pengurus/persetujuan?result=workplan-invalid");try{let a=(0,i.y)();b=(0,i._)(await a`
      WITH updated AS (
        UPDATE v9.field_workplans
        SET
          status = 'approved',
          approved_by = ${c.userId},
          approved_at = now(),
          updated_by = ${c.userId},
          updated_at = now()
        WHERE id = ${d}
          AND organization_id = ${c.organizationId}
          AND status = 'submitted'
          AND created_by IS DISTINCT FROM ${c.userId}
        RETURNING id, organization_id, field_key, reference_no, title, status,
          approved_by, approved_at
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          updated.organization_id,
          ${c.userId},
          'field_workplan.approved',
          'field_workplan',
          updated.id::text,
          jsonb_build_object(
            'reference_no', updated.reference_no,
            'field_key', updated.field_key,
            'title', updated.title,
            'status', updated.status,
            'approved_by', updated.approved_by,
            'approved_at', updated.approved_at,
            'review_note', NULLIF(${e}, '')
          )
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id, updated.field_key
      FROM updated
      INNER JOIN audit ON true
    `)[0]}catch(a){console.warn("[workplan-approval] Update failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),(0,h.redirect)("/app/pengurus/persetujuan?result=workplan-error")}b||(0,h.redirect)("/app/pengurus/persetujuan?result=workplan-stale"),(0,g.revalidatePath)("/app/pengurus/persetujuan"),(0,g.revalidatePath)(`/app/bidang/${b.field_key}/rencana`),(0,g.revalidatePath)(`/app/bidang/${b.field_key}`),(0,h.redirect)("/app/pengurus/persetujuan?result=workplan-approved")}(0,a.i(13095).ensureServerEntryExports)([l]),(0,f.registerServerReference)(l,"4096e277fc9431b58918e047fb1ec3454ffb4edac8",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"4038f46c54b231de43622611e07e9b701876097b37",()=>e.f,"40874a813481dd1c5e40572b96a12bab1c72b17cce",()=>c.B,"4096e277fc9431b58918e047fb1ec3454ffb4edac8",0,l,"40be57fed4f4b6d98be4bd64f6b9a2b36047319b74",()=>d.a,"40c7dd91dc6f6f2a495d4726f362f689bc4ee73f0c",()=>c.i,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m],55089)}];

//# sourceMappingURL=1oeh_server_app_app_%28area%29_pengurus_persetujuan_page_actions_1p19_3kwnwqa2.js.map