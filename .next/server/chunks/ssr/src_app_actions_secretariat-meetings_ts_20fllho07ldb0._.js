module.exports=[73589,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(13095);let h=["pengurus","bidang","anggota"],i=new Set(["pengurus-harian","sekretariat","keuangan","organisasi","pertanian","pelatihan","usaha"]);function j(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function k(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function l(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}async function m(a){let b=await (0,f.H)("secretariat:meetings:write"),g=String(a.get("title")??"").trim().replace(/\s+/g," "),j=String(a.get("meeting_type")??"").trim(),m=String(a.get("meeting_date")??"").trim(),n=String(a.get("time_label")??"").trim(),o=String(a.get("location")??"").trim(),p=String(a.get("description")??"").trim(),q=String(a.get("unit_key")??"").trim(),r="on"===a.get("open_to_public");(g.length<3||g.length>300||!h.includes(j)||!k(m)||n.length>80||o.length>300||p.length>4e3||q&&!i.has(q))&&(0,d.redirect)("/app/sekretariat/rapat?result=invalid");let s=!1;try{let a=(0,e.y)(),c=await a`
      WITH organization AS (
        SELECT id, timezone
        FROM v9.organizations
        WHERE id = ${b.organizationId}
          AND status = 'active'
        LIMIT 1
      ),
      inserted AS (
        INSERT INTO v9.secretariat_meetings (
          organization_id, title, meeting_type, meeting_date,
          time_label, location, description, unit_id, open_to_public,
          created_by, updated_by
        )
        SELECT
          organization.id,
          ${g},
          ${j},
          ${m}::date,
          NULLIF(${n}, ''),
          NULLIF(${o}, ''),
          NULLIF(${p}, ''),
          unit.id,
          ${r},
          ${b.userId},
          ${b.userId}
        FROM organization
        LEFT JOIN v9.organization_units AS unit
          ON unit.organization_id = organization.id
          AND unit.unit_key = NULLIF(${q}, '')
        RETURNING id, organization_id, reference_no, title, meeting_date, status
      ),
      draft_minutes AS (
        INSERT INTO v9.secretariat_minutes (meeting_id, revision_no, status, prepared_by, prepared_by_label)
        SELECT inserted.id, 1, 'draft', ${b.userId}, ${b.name}
        FROM inserted
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          inserted.organization_id,
          ${b.userId},
          'secretariat_meeting.created',
          'secretariat_meeting',
          inserted.id::text,
          jsonb_build_object(
            'reference_no', inserted.reference_no,
            'title', inserted.title,
            'meeting_date', inserted.meeting_date,
            'status', inserted.status
          )
        FROM inserted
        INNER JOIN draft_minutes ON true
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;s=1===(0,e._)(c).length}catch(a){l("secretariat-meeting-create",a),(0,d.redirect)("/app/sekretariat/rapat?result=error")}s||(0,d.redirect)("/app/sekretariat/rapat?result=unavailable"),(0,c.revalidatePath)("/app/sekretariat/rapat"),(0,c.revalidatePath)("/app/sekretariat/agenda"),(0,c.revalidatePath)("/app/sekretariat/notulen"),(0,d.redirect)("/app/sekretariat/rapat?result=created")}async function n(a){let b=await (0,f.H)("secretariat:meetings:write"),g=String(a.get("id")??"").trim(),h=String(a.get("next")??"").trim();j(g)&&["completed","cancelled"].includes(h)||(0,d.redirect)("/app/sekretariat/rapat?result=invalid");let i=!1;try{let a=(0,e.y)(),c=await a`
      WITH updated AS (
        UPDATE v9.secretariat_meetings
        SET
          status = ${h},
          updated_by = ${b.userId},
          updated_at = now(),
          completed_at = CASE WHEN ${h} = 'completed' THEN now() ELSE NULL END,
          cancelled_at = CASE WHEN ${h} = 'cancelled' THEN now() ELSE NULL END
        WHERE id = ${g}
          AND organization_id = ${b.organizationId}
          AND status = 'scheduled'
        RETURNING id, organization_id, reference_no, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'secretariat_meeting.status.' || status,
          'secretariat_meeting',
          id::text,
          jsonb_build_object('reference_no', reference_no, 'status', status)
        FROM updated
        RETURNING id
      )
      SELECT updated.id
      FROM updated
      INNER JOIN audit ON true
    `;i=1===(0,e._)(c).length}catch(a){l("secretariat-meeting-status",a),(0,d.redirect)("/app/sekretariat/rapat?result=error")}i||(0,d.redirect)("/app/sekretariat/rapat?result=stale"),(0,c.revalidatePath)("/app/sekretariat/rapat"),(0,c.revalidatePath)("/app/sekretariat/agenda"),(0,d.redirect)("/app/sekretariat/rapat?result=updated")}async function o(a){let b=await (0,f.H)("secretariat:minutes:write"),g=String(a.get("meeting_id")??"").trim(),h=String(a.get("opening_notes")??"").trim(),i=String(a.get("discussion_notes")??"").trim(),k=String(a.get("closing_notes")??"").trim();(!j(g)||h.length>1e4||i.length>3e4||k.length>1e4)&&(0,d.redirect)("/app/sekretariat/notulen?result=invalid");let m=!1;try{let a=(0,e.y)(),c=await a`
      WITH updated AS (
        UPDATE v9.secretariat_minutes AS minutes
        SET
          opening_notes = NULLIF(${h}, ''),
          discussion_notes = NULLIF(${i}, ''),
          closing_notes = NULLIF(${k}, ''),
          prepared_by = ${b.userId},
          prepared_by_label = ${b.name},
          updated_at = now()
        FROM v9.secretariat_meetings AS meeting
        WHERE meeting.id = ${g}
          AND meeting.organization_id = ${b.organizationId}
          AND meeting.status <> 'cancelled'
          AND minutes.meeting_id = meeting.id
          AND minutes.status = 'draft'
        RETURNING minutes.id, minutes.meeting_id, minutes.revision_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'secretariat_minutes.draft_saved',
          'secretariat_minutes',
          updated.id::text,
          jsonb_build_object('meeting_id', updated.meeting_id, 'revision_no', updated.revision_no)
        FROM updated
        RETURNING id
      )
      SELECT updated.id
      FROM updated
      INNER JOIN audit ON true
    `;m=1===(0,e._)(c).length}catch(a){l("secretariat-minutes-save",a),(0,d.redirect)("/app/sekretariat/notulen?result=error")}m||(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=revision-required`),(0,c.revalidatePath)("/app/sekretariat/notulen"),(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=saved`)}async function p(a){let b=await (0,f.H)("secretariat:minutes:write"),g=String(a.get("meeting_id")??"").trim(),h=String(a.get("decision_text")??"").trim(),i=String(a.get("responsible_label")??"").trim(),m=String(a.get("due_date")??"").trim();(!j(g)||h.length<3||h.length>3e3||i.length>160||m&&!k(m))&&(0,d.redirect)("/app/sekretariat/notulen?result=invalid");let n=!1;try{let a=(0,e.y)(),c=await a`
      WITH target_meeting AS (
        SELECT meeting.id
        FROM v9.secretariat_meetings AS meeting
        WHERE meeting.id = ${g}
          AND meeting.organization_id = ${b.organizationId}
          AND meeting.status <> 'cancelled'
      ),
      current_draft AS (
        SELECT minutes.id, minutes.meeting_id
        FROM v9.secretariat_minutes AS minutes
        INNER JOIN target_meeting ON target_meeting.id = minutes.meeting_id
        WHERE minutes.status = 'draft'
        FOR UPDATE OF minutes
      ),
      next_order AS (
        SELECT current_draft.id AS minutes_id,
          COALESCE((SELECT max(order_no) FROM v9.secretariat_meeting_decisions AS decisions
            WHERE decisions.minutes_id = current_draft.id), 0) + 1 AS order_no
        FROM current_draft
        LIMIT 1
      ),
      inserted AS (
        INSERT INTO v9.secretariat_meeting_decisions (
          minutes_id, order_no, decision_text, responsible_label, due_date, created_by, updated_by
        )
        SELECT
          next_order.minutes_id,
          next_order.order_no,
          ${h},
          NULLIF(${i}, ''),
          NULLIF(${m}, '')::date,
          ${b.userId},
          ${b.userId}
        FROM next_order
        RETURNING id, minutes_id, order_no, decision_text
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'secretariat_meeting_decision.created',
          'secretariat_meeting_decision',
          inserted.id::text,
          jsonb_build_object('minutes_id', inserted.minutes_id, 'order_no', inserted.order_no, 'decision_text', inserted.decision_text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id FROM inserted INNER JOIN audit ON true
    `;n=1===(0,e._)(c).length}catch(a){l("secretariat-decision-add",a),(0,d.redirect)("/app/sekretariat/notulen?result=error")}n||(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=revision-required`),(0,c.revalidatePath)("/app/sekretariat/notulen"),(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=decision-added`)}async function q(a){let b=await (0,f.H)("secretariat:minutes:write"),g=String(a.get("meeting_id")??"").trim();j(g)||(0,d.redirect)("/app/sekretariat/notulen?result=invalid");let h=!1;try{let a=(0,e.y)(),c=await a`
      WITH target AS (
        SELECT minutes.id, minutes.meeting_id, minutes.revision_no
        FROM v9.secretariat_minutes AS minutes
        INNER JOIN v9.secretariat_meetings AS meeting
          ON meeting.id = minutes.meeting_id
        WHERE meeting.id = ${g}
          AND meeting.organization_id = ${b.organizationId}
          AND meeting.status = 'completed'
          AND minutes.status = 'draft'
        FOR UPDATE OF minutes
      ),
      ready AS (
        SELECT target.*
        FROM target
        INNER JOIN v9.secretariat_minutes AS minutes ON minutes.id = target.id
        WHERE length(trim(
          COALESCE(minutes.opening_notes, '') ||
          COALESCE(minutes.discussion_notes, '') ||
          COALESCE(minutes.closing_notes, '')
        )) > 0
        OR EXISTS (
          SELECT 1 FROM v9.secretariat_meeting_decisions AS decisions
          WHERE decisions.minutes_id = target.id
        )
      ),
      updated AS (
        UPDATE v9.secretariat_minutes AS minutes
        SET
          status = 'final',
          finalized_by = ${b.userId},
          finalized_at = now(),
          updated_at = now()
        FROM ready
        WHERE minutes.id = ready.id
        RETURNING minutes.id, minutes.meeting_id, minutes.revision_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'secretariat_minutes.finalized',
          'secretariat_minutes',
          updated.id::text,
          jsonb_build_object('meeting_id', updated.meeting_id, 'revision_no', updated.revision_no)
        FROM updated
        RETURNING id
      )
      SELECT updated.id FROM updated INNER JOIN audit ON true
    `;h=1===(0,e._)(c).length}catch(a){l("secretariat-minutes-finalize",a),(0,d.redirect)("/app/sekretariat/notulen?result=error")}h||(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=not-ready`),(0,c.revalidatePath)("/app/sekretariat/notulen"),(0,c.revalidatePath)("/app/sekretariat/rapat"),(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=finalized`)}async function r(a){let b=await (0,f.H)("secretariat:minutes:write"),g=String(a.get("meeting_id")??"").trim();j(g)||(0,d.redirect)("/app/sekretariat/notulen?result=invalid");let h=!1;try{let a=(0,e.y)(),c=await a`
      WITH target_meeting AS (
        SELECT id
        FROM v9.secretariat_meetings
        WHERE id = ${g}
          AND organization_id = ${b.organizationId}
          AND status <> 'cancelled'
      ),
      latest_final AS (
        SELECT minutes.*
        FROM v9.secretariat_minutes AS minutes
        INNER JOIN target_meeting ON target_meeting.id = minutes.meeting_id
        WHERE minutes.status = 'final'
        ORDER BY minutes.revision_no DESC
        LIMIT 1
      ),
      new_revision AS (
        INSERT INTO v9.secretariat_minutes (
          meeting_id, revision_no, status, opening_notes,
          discussion_notes, closing_notes, prepared_by, prepared_by_label
        )
        SELECT
          latest_final.meeting_id,
          (SELECT COALESCE(max(revision_no), 0) + 1
            FROM v9.secretariat_minutes
            WHERE meeting_id = latest_final.meeting_id),
          'draft',
          latest_final.opening_notes,
          latest_final.discussion_notes,
          latest_final.closing_notes,
          ${b.userId},
          ${b.name}
        FROM latest_final
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.secretariat_minutes AS current_draft
          WHERE current_draft.meeting_id = latest_final.meeting_id
            AND current_draft.status = 'draft'
        )
        RETURNING id, meeting_id, revision_no
      ),
      copied_decisions AS (
        INSERT INTO v9.secretariat_meeting_decisions (
          minutes_id, order_no, decision_text, responsible_label, due_date,
          status, created_by, updated_by
        )
        SELECT
          new_revision.id,
          old_decisions.order_no,
          old_decisions.decision_text,
          old_decisions.responsible_label,
          old_decisions.due_date,
          old_decisions.status,
          ${b.userId},
          ${b.userId}
        FROM new_revision
        INNER JOIN latest_final ON latest_final.meeting_id = new_revision.meeting_id
        INNER JOIN v9.secretariat_meeting_decisions AS old_decisions
          ON old_decisions.minutes_id = latest_final.id
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'secretariat_minutes.revision_created',
          'secretariat_minutes',
          new_revision.id::text,
          jsonb_build_object('meeting_id', new_revision.meeting_id, 'revision_no', new_revision.revision_no)
        FROM new_revision
        RETURNING id
      )
      SELECT new_revision.id
      FROM new_revision
      LEFT JOIN audit ON true
    `;h=1===(0,e._)(c).length}catch(a){l("secretariat-minutes-revision",a),(0,d.redirect)("/app/sekretariat/notulen?result=error")}h||(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=revision-blocked`),(0,c.revalidatePath)("/app/sekretariat/notulen"),(0,d.redirect)(`/app/sekretariat/notulen?meeting_id=${g}&result=revision-created`)}async function s(a){let b=await (0,f.H)("secretariat:attendance:write"),g=String(a.get("meeting_id")??"").trim(),h=String(a.get("membership_id")??"").trim(),i=String(a.get("guest_name")??"").trim().replace(/\s+/g," "),k=String(a.get("guest_role")??"").trim(),m=String(a.get("attendance_status")??"hadir").trim(),n=String(a.get("attendance_note")??"").trim(),o="on"===a.get("signature_recorded");(!j(g)||h&&!j(h)||!["hadir","izin","sakit","alpa"].includes(m)||h&&i||!h&&i.length<2||i.length>160||k.length>160||n.length>1e3)&&(0,d.redirect)(`/app/sekretariat/presensi?meeting_id=${g}&result=invalid`);let p=!1;try{let a=(0,e.y)(),c=await a`
      WITH meeting AS (
        SELECT id
        FROM v9.secretariat_meetings
        WHERE id = ${g}
          AND organization_id = ${b.organizationId}
          AND status <> 'cancelled'
      ),
      member AS (
        SELECT membership.id, membership.person_id, person.full_name,
          COALESCE(membership.position_title, 'Anggota') AS role_label
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person ON person.id = membership.person_id
        WHERE membership.id = NULLIF(${h}, '')::uuid
          AND membership.organization_id = ${b.organizationId}
          AND membership.status IN ('pending', 'active')
      ),
      source AS (
        SELECT meeting.id AS meeting_id, member.person_id, member.id AS membership_id,
          member.full_name AS display_name, member.role_label
        FROM meeting
        INNER JOIN member ON NULLIF(${h}, '') IS NOT NULL
        UNION ALL
        SELECT meeting.id, NULL::uuid, NULL::uuid, ${i}, NULLIF(${k}, '')
        FROM meeting
        WHERE NULLIF(${h}, '') IS NULL
          AND length(btrim(${i})) >= 2
      ),
      upserted AS (
        INSERT INTO v9.secretariat_meeting_attendance (
          meeting_id, person_id, membership_id, display_name, role_label,
          attendance_status, attendance_note, signature_recorded, recorded_by
        )
        SELECT
          source.meeting_id,
          source.person_id,
          source.membership_id,
          source.display_name,
          COALESCE(NULLIF(${k}, ''), source.role_label),
          ${m},
          NULLIF(${n}, ''),
          ${o},
          ${b.userId}
        FROM source
        ON CONFLICT (meeting_id, attendee_key) DO UPDATE SET
          attendance_status = EXCLUDED.attendance_status,
          attendance_note = EXCLUDED.attendance_note,
          signature_recorded = EXCLUDED.signature_recorded,
          recorded_by = EXCLUDED.recorded_by,
          updated_at = now()
        RETURNING id, meeting_id, display_name, attendance_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${b.organizationId},
          ${b.userId},
          'secretariat_meeting_attendance.recorded',
          'secretariat_meeting_attendance',
          upserted.id::text,
          jsonb_build_object(
            'meeting_id', upserted.meeting_id,
            'display_name', upserted.display_name,
            'attendance_status', upserted.attendance_status
          )
        FROM upserted
        RETURNING id
      )
      SELECT upserted.id FROM upserted INNER JOIN audit ON true
    `;p=1===(0,e._)(c).length}catch(a){l("secretariat-attendance",a),(0,d.redirect)(`/app/sekretariat/presensi?meeting_id=${g}&result=error`)}p||(0,d.redirect)(`/app/sekretariat/presensi?meeting_id=${g}&result=stale`),(0,c.revalidatePath)("/app/sekretariat/presensi"),(0,c.revalidatePath)("/app/sekretariat/rapat"),(0,d.redirect)(`/app/sekretariat/presensi?meeting_id=${g}&result=saved`)}(0,g.ensureServerEntryExports)([m,n,o,p,q,r,s]),(0,b.registerServerReference)(m,"4098e4f76d47ddf2d51115be1c95e393de43a890de",null),(0,b.registerServerReference)(n,"40abbcd7e9fa3502ab000ca9b7bc16c35440cdee31",null),(0,b.registerServerReference)(o,"40ecf628a8065a7e829a880c64c5caf8259d67a97d",null),(0,b.registerServerReference)(p,"40107a4dfebcbc319fcf3c375344228bb0926a93c1",null),(0,b.registerServerReference)(q,"401f34b47544b16ab74872eafa7dbc430b8fae5ed2",null),(0,b.registerServerReference)(r,"40617657c942d0e232c13817167328abd82cfc4336",null),(0,b.registerServerReference)(s,"4057566013131ac8d68b70262525177855a9616da5",null),a.s(["W",0,p,"Q",0,m,"$",0,r,"_",0,q,"M",0,s,"G",0,o,"n",0,n])}];

//# sourceMappingURL=src_app_actions_secretariat-meetings_ts_20fllho07ldb0._.js.map