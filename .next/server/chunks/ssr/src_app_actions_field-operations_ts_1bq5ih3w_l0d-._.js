module.exports=[68775,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(72288),h=a.i(44554);function i(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function j(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function k(a){return a.trim().replace(/\s+/g," ")}function l(a){return String(a.get("field_key")??"").trim()}function m(a,b,c){h.j[b]||(0,d.redirect)("/app/bidang"),(0,g._)(a,c)||(0,d.redirect)("/app")}function n(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}function o(a,b){return`/app/bidang/${a}/${b}`}function p(a,b,c){return`${o(a,b)}?result=${c}`}async function q(a){let b=await (0,f.H)(),g=l(a);m(b,g,`field:${g}:workplan:write`);let h=k(String(a.get("title")??"")),i=String(a.get("objective")??"").trim(),q=String(a.get("period_start")??"").trim(),r=String(a.get("period_end")??"").trim();(h.length<3||h.length>300||i.length>5e3||!j(q)||!j(r)||r<q)&&(0,d.redirect)(p(g,"rencana","invalid"));let s=!1;try{let a=(0,e.y)(),c=await a`
      WITH inserted AS (
        INSERT INTO v9.field_workplans (
          organization_id, field_key, title, objective, period_start, period_end,
          status, created_by, updated_by
        )
        SELECT
          ${b.organizationId},
          field.field_key,
          ${h},
          NULLIF(${i}, ''),
          ${q}::date,
          ${r}::date,
          'draft',
          ${b.userId},
          ${b.userId}
        FROM v9.field_applications AS field
        WHERE field.field_key = ${g}
          AND field.organization_id = ${b.organizationId}
          AND field.is_enabled = true
        RETURNING id, reference_no, organization_id, field_key, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          inserted.organization_id,
          ${b.userId},
          'field_workplan.created',
          'field_workplan',
          inserted.id::text,
          jsonb_build_object(
            'reference_no', inserted.reference_no,
            'field_key', inserted.field_key,
            'title', inserted.title,
            'status', inserted.status
          ))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;s=1===(0,e._)(c).length}catch(a){n("field-workplan-create",a),(0,d.redirect)(p(g,"rencana","error"))}s||(0,d.redirect)(p(g,"rencana","unavailable")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"rencana")),(0,d.redirect)(p(g,"rencana","workplan-created"))}async function r(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("workplan_id")??"").trim();m(b,g,`field:${g}:workplan:write`),i(h)||(0,d.redirect)(p(g,"rencana","invalid"));let j=!1;try{let a=(0,e.y)(),c=await a`
      WITH current_workplan AS (
        SELECT id, organization_id, field_key, reference_no, title, status, submitted_at,
          reviewed_at, reviewed_by, review_note
        FROM v9.field_workplans
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
          AND status IN ('draft','rejected')
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.field_workplans AS workplan
        SET status = 'submitted',
            submitted_at = now(),
            reviewed_at = NULL,
            reviewed_by = NULL,
            review_note = NULL,
            updated_by = ${b.userId},
            updated_at = now()
        FROM current_workplan
        WHERE workplan.id = current_workplan.id
        RETURNING workplan.id, workplan.organization_id, workplan.field_key,
          workplan.reference_no, workplan.title, workplan.status, workplan.submitted_at
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT updated.organization_id, ${b.userId},
          CASE WHEN current_workplan.status = 'rejected' THEN 'field_workplan.resubmitted'
            ELSE 'field_workplan.submitted' END,
          'field_workplan', updated.id::text,
          jsonb_build_object('reference_no', current_workplan.reference_no,
            'field_key', current_workplan.field_key, 'title', current_workplan.title,
            'previous_status', current_workplan.status, 'previous_reviewed_at', current_workplan.reviewed_at,
            'previous_reviewed_by', current_workplan.reviewed_by, 'previous_review_note', current_workplan.review_note)),
          jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
            'title', updated.title, 'status', updated.status, 'submitted_at', updated.submitted_at))
        FROM updated
        INNER JOIN current_workplan ON current_workplan.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;j=1===(0,e._)(c).length}catch(a){n("field-workplan-submit",a),(0,d.redirect)(p(g,"rencana","error"))}j||(0,d.redirect)(p(g,"rencana","stale")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"rencana")),(0,c.revalidatePath)("/app/pengurus/program"),(0,d.redirect)(p(g,"rencana","workplan-submitted"))}async function s(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("workplan_id")??"").trim();m(b,g,`field:${g}:workplan:write`);let q=k(String(a.get("title")??"")),r=String(a.get("objective")??"").trim(),s=String(a.get("period_start")??"").trim(),t=String(a.get("period_end")??"").trim();(!i(h)||q.length<3||q.length>300||r.length>5e3||!j(s)||!j(t)||t<s)&&(0,d.redirect)(p(g,"rencana","invalid"));let u=!1;try{let a=(0,e.y)(),c=await a`
      WITH current_workplan AS (
        SELECT id, organization_id, field_key, reference_no, title, objective, period_start, period_end
        FROM v9.field_workplans
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
          AND status IN ('draft','rejected')
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.field_workplans AS workplan
        SET title = ${q}, objective = NULLIF(${r}, ''),
            period_start = ${s}::date, period_end = ${t}::date,
            updated_by = ${b.userId}, updated_at = now()
        FROM current_workplan
        WHERE workplan.id = current_workplan.id
        RETURNING workplan.id, workplan.organization_id, workplan.field_key,
          workplan.reference_no, workplan.title, workplan.objective,
          workplan.period_start, workplan.period_end, workplan.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT updated.organization_id, ${b.userId}, 'field_workplan.updated',
          'field_workplan', updated.id::text,
          jsonb_build_object('title', current_workplan.title, 'objective', current_workplan.objective,
            'period_start', current_workplan.period_start, 'period_end', current_workplan.period_end)),
          jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
            'title', updated.title, 'objective', updated.objective,
            'period_start', updated.period_start, 'period_end', updated.period_end, 'status', updated.status))
        FROM updated
        INNER JOIN current_workplan ON current_workplan.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;u=1===(0,e._)(c).length}catch(a){n("field-workplan-update",a),(0,d.redirect)(p(g,"rencana","error"))}u||(0,d.redirect)(p(g,"rencana","stale")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"rencana")),(0,d.redirect)(p(g,"rencana","workplan-updated"))}async function t(a){let b=await (0,f.H)();(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let j=l(a),k=String(a.get("workplan_id")??"").trim(),m=String(a.get("review_note")??"").trim();h.j[j]||(0,d.redirect)("/app/bidang"),(!i(k)||m.length<3||m.length>1e3)&&(0,d.redirect)("/app/pengurus/program?result=invalid");let p=!1;try{let a=(0,e.y)(),c=await a`
      WITH current_workplan AS (
        SELECT id, organization_id, field_key, reference_no, title, status, created_by
        FROM v9.field_workplans
        WHERE id = ${k}
          AND organization_id = ${b.organizationId}
          AND field_key = ${j}
          AND status = 'submitted'
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.field_workplans AS workplan
        SET status = 'rejected', reviewed_at = now(), reviewed_by = ${b.userId},
            review_note = ${m}, updated_by = ${b.userId}, updated_at = now()
        FROM current_workplan
        WHERE workplan.id = current_workplan.id
          AND current_workplan.created_by IS DISTINCT FROM ${b.userId}
        RETURNING workplan.id, workplan.organization_id, workplan.field_key,
          workplan.reference_no, workplan.title, workplan.status,
          workplan.reviewed_at, workplan.reviewed_by, workplan.review_note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT updated.organization_id, ${b.userId}, 'field_workplan.rejected',
          'field_workplan', updated.id::text,
          jsonb_build_object('reference_no', current_workplan.reference_no,
            'field_key', current_workplan.field_key, 'title', current_workplan.title, 'status', current_workplan.status)),
          jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
            'title', updated.title, 'status', updated.status, 'reviewed_at', updated.reviewed_at,
            'reviewed_by', updated.reviewed_by, 'review_note', updated.review_note))
        FROM updated
        INNER JOIN current_workplan ON current_workplan.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;p=1===(0,e._)(c).length}catch(a){n("field-workplan-reject",a),(0,d.redirect)("/app/pengurus/program?result=error")}p||(0,d.redirect)("/app/pengurus/program?result=stale"),(0,c.revalidatePath)("/app/pengurus/program"),(0,c.revalidatePath)(o(j,"rencana")),(0,d.redirect)("/app/pengurus/program?result=workplan-rejected")}async function u(a){let b=await (0,f.H)();(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let j=l(a),k=String(a.get("workplan_id")??"").trim(),m=String(a.get("review_note")??"").trim();h.j[j]||(0,d.redirect)("/app/bidang"),(!i(k)||m.length<3||m.length>1e3)&&(0,d.redirect)("/app/pengurus/program?result=invalid");let p=!1;try{let a=(0,e.y)(),c=await a`
      WITH current_workplan AS (
        SELECT id, organization_id, field_key, reference_no, title, status, created_by
        FROM v9.field_workplans
        WHERE id = ${k}
          AND organization_id = ${b.organizationId}
          AND field_key = ${j}
          AND status = 'submitted'
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.field_workplans AS workplan
        SET status = 'approved', approved_at = now(), approved_by = ${b.userId},
            updated_by = ${b.userId}, updated_at = now()
        FROM current_workplan
        WHERE workplan.id = current_workplan.id
          AND current_workplan.created_by IS DISTINCT FROM ${b.userId}
        RETURNING workplan.id, workplan.organization_id, workplan.field_key,
          workplan.reference_no, workplan.title, workplan.status, workplan.approved_at,
          workplan.review_note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT updated.organization_id, ${b.userId}, 'field_workplan.approved',
          'field_workplan', updated.id::text,
          jsonb_build_object('reference_no', current_workplan.reference_no,
            'field_key', current_workplan.field_key, 'title', current_workplan.title, 'status', current_workplan.status)),
          jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
            'title', updated.title, 'status', updated.status, 'approved_at', updated.approved_at,
            'review_note', NULLIF(${m}, '')))
        FROM updated
        INNER JOIN current_workplan ON current_workplan.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;p=1===(0,e._)(c).length}catch(a){n("field-workplan-approve",a),(0,d.redirect)("/app/pengurus/program?result=error")}p||(0,d.redirect)("/app/pengurus/program?result=stale"),(0,c.revalidatePath)("/app/pengurus/program"),(0,c.revalidatePath)(o(j,"rencana")),(0,d.redirect)("/app/pengurus/program?result=workplan-approved")}async function v(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("workplan_id")??"").trim(),j=String(a.get("next_status")??"").trim();m(b,g,`field:${g}:workplan:write`),i(h)&&["active","completed"].includes(j)||(0,d.redirect)(p(g,"rencana","invalid"));let k=!1;try{let a=(0,e.y)(),c=await a`
      WITH current_workplan AS (
        SELECT id, organization_id, field_key, reference_no, title, status
        FROM v9.field_workplans
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.field_workplans AS workplan
        SET status = ${j}, updated_by = ${b.userId}, updated_at = now()
        FROM current_workplan
        WHERE workplan.id = current_workplan.id
          AND ((current_workplan.status = 'approved' AND ${j} = 'active')
            OR (current_workplan.status = 'active' AND ${j} = 'completed'))
        RETURNING workplan.id, workplan.organization_id, workplan.field_key,
          workplan.reference_no, workplan.title, workplan.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT updated.organization_id, ${b.userId}, 'field_workplan.status.' || updated.status,
          'field_workplan', updated.id::text,
          jsonb_build_object('reference_no', current_workplan.reference_no,
            'field_key', current_workplan.field_key, 'title', current_workplan.title, 'status', current_workplan.status)),
          jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
            'title', updated.title, 'status', updated.status))
        FROM updated
        INNER JOIN current_workplan ON current_workplan.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;k=1===(0,e._)(c).length}catch(a){n("field-workplan-status",a),(0,d.redirect)(p(g,"rencana","error"))}k||(0,d.redirect)(p(g,"rencana","stale")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"rencana")),(0,c.revalidatePath)("/app/pengurus/program"),(0,d.redirect)(p(g,"rencana","workplan-status-updated"))}async function w(a){let b=await (0,f.H)(),g=l(a);m(b,g,`field:${g}:program:write`);let h=k(String(a.get("title")??"")),q=String(a.get("objective")??"").trim(),r=String(a.get("workplan_id")??"").trim(),s=String(a.get("period_start")??"").trim(),t=String(a.get("period_end")??"").trim(),u=String(a.get("budget_request")??"").trim(),v=""===u?null:Number(u);(h.length<3||h.length>300||q.length>5e3||r&&!i(r)||s&&!j(s)||t&&!j(t)||s&&t&&t<s||null!==v&&(!Number.isFinite(v)||v<0||v>1e12))&&(0,d.redirect)(p(g,"rencana","invalid"));let w=!1;try{let a=(0,e.y)(),c=await a`
      WITH inserted AS (
        INSERT INTO v9.field_programs (
          organization_id, field_key, workplan_id, title, objective,
          period_start, period_end, status, budget_request, created_by, updated_by
        )
        SELECT
          ${b.organizationId},
          field.field_key,
          NULLIF(${r}, '')::uuid,
          ${h},
          NULLIF(${q}, ''),
          NULLIF(${s}, '')::date,
          NULLIF(${t}, '')::date,
          'draft',
          ${v},
          ${b.userId},
          ${b.userId}
        FROM v9.field_applications AS field
        LEFT JOIN v9.field_workplans AS workplan
          ON workplan.id = NULLIF(${r}, '')::uuid
          AND workplan.organization_id = field.organization_id
          AND workplan.field_key = field.field_key
          AND workplan.status IN ('submitted','approved','active')
        WHERE field.field_key = ${g}
          AND field.organization_id = ${b.organizationId}
          AND field.is_enabled = true
          AND (NULLIF(${r}, '') IS NULL OR workplan.id IS NOT NULL)
        RETURNING id, reference_no, organization_id, field_key, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'field_program.created',
          'field_program', id::text,
          jsonb_build_object('reference_no', reference_no, 'field_key', field_key, 'title', title, 'status', status))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;w=1===(0,e._)(c).length}catch(a){n("field-program-create",a),(0,d.redirect)(p(g,"rencana","error"))}w||(0,d.redirect)(p(g,"rencana","unavailable")),(0,c.revalidatePath)(o(g,"rencana")),(0,d.redirect)(p(g,"rencana","program-created"))}async function x(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("program_id")??"").trim();m(b,g,`field:${g}:program:write`);let q=k(String(a.get("title")??"")),r=String(a.get("objective")??"").trim(),s=String(a.get("period_start")??"").trim(),t=String(a.get("period_end")??"").trim(),u=String(a.get("budget_request")??"").trim(),v=""===u?null:Number(u);(!i(h)||q.length<3||q.length>300||r.length>5e3||s&&!j(s)||t&&!j(t)||s&&t&&t<s||null!==v&&(!Number.isFinite(v)||v<0||v>1e12))&&(0,d.redirect)(p(g,"rencana","invalid"));let w=!1;try{let a=(0,e.y)(),c=await a`
      WITH current_program AS (
        SELECT id, organization_id, field_key, reference_no, title, objective,
          period_start, period_end, budget_request, status
        FROM v9.field_programs
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
          AND status IN ('draft','planned')
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.field_programs AS program
        SET title = ${q},
            objective = NULLIF(${r}, ''),
            period_start = NULLIF(${s}, '')::date,
            period_end = NULLIF(${t}, '')::date,
            budget_request = ${v},
            updated_by = ${b.userId},
            updated_at = now()
        FROM current_program
        WHERE program.id = current_program.id
        RETURNING program.id, program.organization_id, program.field_key,
          program.reference_no, program.title, program.objective,
          program.period_start, program.period_end, program.budget_request, program.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT updated.organization_id, ${b.userId}, 'field_program.updated',
          'field_program', updated.id::text,
          jsonb_build_object('title', current_program.title, 'objective', current_program.objective,
            'period_start', current_program.period_start, 'period_end', current_program.period_end,
            'budget_request', current_program.budget_request)),
          jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
            'title', updated.title, 'objective', updated.objective,
            'period_start', updated.period_start, 'period_end', updated.period_end,
            'budget_request', updated.budget_request, 'status', updated.status))
        FROM updated
        INNER JOIN current_program ON current_program.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;w=1===(0,e._)(c).length}catch(a){n("field-program-update",a),(0,d.redirect)(p(g,"rencana","error"))}w||(0,d.redirect)(p(g,"rencana","stale")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"rencana")),(0,c.revalidatePath)("/app/pengurus/program"),(0,d.redirect)(p(g,"rencana","program-updated"))}async function y(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("program_id")??"").trim(),j=String(a.get("next_status")??"").trim();m(b,g,`field:${g}:program:write`),i(h)&&["planned","active","paused","completed","cancelled"].includes(j)||(0,d.redirect)(p(g,"rencana","invalid"));let k=!1;try{let a=(0,e.y)(),c=await a`
      WITH current_program AS (
        SELECT id, organization_id, field_key, reference_no, title, status
        FROM v9.field_programs
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.field_programs AS program
        SET status = ${j}, updated_by = ${b.userId}, updated_at = now()
        FROM current_program
        WHERE program.id = current_program.id
          AND (
            (current_program.status = 'draft' AND ${j} IN ('planned','cancelled'))
            OR (current_program.status = 'planned' AND ${j} IN ('active','paused','cancelled'))
            OR (current_program.status = 'active' AND ${j} IN ('paused','completed','cancelled'))
            OR (current_program.status = 'paused' AND ${j} IN ('active','cancelled'))
          )
        RETURNING program.id, program.organization_id, program.field_key,
          program.reference_no, program.title, program.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state
        )
        SELECT updated.organization_id, ${b.userId},
          'field_program.status.' || updated.status, 'field_program', updated.id::text,
          jsonb_build_object('reference_no', current_program.reference_no, 'field_key', current_program.field_key,
            'title', current_program.title, 'status', current_program.status)),
          jsonb_build_object('reference_no', updated.reference_no, 'field_key', updated.field_key,
            'title', updated.title, 'status', updated.status))
        FROM updated
        INNER JOIN current_program ON current_program.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;k=1===(0,e._)(c).length}catch(a){n("field-program-status",a),(0,d.redirect)(p(g,"rencana","error"))}k||(0,d.redirect)(p(g,"rencana","stale")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"rencana")),(0,c.revalidatePath)("/app/pengurus/program"),(0,d.redirect)(p(g,"rencana","program-status-updated"))}async function z(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("program_id")??"").trim();m(b,g,`field:${g}:program:write`);let j=k(String(a.get("indicator_label")??"")),q=String(a.get("unit_label")??"").trim(),r=String(a.get("target_value")??"").trim(),s=String(a.get("note")??"").trim(),t=r?Number(r):null;(!i(h)||j.length<2||j.length>240||q.length>60||s.length>1e3||null!==t&&(!Number.isFinite(t)||t<0))&&(0,d.redirect)(p(g,"rencana","invalid"));let u=!1;try{let a=(0,e.y)(),c=await a`
      WITH inserted AS (
        INSERT INTO v9.field_program_indicators (
          organization_id, field_key, program_id, indicator_label,
          target_value, unit_label, note, created_by, updated_by
        )
        SELECT
          ${b.organizationId},
          program.field_key,
          program.id,
          ${j},
          ${t},
          NULLIF(${q}, ''),
          NULLIF(${s}, ''),
          ${b.userId},
          ${b.userId}
        FROM v9.field_programs AS program
        WHERE program.id = ${h}
          AND program.organization_id = ${b.organizationId}
          AND program.field_key = ${g}
          AND program.status <> 'cancelled'
        RETURNING id, program_id, field_key, indicator_label, target_value
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${b.organizationId}, ${b.userId}, 'field_program_indicator.created',
          'field_program_indicator', id::text,
          jsonb_build_object('program_id', program_id, 'field_key', field_key,
            'indicator_label', indicator_label, 'target_value', target_value))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;u=1===(0,e._)(c).length}catch(a){n("field-program-indicator-create",a),(0,d.redirect)(p(g,"rencana","error"))}u||(0,d.redirect)(p(g,"rencana","stale")),(0,c.revalidatePath)(o(g,"rencana")),(0,d.redirect)(p(g,"rencana","indicator-created"))}async function A(a){let b=await (0,f.H)(),g=l(a);m(b,g,`field:${g}:activity:write`);let h=k(String(a.get("title")??"")),q=String(a.get("program_id")??"").trim(),r=String(a.get("activity_date")??"").trim(),s=String(a.get("start_time")??"").trim(),t=String(a.get("end_time")??"").trim(),u=String(a.get("location")??"").trim(),v=String(a.get("description")??"").trim(),w=String(a.get("responsible_label")??"").trim(),x="on"===a.get("open_to_public");(h.length<3||h.length>300||q&&!i(q)||!j(r)||s&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)||t&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)||s&&t&&t<=s||u.length>300||v.length>5e3||w.length>160)&&(0,d.redirect)(p(g,"kegiatan","invalid"));let y=!1;try{let a=(0,e.y)(),c=await a`
      WITH inserted AS (
        INSERT INTO v9.field_activities (
          organization_id, field_key, program_id, title, activity_date,
          start_time, end_time, location, description, responsible_label,
          status, open_to_public, created_by, updated_by
        )
        SELECT
          ${b.organizationId},
          field.field_key,
          NULLIF(${q}, '')::uuid,
          ${h},
          ${r}::date,
          NULLIF(${s}, '')::time,
          NULLIF(${t}, '')::time,
          NULLIF(${u}, ''),
          NULLIF(${v}, ''),
          NULLIF(${w}, ''),
          'scheduled',
          ${x},
          ${b.userId},
          ${b.userId}
        FROM v9.field_applications AS field
        LEFT JOIN v9.field_programs AS program
          ON program.id = NULLIF(${q}, '')::uuid
          AND program.organization_id = field.organization_id
          AND program.field_key = field.field_key
          AND program.status <> 'cancelled'
        WHERE field.field_key = ${g}
          AND field.organization_id = ${b.organizationId}
          AND field.is_enabled = true
          AND (NULLIF(${q}, '') IS NULL OR program.id IS NOT NULL)
        RETURNING id, reference_no, organization_id, field_key, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'field_activity.created',
          'field_activity', id::text,
          jsonb_build_object('reference_no', reference_no, 'field_key', field_key, 'title', title, 'status', status))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;y=1===(0,e._)(c).length}catch(a){n("field-activity-create",a),(0,d.redirect)(p(g,"kegiatan","error"))}y||(0,d.redirect)(p(g,"kegiatan","unavailable")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"kegiatan")),(0,d.redirect)(p(g,"kegiatan","activity-created"))}async function B(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("activity_id")??"").trim(),j=String(a.get("next_status")??"").trim();m(b,g,`field:${g}:activity:write`),i(h)&&["in_progress","completed","cancelled"].includes(j)||(0,d.redirect)(p(g,"kegiatan","invalid"));let k=!1;try{let a=(0,e.y)(),c=await a`
      WITH updated AS (
        UPDATE v9.field_activities
        SET status = ${j},
            updated_by = ${b.userId},
            updated_at = now(),
            completed_at = CASE WHEN ${j} = 'completed' THEN now() ELSE NULL END,
            cancelled_at = CASE WHEN ${j} = 'cancelled' THEN now() ELSE NULL END
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
          AND (
            (status = 'scheduled' AND ${j} IN ('in_progress','cancelled'))
            OR (status = 'in_progress' AND ${j} IN ('completed','cancelled'))
          )
        RETURNING id, reference_no, organization_id, field_key, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'field_activity.status.' || status,
          'field_activity', id::text,
          jsonb_build_object('reference_no', reference_no, 'field_key', field_key, 'title', title, 'status', status))
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;k=1===(0,e._)(c).length}catch(a){n("field-activity-status",a),(0,d.redirect)(p(g,"kegiatan","error"))}k||(0,d.redirect)(p(g,"kegiatan","stale")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"kegiatan")),(0,d.redirect)(p(g,"kegiatan","activity-updated"))}async function C(a){let b=await (0,f.H)(),g=l(a);m(b,g,`field:${g}:task:write`);let h=k(String(a.get("title")??"")),q=String(a.get("description")??"").trim(),r=String(a.get("program_id")??"").trim(),s=String(a.get("activity_id")??"").trim(),t=String(a.get("assignee_label")??"").trim(),u=String(a.get("due_date")??"").trim(),v=String(a.get("priority")??"sedang").trim();(h.length<3||h.length>300||q.length>5e3||r&&!i(r)||s&&!i(s)||t.length>160||u&&!j(u)||!["tinggi","sedang","rendah"].includes(v))&&(0,d.redirect)(p(g,"tugas","invalid"));let w=!1;try{let a=(0,e.y)(),c=await a`
      WITH inserted AS (
        INSERT INTO v9.field_tasks (
          organization_id, field_key, program_id, activity_id, title, description,
          assignee_label, due_date, priority, status, created_by, updated_by
        )
        SELECT
          ${b.organizationId},
          field.field_key,
          NULLIF(${r}, '')::uuid,
          NULLIF(${s}, '')::uuid,
          ${h},
          NULLIF(${q}, ''),
          NULLIF(${t}, ''),
          NULLIF(${u}, '')::date,
          ${v},
          'belum',
          ${b.userId},
          ${b.userId}
        FROM v9.field_applications AS field
        LEFT JOIN v9.field_programs AS program
          ON program.id = NULLIF(${r}, '')::uuid
          AND program.organization_id = field.organization_id
          AND program.field_key = field.field_key
          AND program.status <> 'cancelled'
        LEFT JOIN v9.field_activities AS activity
          ON activity.id = NULLIF(${s}, '')::uuid
          AND activity.organization_id = field.organization_id
          AND activity.field_key = field.field_key
          AND activity.status <> 'cancelled'
        WHERE field.field_key = ${g}
          AND field.organization_id = ${b.organizationId}
          AND field.is_enabled = true
          AND (NULLIF(${r}, '') IS NULL OR program.id IS NOT NULL)
          AND (NULLIF(${s}, '') IS NULL OR activity.id IS NOT NULL)
        RETURNING id, reference_no, organization_id, field_key, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'field_task.created',
          'field_task', id::text,
          jsonb_build_object('reference_no', reference_no, 'field_key', field_key, 'title', title, 'status', status))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;w=1===(0,e._)(c).length}catch(a){n("field-task-create",a),(0,d.redirect)(p(g,"tugas","error"))}w||(0,d.redirect)(p(g,"tugas","unavailable")),(0,c.revalidatePath)(o(g,"tugas")),(0,d.redirect)(p(g,"tugas","task-created"))}async function D(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("task_id")??"").trim(),j=String(a.get("next_status")??"").trim();m(b,g,`field:${g}:task:write`),i(h)&&["belum","proses","selesai","dibatalkan"].includes(j)||(0,d.redirect)(p(g,"tugas","invalid"));let k=!1;try{let a=(0,e.y)(),c=await a`
      WITH updated AS (
        UPDATE v9.field_tasks
        SET status = ${j},
            completed_at = CASE WHEN ${j} = 'selesai' THEN now() ELSE NULL END,
            updated_by = ${b.userId},
            updated_at = now()
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
          AND (
            (status = 'belum' AND ${j} IN ('proses','dibatalkan'))
            OR (status = 'proses' AND ${j} IN ('belum','selesai','dibatalkan'))
          )
        RETURNING id, reference_no, organization_id, field_key, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'field_task.status.' || status,
          'field_task', id::text,
          jsonb_build_object('reference_no', reference_no, 'field_key', field_key, 'title', title, 'status', status))
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;k=1===(0,e._)(c).length}catch(a){n("field-task-status",a),(0,d.redirect)(p(g,"tugas","error"))}k||(0,d.redirect)(p(g,"tugas","stale")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,c.revalidatePath)(o(g,"tugas")),(0,d.redirect)(p(g,"tugas","task-updated"))}async function E(a){let b=await (0,f.H)(),g=l(a),h=String(a.get("indicator_id")??"").trim();m(b,g,`field:${g}:program:write`);let j=String(a.get("actual_value")??"").trim(),k=String(a.get("note")??"").trim(),q=""===j?null:Number(j);(!i(h)||k.length>1e3||null!==q&&(!Number.isFinite(q)||q<0||q>1e12))&&(0,d.redirect)(p(g,"rencana","invalid"));let r=!1;try{let a=(0,e.y)(),c=await a`
      WITH changed AS (
        UPDATE v9.field_program_indicators AS indicator
        SET
          actual_value = ${q},
          note = NULLIF(${k}, ''),
          updated_by = ${b.userId},
          updated_at = now()
        FROM v9.field_programs AS program
        WHERE indicator.id = ${h}
          AND indicator.program_id = program.id
          AND indicator.organization_id = ${b.organizationId}
          AND indicator.field_key = ${g}
          AND program.organization_id = ${b.organizationId}
          AND program.field_key = ${g}
          AND program.status <> 'cancelled'
        RETURNING indicator.id, indicator.program_id, indicator.indicator_label,
          indicator.target_value, indicator.actual_value, indicator.unit_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'field_program_indicator.actual_updated',
          'field_program_indicator',
          changed.id::text,
          jsonb_build_object(
            'program_id', changed.program_id,
            'field_key', ${g}::text,
            'indicator_label', changed.indicator_label,
            'target_value', changed.target_value,
            'actual_value', changed.actual_value,
            'unit_label', changed.unit_label
          ))
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;r=1===(0,e._)(c).length}catch(a){n("field-program-indicator-actual",a),(0,d.redirect)(p(g,"rencana","error"))}r||(0,d.redirect)(p(g,"rencana","stale")),(0,c.revalidatePath)(o(g,"rencana")),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,d.redirect)(p(g,"rencana","indicator-updated"))}(0,a.i(13095).ensureServerEntryExports)([q,r,s,t,u,v,w,x,y,z,A,B,C,D,E]),(0,b.registerServerReference)(q,"40795f89cb8304af335fc3f563c24fbd5717889210",null),(0,b.registerServerReference)(r,"4024b0249f72f99b65589cab6d419aadf56f51c973",null),(0,b.registerServerReference)(s,"40bc56c3a744b743307c1cd111da534efa25aa956c",null),(0,b.registerServerReference)(t,"4077b43cacfe4ce99f6a26e554dcf2b119aa68aab1",null),(0,b.registerServerReference)(u,"4096030fbb352f4f374ca56e8a03159d2953d8b30b",null),(0,b.registerServerReference)(v,"40a5c5ec3b4f0b5fdbb5e3d19c44b5a78db2daa792",null),(0,b.registerServerReference)(w,"4099e77b72363b2d5f8f125905b28ceee3787fd70b",null),(0,b.registerServerReference)(x,"404783447c98962b625d9644959df4b6b764e4a5a4",null),(0,b.registerServerReference)(y,"405668aa9be91fbaf4f7cf35d3d73a10e8041ccc07",null),(0,b.registerServerReference)(z,"409bba4f38bee38436532e62c6abb88c8c390f6e1c",null),(0,b.registerServerReference)(A,"4024428d062f34b79d44c7a6a140f1cbb148ba7df6",null),(0,b.registerServerReference)(B,"4019584f7fbec418fa4754d27053a0d654f7228bec",null),(0,b.registerServerReference)(C,"407b8e67a617f0b3179d548d4c4b16d5752d7fcb77",null),(0,b.registerServerReference)(D,"40b2e2afbe522f86817751a067682de2486f8738ec",null),(0,b.registerServerReference)(E,"4072fdad167cf4d22ea0d5fc027e4c00b6f140856a",null),a.s(["G",0,z,"m",0,u,"n",0,y,"Y",0,v,"Z",0,A,"V",0,w,"P",0,C,"W",0,q,"u",0,t,"N",0,r,"f",0,B,"s",0,x,"X",0,E,"R",0,D,"U",0,s])}];

//# sourceMappingURL=src_app_actions_field-operations_ts_1bq5ih3w_l0d-._.js.map