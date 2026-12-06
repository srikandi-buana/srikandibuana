module.exports=[27449,60572,57141,32049,88262,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(72288),h=a.i(44554),i=a.i(13095);function j(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function k(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function l(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}function m(a){return`/app/bidang/${a}/tim`}function n(a,b){return`${m(a)}?result=${b}`}function o(a,b){h.j[b]||(0,d.redirect)("/app/bidang"),(0,g._)(a,`field:${b}:team:write`)||(0,d.redirect)("/app")}async function p(a){let b=await (0,f.H)(),g=String(a.get("field_key")??"").trim();o(b,g);let h=String(a.get("membership_id")??"").trim(),i=String(a.get("role_label")??"").trim().replace(/\s+/g," "),p=String(a.get("scope_label")??"").trim(),q=String(a.get("appointment_reference")??"").trim(),r=String(a.get("appointed_on")??"").trim(),s=String(a.get("valid_from")??"").trim(),t=String(a.get("valid_until")??"").trim();(!j(h)||i.length<2||i.length>160||p.length>300||q.length>100||r&&!k(r)||!k(s)||t&&!k(t)||t&&t<s)&&(0,d.redirect)(n(g,"invalid"));let u=!1;try{let a=(0,e.y)(),c=await a`
      WITH inserted AS (
        INSERT INTO v9.field_team_assignments (
          organization_id, field_key, membership_id, role_label, scope_label,
          appointment_reference, appointed_on, valid_from, valid_until,
          status, created_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          membership.id,
          ${i},
          NULLIF(${p}, ''),
          NULLIF(${q}, ''),
          NULLIF(${r}, '')::date,
          ${s}::date,
          NULLIF(${t}, '')::date,
          'proposed',
          ${b.userId}
        FROM v9.field_applications AS application
        INNER JOIN v9.memberships AS membership
          ON membership.organization_id = application.organization_id
          AND membership.unit_id = application.unit_id
        WHERE application.field_key = ${g}
          AND application.organization_id = ${b.organizationId}
          AND application.is_enabled = true
          AND membership.id = ${h}
          AND membership.status = 'active'
        RETURNING id, organization_id, field_key, membership_id, role_label,
          appointment_reference, valid_from, valid_until, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'field_team_assignment.proposed',
          'field_team_assignment',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'membership_id', membership_id,
            'role_label', role_label,
            'appointment_reference', appointment_reference,
            'valid_from', valid_from,
            'valid_until', valid_until,
            'status', status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;u=1===(0,e._)(c).length}catch(a){l("field-team-assignment-propose",a),(a instanceof Error?a.message.toLowerCase():"").includes("unique")&&(0,d.redirect)(n(g,"duplicate")),(0,d.redirect)(n(g,"error"))}u||(0,d.redirect)(n(g,"member-unavailable")),(0,c.revalidatePath)(m(g)),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,d.redirect)(n(g,"proposed"))}async function q(a){let b=await (0,f.H)(),i=String(a.get("field_key")??"").trim(),k=String(a.get("assignment_id")??"").trim();h.j[i]||(0,d.redirect)("/app/bidang"),(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app"),j(k)||(0,d.redirect)(n(i,"invalid"));let o=!1;try{let a=(0,e.y)(),c=await a`
      WITH changed AS (
        UPDATE v9.field_team_assignments AS assignment
        SET
          status = 'active',
          approved_by = ${b.userId},
          approved_at = now(),
          updated_at = now()
        FROM v9.field_applications AS application
        INNER JOIN v9.memberships AS membership
          ON membership.organization_id = application.organization_id
          AND membership.unit_id = application.unit_id
        WHERE assignment.id = ${k}
          AND assignment.organization_id = ${b.organizationId}
          AND assignment.field_key = ${i}
          AND assignment.status = 'proposed'
          AND assignment.created_by IS DISTINCT FROM ${b.userId}
          AND application.field_key = assignment.field_key
          AND application.organization_id = assignment.organization_id
          AND application.is_enabled = true
          AND membership.id = assignment.membership_id
          AND membership.status = 'active'
        RETURNING assignment.id, assignment.organization_id, assignment.field_key,
          assignment.membership_id, assignment.role_label, assignment.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'field_team_assignment.approved',
          'field_team_assignment',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'membership_id', membership_id,
            'role_label', role_label,
            'status', status
          )
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;o=1===(0,e._)(c).length}catch(a){l("field-team-assignment-approve",a),(0,d.redirect)(n(i,"error"))}o||(0,d.redirect)(n(i,"stale")),(0,c.revalidatePath)(m(i)),(0,c.revalidatePath)(`/app/bidang/${i}`),(0,d.redirect)(n(i,"approved"))}async function r(a){let b=await (0,f.H)(),g=String(a.get("field_key")??"").trim(),h=String(a.get("assignment_id")??"").trim();o(b,g),j(h)||(0,d.redirect)(n(g,"invalid"));let i=!1;try{let a=(0,e.y)(),c=await a`
      WITH changed AS (
        UPDATE v9.field_team_assignments
        SET
          status = 'ended',
          ended_by = ${b.userId},
          ended_at = now(),
          updated_at = now()
        WHERE id = ${h}
          AND organization_id = ${b.organizationId}
          AND field_key = ${g}
          AND status = 'active'
        RETURNING id, organization_id, field_key, membership_id, role_label, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'field_team_assignment.ended',
          'field_team_assignment',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'membership_id', membership_id,
            'role_label', role_label,
            'status', status
          )
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;i=1===(0,e._)(c).length}catch(a){l("field-team-assignment-end",a),(0,d.redirect)(n(g,"error"))}i||(0,d.redirect)(n(g,"stale")),(0,c.revalidatePath)(m(g)),(0,c.revalidatePath)(`/app/bidang/${g}`),(0,d.redirect)(n(g,"ended"))}function s(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function t(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function u(a){return a.trim().replace(/\s+/g," ")}function v(a,b){let c=new URLSearchParams({result:a});return b&&s(b)&&c.set("session_id",b),`/app/bidang/pelatihan/data?${c.toString()}`}function w(a){(0,g._)(a,"field:pelatihan:data:write")||(0,d.redirect)("/app")}function x(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}function y(){(0,c.revalidatePath)("/app/bidang/pelatihan"),(0,c.revalidatePath)("/app/bidang/pelatihan/data"),(0,c.revalidatePath)("/app/bidang/pelatihan/rencana"),(0,c.revalidatePath)("/app/bidang/pelatihan/laporan")}async function z(a){let b,c=await (0,f.H)("field:pelatihan:manage");w(c);let g=u(String(a.get("title")??"")),h=String(a.get("program_id")??"").trim(),i=u(String(a.get("topic")??"")),j=String(a.get("session_date")??"").trim(),k=String(a.get("start_time")??"").trim(),l=String(a.get("end_time")??"").trim(),m=u(String(a.get("location")??"")),n=u(String(a.get("trainer_label")??"")),o=String(a.get("max_participants")??"").trim(),p=""===o?null:Number(o),q=String(a.get("description")??"").trim();(g.length<3||g.length>300||h&&!s(h)||i.length>240||!t(j)||k&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(k)||l&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(l)||k&&l&&l<=k||m.length>300||n.length>160||null!==p&&(!Number.isInteger(p)||p<1||p>5e4)||q.length>5e3)&&(0,d.redirect)(v("invalid"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.training_sessions (
          organization_id, field_key, program_id, title, topic, session_date,
          start_time, end_time, location, trainer_label, max_participants,
          description, status, created_by, updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          program.id,
          ${g},
          NULLIF(${i}, ''),
          ${j}::date,
          NULLIF(${k}, '')::time,
          NULLIF(${l}, '')::time,
          NULLIF(${m}, ''),
          NULLIF(${n}, ''),
          ${p},
          NULLIF(${q}, ''),
          'planned',
          ${c.userId},
          ${c.userId}
        FROM v9.field_applications AS application
        LEFT JOIN v9.field_programs AS program
          ON program.id = NULLIF(${h}, '')::uuid
          AND program.organization_id = application.organization_id
          AND program.field_key = application.field_key
          AND program.status <> 'cancelled'
        WHERE application.organization_id = ${c.organizationId}
          AND application.field_key = 'pelatihan'
          AND application.is_enabled = true
          AND (NULLIF(${h}, '') IS NULL OR program.id IS NOT NULL)
        RETURNING id, organization_id, field_key, reference_no, title, session_date, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${c.userId},
          'training_session.created',
          'training_session',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'reference_no', reference_no,
            'title', title,
            'session_date', session_date,
            'status', status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(a){x("training-session-create",a),(0,d.redirect)(v("error"))}b||(0,d.redirect)(v("program-unavailable")),y(),(0,d.redirect)(v("session-created",b.id))}async function A(a){let b=await (0,f.H)("field:pelatihan:manage");w(b);let c=String(a.get("session_id")??"").trim(),g=String(a.get("next_status")??"").trim();s(c)&&["registration_open","in_progress","completed","cancelled"].includes(g)||(0,d.redirect)(v("invalid",c));let h=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.training_sessions
        SET
          status = ${g},
          updated_by = ${b.userId},
          updated_at = now(),
          completed_at = CASE WHEN ${g} = 'completed' THEN now() ELSE NULL END,
          cancelled_at = CASE WHEN ${g} = 'cancelled' THEN now() ELSE NULL END
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'pelatihan'
          AND (
            (status = 'planned' AND ${g} IN ('registration_open','cancelled'))
            OR (status = 'registration_open' AND ${g} IN ('in_progress','cancelled'))
            OR (
              status = 'in_progress'
              AND ${g} = 'cancelled'
            )
            OR (
              status = 'in_progress'
              AND ${g} = 'completed'
              AND session_date <= current_date
              AND EXISTS (
                SELECT 1
                FROM v9.training_enrollments AS enrollment
                WHERE enrollment.session_id = v9.training_sessions.id
                  AND enrollment.organization_id = v9.training_sessions.organization_id
                  AND enrollment.registration_status <> 'cancelled'
                  AND enrollment.attendance_status = 'hadir'
              )
            )
          )
        RETURNING id, organization_id, field_key, reference_no, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'training_session.status.' || status,
          'training_session', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no, 'title', title, 'status', status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;h=1===(0,e._)(d).length}catch(a){x("training-session-status",a),(0,d.redirect)(v("error",c))}h||(0,d.redirect)(v("session-transition-blocked",c)),y(),(0,d.redirect)(v("session-updated",c))}async function B(a){let b=await (0,f.H)("field:pelatihan:activity:write");w(b);let c=String(a.get("session_id")??"").trim(),g=String(a.get("membership_id")??"").trim(),h=u(String(a.get("participant_name")??"")),i=u(String(a.get("affiliation_label")??"")),j=String(a.get("note")??"").trim();(!s(c)||g&&!s(g)||!g&&h.length<2||h.length>160||i.length>160||j.length>1e3)&&(0,d.redirect)(v("invalid",c));let k=!1;try{let a=(0,e.y)(),d=await a`
      WITH member AS (
        SELECT membership.id, person.full_name
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person ON person.id = membership.person_id
        WHERE membership.id = NULLIF(${g}, '')::uuid
          AND membership.organization_id = ${b.organizationId}
          AND membership.status = 'active'
      ),
      participant AS (
        SELECT member.id AS membership_id, member.full_name AS participant_name
        FROM member
        WHERE NULLIF(${g}, '') IS NOT NULL
        UNION ALL
        SELECT NULL::uuid, ${h}
        WHERE NULLIF(${g}, '') IS NULL
          AND length(btrim(${h})) >= 2
      ),
      target AS (
        SELECT
          session.id,
          session.organization_id,
          session.field_key,
          session.max_participants,
          session.registered_count,
          (
            session.max_participants IS NULL
            OR session.registered_count < session.max_participants
          ) AS has_slot
        FROM v9.training_sessions AS session
        CROSS JOIN participant
        WHERE session.id = ${c}
          AND session.organization_id = ${b.organizationId}
          AND session.field_key = 'pelatihan'
          AND session.status = 'registration_open'
        FOR UPDATE OF session
      ),
      capacity_update AS (
        UPDATE v9.training_sessions AS session
        SET
          registered_count = session.registered_count
            + CASE WHEN target.has_slot THEN 1 ELSE 0 END,
          updated_at = now()
        FROM target
        WHERE session.id = target.id
        RETURNING session.id
      ),
      capacity AS (
        SELECT
          target.id AS session_id,
          target.organization_id,
          target.field_key,
          CASE WHEN target.has_slot THEN 'registered' ELSE 'waitlisted' END AS registration_status
        FROM target
        INNER JOIN capacity_update ON capacity_update.id = target.id
      ),
      inserted AS (
        INSERT INTO v9.training_enrollments (
          organization_id, field_key, session_id, membership_id,
          participant_name, affiliation_label, registration_status,
          attendance_status, recorded_by, note
        )
        SELECT
          capacity.organization_id,
          capacity.field_key,
          capacity.session_id,
          participant.membership_id,
          participant.participant_name,
          NULLIF(${i}, ''),
          capacity.registration_status,
          'not_marked',
          ${b.userId},
          NULLIF(${j}, '')
        FROM capacity
        CROSS JOIN participant
        RETURNING id, organization_id, field_key, session_id, membership_id,
          participant_name, registration_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'training_enrollment.created',
          'training_enrollment',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'session_id', session_id,
            'membership_id', membership_id,
            'participant_name', participant_name,
            'registration_status', registration_status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;k=1===(0,e._)(d).length}catch(a){x("training-enrollment-create",a),(a instanceof Error?a.message.toLowerCase():"").includes("unique")&&(0,d.redirect)(v("duplicate-participant",c)),(0,d.redirect)(v("error",c))}k||(0,d.redirect)(v("session-closed-or-member-unavailable",c)),y(),(0,d.redirect)(v("participant-enrolled",c))}async function C(a){let b=await (0,f.H)("field:pelatihan:activity:write");w(b);let c=String(a.get("session_id")??"").trim(),g=String(a.get("enrollment_id")??"").trim(),h=String(a.get("attendance_status")??"").trim();s(c)&&s(g)&&["hadir","izin","sakit","alpa"].includes(h)||(0,d.redirect)(v("invalid",c));let i=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.training_enrollments AS enrollment
        SET
          attendance_status = ${h},
          attendance_recorded_by = ${b.userId},
          attendance_recorded_at = now(),
          updated_at = now()
        FROM v9.training_sessions AS session
        WHERE enrollment.id = ${g}
          AND enrollment.session_id = ${c}
          AND enrollment.organization_id = ${b.organizationId}
          AND enrollment.field_key = 'pelatihan'
          AND enrollment.registration_status <> 'cancelled'
          AND session.id = enrollment.session_id
          AND session.organization_id = enrollment.organization_id
          AND session.field_key = enrollment.field_key
          AND session.status IN ('in_progress','completed')
        RETURNING enrollment.id, enrollment.organization_id, enrollment.field_key,
          enrollment.session_id, enrollment.participant_name, enrollment.attendance_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'training_attendance.' || attendance_status,
          'training_enrollment',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'session_id', session_id,
            'participant_name', participant_name,
            'attendance_status', attendance_status
          )
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;i=1===(0,e._)(d).length}catch(a){x("training-attendance-update",a),(0,d.redirect)(v("error",c))}i||(0,d.redirect)(v("attendance-session-not-ready",c)),y(),(0,d.redirect)(v("attendance-updated",c))}async function D(a){let b=await (0,f.H)("field:pelatihan:activity:write");w(b);let c=String(a.get("session_id")??"").trim(),g=String(a.get("enrollment_id")??"").trim(),h=String(a.get("assessment_type")??"").trim(),i=Number(String(a.get("score")??"").trim()),j=String(a.get("assessment_note")??"").trim();s(c)&&s(g)&&["pre","post"].includes(h)&&Number.isFinite(i)&&!(i<0)&&!(i>100)&&!(j.length>2e3)||(0,d.redirect)(v("invalid",c));let k=!1;try{let a=(0,e.y)(),d=await a`
      WITH target AS (
        SELECT
          enrollment.id,
          enrollment.organization_id,
          enrollment.field_key,
          enrollment.session_id,
          enrollment.attendance_status,
          session.status AS session_status
        FROM v9.training_enrollments AS enrollment
        INNER JOIN v9.training_sessions AS session
          ON session.id = enrollment.session_id
          AND session.organization_id = enrollment.organization_id
          AND session.field_key = enrollment.field_key
        WHERE enrollment.id = ${g}
          AND enrollment.session_id = ${c}
          AND enrollment.organization_id = ${b.organizationId}
          AND enrollment.field_key = 'pelatihan'
          AND enrollment.registration_status <> 'cancelled'
          AND session.status IN ('in_progress','completed')
          AND enrollment.attendance_status = 'hadir'
          AND (
            ${h} <> 'post'
            OR session.status = 'completed'
          )
      ),
      saved AS (
        INSERT INTO v9.training_assessments (
          organization_id, field_key, enrollment_id, assessment_type,
          score, assessment_note, assessed_by
        )
        SELECT
          target.organization_id,
          target.field_key,
          target.id,
          ${h},
          ${i},
          NULLIF(${j}, ''),
          ${b.userId}
        FROM target
        ON CONFLICT (enrollment_id, assessment_type)
        DO UPDATE SET
          score = EXCLUDED.score,
          assessment_note = EXCLUDED.assessment_note,
          assessed_by = EXCLUDED.assessed_by,
          assessed_at = now(),
          updated_at = now()
        RETURNING id, organization_id, field_key, enrollment_id, assessment_type, score
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'training_assessment.' || assessment_type,
          'training_assessment',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'enrollment_id', enrollment_id,
            'assessment_type', assessment_type,
            'score', score
          )
        FROM saved
        RETURNING id
      )
      SELECT saved.id::text AS id
      FROM saved
      INNER JOIN audit ON true
    `;k=1===(0,e._)(d).length}catch(a){x("training-assessment-save",a),(0,d.redirect)(v("error",c))}k||(0,d.redirect)(v("assessment-not-ready",c)),y(),(0,d.redirect)(v("assessment-saved",c))}async function E(a){let b=await (0,f.H)("field:pelatihan:activity:write");(0,g._)(b,"field:pelatihan:certificate:issue")||(0,d.redirect)("/app");let c=String(a.get("session_id")??"").trim(),h=String(a.get("enrollment_id")??"").trim(),i=String(a.get("issue_date")??"").trim(),j=u(String(a.get("issuer_label")??""));s(c)&&s(h)&&t(i)&&!(j.length<2)&&!(j.length>160)||(0,d.redirect)(v("invalid",c));let k=!1;try{let a=(0,e.y)(),d=await a`
      WITH eligible AS (
        SELECT enrollment.id, enrollment.organization_id, enrollment.field_key,
          enrollment.session_id, enrollment.participant_name
        FROM v9.training_enrollments AS enrollment
        INNER JOIN v9.training_sessions AS session
          ON session.id = enrollment.session_id
          AND session.organization_id = enrollment.organization_id
          AND session.field_key = enrollment.field_key
        WHERE enrollment.id = ${h}
          AND enrollment.session_id = ${c}
          AND enrollment.organization_id = ${b.organizationId}
          AND enrollment.field_key = 'pelatihan'
          AND enrollment.registration_status <> 'cancelled'
          AND enrollment.attendance_status = 'hadir'
          AND session.status = 'completed'
          AND ${i}::date >= session.session_date
      ),
      inserted AS (
        INSERT INTO v9.training_certificates (
          organization_id, field_key, enrollment_id, issue_date, issuer_label, issued_by
        )
        SELECT
          eligible.organization_id,
          eligible.field_key,
          eligible.id,
          ${i}::date,
          ${j},
          ${b.userId}
        FROM eligible
        RETURNING id, organization_id, field_key, enrollment_id, reference_no, issue_date, issuer_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'training_certificate.issued',
          'training_certificate',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'enrollment_id', enrollment_id,
            'reference_no', reference_no,
            'issue_date', issue_date,
            'issuer_label', issuer_label
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;k=1===(0,e._)(d).length}catch(a){x("training-certificate-issue",a),(a instanceof Error?a.message.toLowerCase():"").includes("unique")&&(0,d.redirect)(v("certificate-exists",c)),(0,d.redirect)(v("error",c))}k||(0,d.redirect)(v("certificate-not-eligible",c)),y(),(0,d.redirect)(v("certificate-issued",c))}async function F(a){let b=await (0,f.H)("field:pelatihan:activity:write");(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let c=String(a.get("session_id")??"").trim(),h=String(a.get("certificate_id")??"").trim(),i=String(a.get("revocation_note")??"").trim();(!s(c)||!s(h)||i.length<3||i.length>1e3)&&(0,d.redirect)(v("invalid",c));let j=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.training_certificates AS certificate
        SET
          status = 'revoked',
          revoked_by = ${b.userId},
          revoked_at = now(),
          revocation_note = ${i},
          updated_at = now()
        WHERE certificate.id = ${h}
          AND certificate.organization_id = ${b.organizationId}
          AND certificate.field_key = 'pelatihan'
          AND certificate.status = 'issued'
          AND EXISTS (
            SELECT 1
            FROM v9.training_enrollments AS enrollment
            WHERE enrollment.id = certificate.enrollment_id
              AND enrollment.session_id = ${c}
              AND enrollment.organization_id = certificate.organization_id
          )
        RETURNING certificate.id, certificate.organization_id, certificate.field_key,
          certificate.enrollment_id, certificate.reference_no, certificate.revocation_note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'training_certificate.revoked',
          'training_certificate', id::text,
          jsonb_build_object('field_key', field_key, 'enrollment_id', enrollment_id,
            'reference_no', reference_no, 'revocation_note', revocation_note)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;j=1===(0,e._)(d).length}catch(a){x("training-certificate-revoke",a),(0,d.redirect)(v("error",c))}j||(0,d.redirect)(v("certificate-stale",c)),y(),(0,d.redirect)(v("certificate-revoked",c))}async function G(a){let b=await (0,f.H)("field:pelatihan:activity:write");w(b);let c=String(a.get("enrollment_id")??"").trim();s(c)||(0,d.redirect)(v("invalid"));let g=!1;try{let a=(0,e.y)(),d=await a`
      WITH target AS (
        SELECT
          enrollment.id,
          enrollment.session_id,
          enrollment.organization_id,
          enrollment.field_key,
          enrollment.registration_status AS previous_status
        FROM v9.training_enrollments AS enrollment
        INNER JOIN v9.training_sessions AS session
          ON session.id = enrollment.session_id
          AND session.organization_id = enrollment.organization_id
          AND session.field_key = enrollment.field_key
        WHERE enrollment.id = ${c}
          AND enrollment.organization_id = ${b.organizationId}
          AND enrollment.field_key = 'pelatihan'
          AND enrollment.registration_status IN ('registered','confirmed','waitlisted')
          AND enrollment.attendance_status = 'not_marked'
          AND session.status = 'registration_open'
        FOR UPDATE OF session, enrollment
      ),
      changed AS (
        UPDATE v9.training_enrollments AS enrollment
        SET
          registration_status = 'cancelled',
          updated_at = now()
        FROM target
        WHERE enrollment.id = target.id
        RETURNING enrollment.id, enrollment.organization_id, enrollment.field_key,
          enrollment.session_id, enrollment.participant_name
      ),
      next_waitlist AS (
        SELECT
          candidate.id,
          changed.session_id
        FROM changed
        INNER JOIN target ON target.id = changed.id
        INNER JOIN v9.training_enrollments AS candidate
          ON candidate.session_id = changed.session_id
          AND candidate.organization_id = changed.organization_id
          AND candidate.field_key = changed.field_key
        WHERE target.previous_status IN ('registered','confirmed')
          AND candidate.registration_status = 'waitlisted'
          AND candidate.attendance_status = 'not_marked'
        ORDER BY candidate.registered_at, candidate.id
        LIMIT 1
        FOR UPDATE OF candidate
      ),
      promoted AS (
        UPDATE v9.training_enrollments AS enrollment
        SET
          registration_status = 'registered',
          updated_at = now()
        FROM next_waitlist
        WHERE enrollment.id = next_waitlist.id
        RETURNING enrollment.id, enrollment.organization_id, enrollment.field_key,
          enrollment.session_id, enrollment.participant_name
      ),
      capacity_adjustment AS (
        UPDATE v9.training_sessions AS session
        SET
          registered_count = GREATEST(
            0,
            session.registered_count
              - CASE
                  WHEN target.previous_status IN ('registered','confirmed') THEN 1
                  ELSE 0
                END
              + (SELECT count(*)::int FROM promoted)
          ),
          updated_at = now()
        FROM target
        WHERE session.id = target.session_id
        RETURNING session.id
      ),
      audit_rows AS (
        SELECT
          changed.organization_id,
          changed.id,
          'training_enrollment.cancelled'::text AS action,
          changed.session_id,
          changed.participant_name
        FROM changed
        UNION ALL
        SELECT
          promoted.organization_id,
          promoted.id,
          'training_enrollment.promoted_from_waitlist'::text AS action,
          promoted.session_id,
          promoted.participant_name
        FROM promoted
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          audit_rows.organization_id,
          ${b.userId},
          audit_rows.action,
          'training_enrollment',
          audit_rows.id::text,
          jsonb_build_object(
            'field_key', 'pelatihan',
            'session_id', audit_rows.session_id,
            'participant_name', audit_rows.participant_name
          )
        FROM audit_rows
        INNER JOIN capacity_adjustment ON true
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      WHERE EXISTS (SELECT 1 FROM audit)
    `;g=1===(0,e._)(d).length}catch(a){x("training-enrollment-cancel",a),(0,d.redirect)(v("error"))}g||(0,d.redirect)(v("enrollment-cancel-blocked")),y(),(0,d.redirect)(v("participant-cancelled"))}(0,i.ensureServerEntryExports)([p,q,r]),(0,b.registerServerReference)(p,"40e12d9232c1c9d5adb29d12f9a6d1d9be53a1f292",null),(0,b.registerServerReference)(q,"40b4fe212eeddf510d56e0ff9be740b59e5dbd0d25",null),(0,b.registerServerReference)(r,"402b8c1362f06316cc487b1a0c47a83aebca45fdd3",null),a.s(["T",0,q,"Q",0,r,"C",0,p],27449),(0,i.ensureServerEntryExports)([z,A,B,C,D,E,F,G]),(0,b.registerServerReference)(z,"4005400b8b8a5442e3fa2c3188f8ef361349f25bbf",null),(0,b.registerServerReference)(A,"4033007011fb90ad8caea9f27f69d0b96a0b08be56",null),(0,b.registerServerReference)(B,"400ec3b9e4d59eda99aff3d194eefa6d60da83e3cc",null),(0,b.registerServerReference)(C,"40873101fe14fb45a6492c3bc2752a05de956d2804",null),(0,b.registerServerReference)(D,"403c7d62bf2ce815c84c1fb5b0c14e710eab2fc846",null),(0,b.registerServerReference)(E,"40d95d5f380a72af81fc474f51f08d4315b5793070",null),(0,b.registerServerReference)(F,"40d8a101d525c3065efbf6416e48e3d68cf556d20c",null),(0,b.registerServerReference)(G,"40f270ce974f454bbb8984b11602b2b2d4197004b7",null),a.s(["x",0,G,"F",0,z,"K",0,B,"Q",0,E,"y",0,D,"P",0,F,"X",0,C,"G",0,A],60572);let H=["pemerintah","ngo","swasta","koperasi","akademik","komunitas","perorangan","lainnya"],I=["prospect","active","inactive","ended"],J=["akses_pasar","pengadaan","hibah","pelatihan","riset","program","lainnya"],K=["lead","qualified","proposal","negotiation","won","lost","on_hold"],L=["mou","pks","kontrak","loi","nota_kesepahaman","lainnya"],M=["review","signed","active","expired","terminated"],N=["open","in_progress","completed","blocked","cancelled"];function O(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function P(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function Q(a){return a.trim().replace(/\s+/g," ")}function R(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}function S(a){return`/app/bidang/usaha/data?result=${encodeURIComponent(a)}`}function T(a){(0,g._)(a,"field:usaha:business:write")||(0,d.redirect)("/app")}function U(){(0,c.revalidatePath)("/app/bidang/usaha"),(0,c.revalidatePath)("/app/bidang/usaha/data"),(0,c.revalidatePath)("/app/bidang/usaha/rencana"),(0,c.revalidatePath)("/app/bidang/usaha/laporan")}async function V(a){let b,c=await (0,f.H)("field:usaha:manage");T(c);let g=Q(String(a.get("partner_name")??"")),h=String(a.get("partner_type")??"").trim(),i=Q(String(a.get("contact_name")??"")),j=Q(String(a.get("contact_role")??"")),k=String(a.get("phone")??"").trim(),l=String(a.get("email")??"").trim().toLowerCase(),m=String(a.get("website")??"").trim(),n=String(a.get("address")??"").trim(),o=String(a.get("relationship_summary")??"").trim(),p=Q(String(a.get("source_label")??"")),q=Q(String(a.get("owner_label")??"")),r=String(a.get("since_date")??"").trim(),s=String(a.get("next_review_date")??"").trim();(g.length<2||g.length>240||!H.includes(h)||i.length>160||j.length>160||k.length>60||l.length>254||l&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l)||m.length>500||n.length>1e3||o.length>5e3||p.length>160||q.length>160||r&&!P(r)||s&&!P(s)||r&&s&&s<r)&&(0,d.redirect)(S("invalid"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_partners (
          organization_id, field_key, partner_name, partner_type,
          status, contact_name, contact_role, phone, email, website,
          address, relationship_summary, source_label, owner_label,
          since_date, next_review_date, created_by, updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          ${g},
          ${h},
          'prospect',
          NULLIF(${i}, ''),
          NULLIF(${j}, ''),
          NULLIF(${k}, ''),
          NULLIF(${l}, ''),
          NULLIF(${m}, ''),
          NULLIF(${n}, ''),
          NULLIF(${o}, ''),
          NULLIF(${p}, ''),
          NULLIF(${q}, ''),
          NULLIF(${r}, '')::date,
          NULLIF(${s}, '')::date,
          ${c.userId},
          ${c.userId}
        FROM v9.field_applications AS application
        WHERE application.organization_id = ${c.organizationId}
          AND application.field_key = 'usaha'
          AND application.is_enabled = true
        RETURNING id, organization_id, field_key, reference_no, partner_name, partner_type, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'business_partner.created',
          'business_partner', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'partner_name', partner_name, 'partner_type', partner_type, 'status', status)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(a){R("business-partner-create",a),(0,d.redirect)(S("error"))}b||(0,d.redirect)(S("field-unavailable")),U(),(0,d.redirect)(S("partner-created"))}async function W(a){let b=await (0,f.H)("field:usaha:manage");T(b);let c=String(a.get("partner_id")??"").trim(),h=String(a.get("status")??"").trim();O(c)&&I.includes(h)||(0,d.redirect)(S("invalid")),"ended"!==h||(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let i=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_partners
        SET status = ${h}, updated_by = ${b.userId}, updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND status <> 'ended'
        RETURNING id, organization_id, field_key, reference_no, partner_name, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_partner.status.' || status,
          'business_partner', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'partner_name', partner_name, 'status', status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;i=1===(0,e._)(d).length}catch(a){R("business-partner-status",a),(0,d.redirect)(S("error"))}i||(0,d.redirect)(S("partner-stale")),U(),(0,d.redirect)(S("partner-updated"))}async function X(a){let b,c=await (0,f.H)("field:usaha:manage");T(c);let g=String(a.get("partner_id")??"").trim(),h=Q(String(a.get("title")??"")),i=String(a.get("opportunity_type")??"").trim(),j=String(a.get("estimated_value")??"").trim(),k=""===j?null:Number(j),l=String(a.get("currency_code")??"IDR").trim().toUpperCase(),m=String(a.get("expected_decision_date")??"").trim(),n=String(a.get("next_action")??"").trim(),o=String(a.get("next_action_date")??"").trim(),p=Q(String(a.get("owner_label")??"")),q=String(a.get("description")??"").trim();(g&&!O(g)||h.length<3||h.length>300||!J.includes(i)||null!==k&&(!Number.isFinite(k)||k<0||k>1e15)||!/^[A-Z]{3}$/.test(l)||m&&!P(m)||n.length>1e3||o&&!P(o)||p.length>160||q.length>5e3)&&(0,d.redirect)(S("invalid"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_opportunities (
          organization_id, field_key, partner_id, title, opportunity_type,
          stage, estimated_value, currency_code, expected_decision_date,
          next_action, next_action_date, owner_label, description,
          created_by, updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          partner.id,
          ${h},
          ${i},
          'lead',
          ${k},
          ${l},
          NULLIF(${m}, '')::date,
          NULLIF(${n}, ''),
          NULLIF(${o}, '')::date,
          NULLIF(${p}, ''),
          NULLIF(${q}, ''),
          ${c.userId},
          ${c.userId}
        FROM v9.field_applications AS application
        LEFT JOIN v9.business_partners AS partner
          ON partner.id = NULLIF(${g}, '')::uuid
          AND partner.organization_id = application.organization_id
          AND partner.field_key = application.field_key
          AND partner.status <> 'ended'
        WHERE application.organization_id = ${c.organizationId}
          AND application.field_key = 'usaha'
          AND application.is_enabled = true
          AND (NULLIF(${g}, '') IS NULL OR partner.id IS NOT NULL)
        RETURNING id, organization_id, field_key, reference_no, title, stage, partner_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'business_opportunity.created',
          'business_opportunity', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'title', title, 'stage', stage, 'partner_id', partner_id)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(a){R("business-opportunity-create",a),(0,d.redirect)(S("error"))}b||(0,d.redirect)(S("partner-unavailable")),U(),(0,d.redirect)(S("opportunity-created"))}async function Y(a){let b=await (0,f.H)("field:usaha:manage");T(b);let c=String(a.get("opportunity_id")??"").trim(),h=String(a.get("stage")??"").trim(),i=String(a.get("outcome_note")??"").trim();O(c)&&K.includes(h)&&!(i.length>3e3)||(0,d.redirect)(S("invalid")),["won","lost"].includes(h)&&!(0,g._)(b,"organization:team:approve")&&(0,d.redirect)("/app"),["won","lost"].includes(h)&&i.length<3&&(0,d.redirect)(S("outcome-required"));let j=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_opportunities
        SET
          stage = ${h},
          won_at = CASE WHEN ${h} = 'won' THEN now() ELSE NULL END,
          lost_at = CASE WHEN ${h} = 'lost' THEN now() ELSE NULL END,
          outcome_note = NULLIF(${i}, ''),
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND (
            (stage = 'lead' AND ${h} IN ('qualified','on_hold','lost'))
            OR (stage = 'qualified' AND ${h} IN ('proposal','on_hold','lost'))
            OR (stage = 'proposal' AND ${h} IN ('negotiation','won','lost','on_hold'))
            OR (stage = 'negotiation' AND ${h} IN ('won','lost','on_hold'))
            OR (stage = 'on_hold' AND ${h} IN ('lead','qualified','proposal','negotiation','won','lost'))
          )
        RETURNING id, organization_id, field_key, reference_no, title, stage, partner_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_opportunity.stage.' || stage,
          'business_opportunity', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'title', title, 'stage', stage, 'partner_id', partner_id)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;j=1===(0,e._)(d).length}catch(a){R("business-opportunity-stage",a),(0,d.redirect)(S("error"))}j||(0,d.redirect)(S("opportunity-transition-blocked")),U(),(0,d.redirect)(S("opportunity-updated"))}async function Z(a){let b,c=await (0,f.H)("field:usaha:manage");T(c);let g=String(a.get("partner_id")??"").trim(),h=String(a.get("opportunity_id")??"").trim(),i=String(a.get("agreement_type")??"").trim(),j=Q(String(a.get("title")??"")),k=String(a.get("external_reference")??"").trim(),l=String(a.get("start_date")??"").trim(),m=String(a.get("end_date")??"").trim(),n=Q(String(a.get("signatory_label")??"")),o=Q(String(a.get("responsible_label")??"")),p=String(a.get("notes")??"").trim();(!O(g)||h&&!O(h)||!L.includes(i)||j.length<3||j.length>300||k.length>120||l&&!P(l)||m&&!P(m)||l&&m&&m<l||n.length>160||o.length>160||p.length>5e3)&&(0,d.redirect)(S("invalid"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_agreements (
          organization_id, field_key, partner_id, opportunity_id, agreement_type,
          title, external_reference, status, start_date, end_date,
          signatory_label, responsible_label, notes, created_by, updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          partner.id,
          opportunity.id,
          ${i},
          ${j},
          NULLIF(${k}, ''),
          'draft',
          NULLIF(${l}, '')::date,
          NULLIF(${m}, '')::date,
          NULLIF(${n}, ''),
          NULLIF(${o}, ''),
          NULLIF(${p}, ''),
          ${c.userId},
          ${c.userId}
        FROM v9.field_applications AS application
        INNER JOIN v9.business_partners AS partner
          ON partner.id = ${g}
          AND partner.organization_id = application.organization_id
          AND partner.field_key = application.field_key
          AND partner.status <> 'ended'
        LEFT JOIN v9.business_opportunities AS opportunity
          ON opportunity.id = NULLIF(${h}, '')::uuid
          AND opportunity.partner_id = partner.id
          AND opportunity.organization_id = partner.organization_id
          AND opportunity.field_key = partner.field_key
          AND opportunity.stage NOT IN ('won','lost')
        WHERE application.organization_id = ${c.organizationId}
          AND application.field_key = 'usaha'
          AND application.is_enabled = true
          AND (NULLIF(${h}, '') IS NULL OR opportunity.id IS NOT NULL)
        RETURNING id, organization_id, field_key, reference_no, title, status, partner_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'business_agreement.created',
          'business_agreement', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'title', title, 'status', status, 'partner_id', partner_id)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(a){R("business-agreement-create",a),(0,d.redirect)(S("error"))}b||(0,d.redirect)(S("partner-or-opportunity-unavailable")),U(),(0,d.redirect)(S("agreement-created"))}async function $(a){let b=await (0,f.H)("field:usaha:manage"),c=String(a.get("agreement_id")??"").trim(),h=String(a.get("status")??"").trim(),i=String(a.get("notes")??"").trim();O(c)&&M.includes(h)&&!(i.length>5e3)||(0,d.redirect)(S("invalid")),["signed","active","expired"].includes(h)&&!(0,g._)(b,"organization:team:approve")&&(0,d.redirect)("/app"),(0,g._)(b,"field:usaha:business:write")||(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let j=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_agreements AS agreement
        SET
          status = ${h},
          approved_by = CASE WHEN ${h} IN ('signed','active','expired') THEN ${b.userId} ELSE NULL END,
          approved_at = CASE WHEN ${h} IN ('signed','active','expired') THEN COALESCE(agreement.approved_at, now()) ELSE NULL END,
          notes = NULLIF(${i}, ''),
          updated_by = ${b.userId},
          updated_at = now()
        WHERE agreement.id = ${c}
          AND agreement.organization_id = ${b.organizationId}
          AND agreement.field_key = 'usaha'
          AND (
            (agreement.status = 'draft' AND ${h} = 'review')
            OR (agreement.status = 'review' AND ${h} IN ('signed','terminated'))
            OR (agreement.status = 'signed' AND ${h} IN ('active','terminated'))
            OR (agreement.status = 'active' AND ${h} IN ('expired','terminated'))
          )
        RETURNING agreement.id, agreement.organization_id, agreement.field_key,
          agreement.reference_no, agreement.title, agreement.status, agreement.partner_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_agreement.status.' || status,
          'business_agreement', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'title', title, 'status', status, 'partner_id', partner_id)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;j=1===(0,e._)(d).length}catch(a){R("business-agreement-status",a),(0,d.redirect)(S("error"))}j||(0,d.redirect)(S("agreement-transition-blocked")),U(),(0,d.redirect)(S("agreement-updated"))}async function _(a){let b,c=await (0,f.H)("field:usaha:manage");T(c);let g=String(a.get("partner_id")??"").trim(),h=String(a.get("opportunity_id")??"").trim(),i=String(a.get("agreement_id")??"").trim(),j=Q(String(a.get("title")??"")),k=String(a.get("due_date")??"").trim();(!O(g)||!!h==!!i||h&&!O(h)||i&&!O(i)||j.length<3||j.length>300||k&&!P(k))&&(0,d.redirect)(S("invalid"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_milestones (
          organization_id, field_key, partner_id, opportunity_id, agreement_id,
          title, due_date, status, created_by, updated_by
        )
        SELECT
          partner.organization_id,
          partner.field_key,
          partner.id,
          opportunity.id,
          agreement.id,
          ${j},
          NULLIF(${k}, '')::date,
          'open',
          ${c.userId},
          ${c.userId}
        FROM v9.business_partners AS partner
        LEFT JOIN v9.business_opportunities AS opportunity
          ON opportunity.id = NULLIF(${h}, '')::uuid
          AND opportunity.partner_id = partner.id
          AND opportunity.organization_id = partner.organization_id
          AND opportunity.field_key = partner.field_key
        LEFT JOIN v9.business_agreements AS agreement
          ON agreement.id = NULLIF(${i}, '')::uuid
          AND agreement.partner_id = partner.id
          AND agreement.organization_id = partner.organization_id
          AND agreement.field_key = partner.field_key
          AND agreement.status NOT IN ('terminated','expired')
        WHERE partner.id = ${g}
          AND partner.organization_id = ${c.organizationId}
          AND partner.field_key = 'usaha'
          AND partner.status <> 'ended'
          AND (
            (NULLIF(${h}, '') IS NOT NULL AND opportunity.id IS NOT NULL)
            OR (NULLIF(${i}, '') IS NOT NULL AND agreement.id IS NOT NULL)
          )
        RETURNING id, organization_id, field_key, reference_no, partner_id, opportunity_id, agreement_id, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'business_milestone.created',
          'business_milestone', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'partner_id', partner_id, 'opportunity_id', opportunity_id,
            'agreement_id', agreement_id, 'title', title, 'status', status)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(a){R("business-milestone-create",a),(0,d.redirect)(S("error"))}b||(0,d.redirect)(S("partner-link-unavailable")),U(),(0,d.redirect)(S("milestone-created"))}async function aa(a){let b=await (0,f.H)("field:usaha:manage");T(b);let c=String(a.get("milestone_id")??"").trim(),g=String(a.get("status")??"").trim(),h=String(a.get("completion_note")??"").trim();(!O(c)||!N.includes(g)||h.length>3e3||"completed"===g&&h.length<3)&&(0,d.redirect)(S("invalid"));let i=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_milestones
        SET
          status = ${g},
          completion_note = NULLIF(${h}, ''),
          completed_by = CASE WHEN ${g} = 'completed' THEN ${b.userId} ELSE NULL END,
          completed_at = CASE WHEN ${g} = 'completed' THEN now() ELSE NULL END,
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND status NOT IN ('completed','cancelled')
          AND (
            (status = 'open' AND ${g} IN ('in_progress','blocked','cancelled','completed'))
            OR (status = 'in_progress' AND ${g} IN ('open','blocked','cancelled','completed'))
            OR (status = 'blocked' AND ${g} IN ('open','in_progress','cancelled'))
          )
        RETURNING id, organization_id, field_key, reference_no, partner_id,
          opportunity_id, agreement_id, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_milestone.status.' || status,
          'business_milestone', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'partner_id', partner_id, 'opportunity_id', opportunity_id,
            'agreement_id', agreement_id, 'title', title, 'status', status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;i=1===(0,e._)(d).length}catch(a){R("business-milestone-status",a),(0,d.redirect)(S("error"))}i||(0,d.redirect)(S("milestone-transition-blocked")),U(),(0,d.redirect)(S("milestone-updated"))}function ab(a){let b=a.trim();if(!b)return{ok:!0,labels:[]};let c=b.split(/[,\n]/).map(a=>a.trim().replace(/\s+/g," ")).filter(Boolean),d=[];for(let a of c)if(a.length<2||a.length>80||(d.some(b=>b.toLowerCase()===a.toLowerCase())||d.push(a),d.length>10))return{ok:!1,labels:[]};return{ok:!0,labels:d}}function ac(a){return 0===a.length||a.length>=2&&a.length<=160}function ad(a){return 0===a.length||a.length>=10&&a.length<=4e3}function ae(a){let b=a.split(/[\n,]/).map(a=>a.trim()).filter(Boolean),c=[];for(let a of b)if(a.length>300||!(a.startsWith("/")||a.startsWith("https://"))||(c.includes(a)||c.push(a),c.length>10))return{ok:!1,paths:[]};return{ok:!0,paths:c}}(0,i.ensureServerEntryExports)([V,W,X,Y,Z,$,_,aa]),(0,b.registerServerReference)(V,"4093226a011863db6a39b413797c8be9ea4a309ef5",null),(0,b.registerServerReference)(W,"40fea360185a2739ff961c8ea76899ed0cd63f083f",null),(0,b.registerServerReference)(X,"40327c02fa3e73e595319cd803f8b4d730ad7beebe",null),(0,b.registerServerReference)(Y,"40b53ee56e376805068a1610e662c9aef0594894fa",null),(0,b.registerServerReference)(Z,"40eaa403c1729115163480b6b43259682665eb3488",null),(0,b.registerServerReference)($,"40daf12151deb6577746bd31b2898c5c535f0f37eb",null),(0,b.registerServerReference)(_,"406e7e8d6ffcfcbe43d4530794850e6346394fde64",null),(0,b.registerServerReference)(aa,"407b1ac013fcd9d2eafac1d12314ed20b14d7e3d73",null),a.s(["F",0,Z,"O",0,_,"l",0,X,"P",0,V,"M",0,$,"j",0,aa,"m",0,Y,"X",0,W],57141);let af=["physical","service"],ag=["active","inactive","archived"],ah=["private","published","hidden"],ai=["receipt","adjustment_in","adjustment_out","return_in"];function aj(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function ak(a){return a.trim().replace(/\s+/g," ")}function al(a,b="katalog"){return`/app/bidang/usaha/${b}?result=${encodeURIComponent(a)}`}function am(a){(0,g._)(a,"field:usaha:business:write")||(0,d.redirect)("/app")}function an(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}function ao(){(0,c.revalidatePath)("/app/bidang/usaha"),(0,c.revalidatePath)("/app/bidang/usaha/data"),(0,c.revalidatePath)("/app/bidang/usaha/katalog"),(0,c.revalidatePath)("/app/bidang/usaha/persediaan"),(0,c.revalidatePath)("/produk")}async function ap(a){let b,c=await (0,f.H)("field:usaha:manage");am(c);let g=ak(String(a.get("sku")??"")).toUpperCase(),h=ak(String(a.get("product_name")??"")),i=ak(String(a.get("slug")??"")||h).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""),j=ak(String(a.get("category_label")??"")),k=String(a.get("product_kind")??"physical").trim(),l=ak(String(a.get("unit_label")??"")),m=Number(String(a.get("selling_price")??"").trim()),n=String(a.get("cost_estimate")??"").trim(),o=""===n?null:Number(n),p=ak(String(a.get("producer_label")??"")),q=String(a.get("description")??"").trim(),r="on"===a.get("track_stock"),s=ak(String(a.get("origin_label")??"")),t=String(a.get("farmer_story")??"").trim(),u=ab(String(a.get("partner_labels")??"")),v=ae(String(a.get("image_paths")??""));(g.length<2||g.length>80||h.length<2||h.length>240||i.length<2||i.length>180||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(i)||j.length>120||!af.includes(k)||l.length<1||l.length>80||!Number.isFinite(m)||m<0||m>1e15||null!==o&&(!Number.isFinite(o)||o<0||o>1e15)||p.length>160||q.length>5e3||!ac(s)||!ad(t)||!u.ok||!v.ok||"service"===k&&r)&&(0,d.redirect)(al("invalid"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_products (
          organization_id, field_key, sku, slug, product_name, category_label,
          product_kind, unit_label, selling_price, cost_estimate, description,
          producer_label, origin_label, farmer_story, partner_labels,
          status, publication_status, track_stock,
          created_by, updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          ${g},
          ${i},
          ${h},
          NULLIF(${j}, ''),
          ${k},
          ${l},
          ${m},
          ${o},
          NULLIF(${q}, ''),
          NULLIF(${p}, ''),
          NULLIF(${s}, ''),
          NULLIF(${t}, ''),
          ${u.labels}::text[],
          'draft',
          'private',
          ${r},
          ${c.userId},
          ${c.userId}
        FROM v9.field_applications AS application
        WHERE application.organization_id = ${c.organizationId}
          AND application.field_key = 'usaha'
          AND application.is_enabled = true
        RETURNING id, organization_id, field_key, reference_no, sku, product_name, status, publication_status, origin_label, partner_labels
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'business_product.created',
          'business_product', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'sku', sku, 'product_name', product_name, 'status', status,
            'publication_status', publication_status,
            'origin_label', origin_label, 'partner_labels', partner_labels)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;(b=(0,e._)(d)[0])&&v.paths.length&&await a`
        INSERT INTO v9.business_product_images (organization_id, field_key, product_id, image_path, position, created_by)
        SELECT ${c.organizationId}, 'usaha', ${b.id}, item.path, item.ord - 1, ${c.userId}
        FROM unnest(${v.paths}::text[]) WITH ORDINALITY AS item(path, ord)
      `}catch(b){an("business-product-create",b);let a=b instanceof Error?b.message.toLowerCase():"";a.includes("business_products_organization_id_sku_key")&&(0,d.redirect)(al("duplicate-sku")),a.includes("business_products_organization_id_slug_key")&&(0,d.redirect)(al("duplicate-slug")),(0,d.redirect)(al("error"))}b||(0,d.redirect)(al("field-unavailable")),ao(),(0,d.redirect)(al("product-created"))}async function aq(a){let b=await (0,f.H)("field:usaha:manage");am(b),(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let c=String(a.get("product_id")??"").trim();aj(c)||(0,d.redirect)(al("invalid"));let h=!1;try{let a=(0,e.y)(),d=await a`
      WITH removed AS (
        DELETE FROM v9.business_products AS product
        WHERE product.id = ${c}
          AND product.organization_id = ${b.organizationId}
          AND product.field_key = 'usaha'
          AND NOT EXISTS (
            SELECT 1 FROM v9.business_product_stock AS stock WHERE stock.product_id = product.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM v9.business_inventory_movements AS movement WHERE movement.product_id = product.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM v9.business_product_lots AS lot WHERE lot.product_id = product.id
          )
        RETURNING id, sku, product_name, status, publication_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${b.organizationId}, ${b.userId}, 'business_product.deleted',
          'business_product', id::text,
          jsonb_build_object('sku', sku, 'product_name', product_name,
            'status', status, 'publication_status', publication_status,
            'note', 'dihapus dari form Produk/Persediaan')
        FROM removed
        RETURNING id
      )
      SELECT removed.id::text AS id FROM removed INNER JOIN audit ON true
    `;h=1===(0,e._)(d).length}catch(a){an("business-product-delete",a),(0,d.redirect)(al("error"))}h&&(ao(),(0,d.redirect)(al("product-deleted")));let i=!1;try{let a=(0,e.y)(),d=await a`
      SELECT count(*)::int AS total
      FROM v9.business_products AS product
      WHERE product.id = ${c}
        AND product.organization_id = ${b.organizationId}
        AND (
          EXISTS (SELECT 1 FROM v9.business_product_stock AS stock WHERE stock.product_id = product.id)
          OR EXISTS (SELECT 1 FROM v9.business_inventory_movements AS movement WHERE movement.product_id = product.id)
          OR EXISTS (SELECT 1 FROM v9.business_product_lots AS lot WHERE lot.product_id = product.id)
        )
    `;i=((0,e._)(d)[0]?.total??0)>0}catch(a){an("business-product-delete-check",a),(0,d.redirect)(al("error"))}(0,d.redirect)(al(i?"product-has-history":"product-stale"))}async function ar(a){let b=await (0,f.H)("field:usaha:manage");am(b);let c=String(a.get("product_id")??"").trim(),g=ak(String(a.get("category_label")??"")),h=ak(String(a.get("unit_label")??"")),i=Number(String(a.get("selling_price")??"").trim()),j=String(a.get("cost_estimate")??"").trim(),k=""===j?null:Number(j),l=ak(String(a.get("producer_label")??"")),m=String(a.get("description")??"").trim(),n=ak(String(a.get("origin_label")??"")),o=String(a.get("farmer_story")??"").trim(),p=ab(String(a.get("partner_labels")??"")),q=ae(String(a.get("image_paths")??""));(!aj(c)||g.length>120||h.length<1||h.length>80||!Number.isFinite(i)||i<0||i>1e15||null!==k&&(!Number.isFinite(k)||k<0||k>1e15)||l.length>160||m.length>5e3||!ac(n)||!ad(o)||!p.ok||!q.ok)&&(0,d.redirect)(al("invalid"));let r=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_products
        SET
          category_label = NULLIF(${g}, ''),
          unit_label = ${h},
          selling_price = ${i},
          cost_estimate = ${k},
          producer_label = NULLIF(${l}, ''),
          description = NULLIF(${m}, ''),
          origin_label = NULLIF(${n}, ''),
          farmer_story = NULLIF(${o}, ''),
          partner_labels = ${p.labels}::text[],
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND status <> 'archived'
        RETURNING id, organization_id, field_key, reference_no, sku, product_name,
          category_label, selling_price, cost_estimate, status, publication_status,
          origin_label, partner_labels
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_product.updated',
          'business_product', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'sku', sku, 'product_name', product_name, 'category_label', category_label,
            'selling_price', selling_price, 'cost_estimate', cost_estimate,
            'status', status, 'publication_status', publication_status,
            'origin_label', origin_label, 'partner_labels', partner_labels)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;(r=1===(0,e._)(d).length)&&(await a`DELETE FROM v9.business_product_images WHERE product_id = ${c} AND organization_id = ${b.organizationId}`,q.paths.length&&await a`
          INSERT INTO v9.business_product_images (organization_id, field_key, product_id, image_path, position, created_by)
          SELECT ${b.organizationId}, 'usaha', ${c}, item.path, item.ord - 1, ${b.userId}
          FROM unnest(${q.paths}::text[]) WITH ORDINALITY AS item(path, ord)
        `)}catch(a){an("business-product-update",a),(0,d.redirect)(al("error"))}r||(0,d.redirect)(al("product-stale")),ao(),(0,d.redirect)(al("product-updated"))}async function as(a){let b=await (0,f.H)("field:usaha:manage");am(b);let c=String(a.get("product_id")??"").trim(),h=String(a.get("status")??"").trim();aj(c)&&ag.includes(h)||(0,d.redirect)(al("invalid")),"archived"!==h||(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let i=!1;try{let a=(0,e.y)(),d=await a`
      WITH target AS (
        UPDATE v9.business_products AS product
        SET
          status = ${h},
          publication_status = CASE WHEN ${h} = 'active' THEN product.publication_status ELSE 'private' END,
          published_by = CASE WHEN ${h} = 'active' THEN product.published_by ELSE NULL END,
          published_at = CASE WHEN ${h} = 'active' THEN product.published_at ELSE NULL END,
          updated_by = ${b.userId},
          updated_at = now()
        WHERE product.id = ${c}
          AND product.organization_id = ${b.organizationId}
          AND product.field_key = 'usaha'
          AND product.status <> 'archived'
          AND (
            ${h} <> 'archived'
            OR NOT EXISTS (
              SELECT 1
              FROM v9.business_product_stock AS stock
              WHERE stock.product_id = product.id
                AND stock.organization_id = product.organization_id
                AND (stock.on_hand > 0 OR stock.reserved > 0)
            )
          )
        RETURNING product.id, product.organization_id, product.field_key,
          product.reference_no, product.sku, product.product_name,
          product.status, product.publication_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_product.status.' || status,
          'business_product', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'sku', sku, 'product_name', product_name, 'status', status,
            'publication_status', publication_status)
        FROM target
        RETURNING id
      )
      SELECT target.id::text AS id FROM target INNER JOIN audit ON true
    `;i=1===(0,e._)(d).length}catch(a){an("business-product-status",a),(0,d.redirect)(al("error"))}i||(0,d.redirect)(al("product-stock-or-status-blocked")),ao(),(0,d.redirect)(al("product-status-updated"))}async function at(a){let b=await (0,f.H)("field:usaha:manage");am(b);let c=String(a.get("product_id")??"").trim(),h=String(a.get("publication_status")??"").trim();aj(c)&&ah.includes(h)||(0,d.redirect)(al("invalid")),"published"!==h||(0,g._)(b,"organization:team:approve")||(0,d.redirect)("/app");let i=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_products
        SET
          publication_status = ${h},
          published_by = CASE WHEN ${h} = 'published' THEN ${b.userId}::uuid ELSE NULL END,
          published_at = CASE WHEN ${h} = 'published' THEN now() ELSE NULL END,
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND status = 'active'
          AND (
            ${h} <> 'published'
            OR selling_price > 0
          )
        RETURNING id, organization_id, field_key, reference_no, sku,
          product_name, status, publication_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_product.publication.' || publication_status,
          'business_product', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'sku', sku, 'product_name', product_name, 'status', status,
            'publication_status', publication_status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;i=1===(0,e._)(d).length}catch(a){an("business-product-publication",a),(0,d.redirect)(al("error"))}i||(0,d.redirect)(al("product-not-ready")),ao(),(0,d.redirect)(al("product-publication-updated"))}async function au(a){let b,c=await (0,f.H)("field:usaha:manage");am(c);let g=ak(String(a.get("warehouse_code")??"")).toUpperCase(),h=ak(String(a.get("warehouse_name")??"")),i=String(a.get("location_note")??"").trim(),j=ak(String(a.get("responsible_label")??""));(g.length<2||g.length>60||h.length<2||h.length>180||i.length>1e3||j.length>160)&&(0,d.redirect)(al("invalid","persediaan"));try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_warehouses (
          organization_id, field_key, warehouse_code, warehouse_name,
          location_note, responsible_label, status, created_by, updated_by
        )
        SELECT application.organization_id, application.field_key,
          ${g}, ${h}, NULLIF(${i}, ''), NULLIF(${j}, ''),
          'active', ${c.userId}, ${c.userId}
        FROM v9.field_applications application
        WHERE application.organization_id = ${c.organizationId}
          AND application.field_key = 'usaha'
          AND application.is_enabled = true
        RETURNING id, organization_id, field_key, reference_no,
          warehouse_code, warehouse_name, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'business_warehouse.created',
          'business_warehouse', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'warehouse_code', warehouse_code, 'warehouse_name', warehouse_name, 'status', status)
        FROM inserted RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;b=(0,e._)(d)[0]}catch(a){an("business-warehouse-create",a),(a instanceof Error?a.message.toLowerCase():"").includes("business_warehouses_organization_id_warehouse_code_key")&&(0,d.redirect)(al("duplicate-warehouse-code","persediaan")),(0,d.redirect)(al("error","persediaan"))}b||(0,d.redirect)(al("field-unavailable","persediaan")),ao(),(0,d.redirect)(al("warehouse-created","persediaan"))}async function av(a){let b=await (0,f.H)("field:usaha:manage");am(b);let c=String(a.get("warehouse_id")??"").trim(),g=String(a.get("status")??"").trim();aj(c)&&["active","inactive","archived"].includes(g)||(0,d.redirect)(al("invalid","persediaan"));let h=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_warehouses AS warehouse
        SET status = ${g}, updated_by = ${b.userId}, updated_at = now()
        WHERE warehouse.id = ${c}
          AND warehouse.organization_id = ${b.organizationId}
          AND warehouse.field_key = 'usaha'
          AND warehouse.status <> 'archived'
          AND (
            ${g} <> 'archived'
            OR NOT EXISTS (
              SELECT 1 FROM v9.business_product_stock stock
              WHERE stock.warehouse_id = warehouse.id
                AND stock.organization_id = warehouse.organization_id
                AND (stock.on_hand > 0 OR stock.reserved > 0)
            )
          )
        RETURNING warehouse.id, warehouse.organization_id, warehouse.field_key,
          warehouse.reference_no, warehouse.warehouse_code, warehouse.warehouse_name, warehouse.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_warehouse.status.' || status,
          'business_warehouse', id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'warehouse_code', warehouse_code, 'warehouse_name', warehouse_name, 'status', status)
        FROM changed RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;h=1===(0,e._)(d).length}catch(a){an("business-warehouse-status",a),(0,d.redirect)(al("error","persediaan"))}h||(0,d.redirect)(al("warehouse-stock-or-status-blocked","persediaan")),ao(),(0,d.redirect)(al("warehouse-updated","persediaan"))}async function aw(a){let b=await (0,f.H)("field:usaha:activity:write");am(b);let c=String(a.get("product_id")??"").trim(),g=String(a.get("warehouse_id")??"").trim(),h=String(a.get("movement_type")??"").trim(),i=Number(String(a.get("quantity")??"").trim()),j=ak(String(a.get("source_reference")??"")),k=String(a.get("note")??"").trim();(!aj(c)||!aj(g)||!ai.includes(h)||!Number.isFinite(i)||i<=0||i>1e9||Math.round(1e3*i)!==1e3*i||j.length>120||k.length>3e3)&&(0,d.redirect)(al("invalid","persediaan"));let l=!1;try{let a=(0,e.y)(),d=await a`
      WITH locked AS MATERIALIZED (
        SELECT
          product.id AS product_id,
          warehouse.id AS warehouse_id,
          product.organization_id,
          product.field_key
        FROM v9.business_products AS product
        INNER JOIN v9.business_warehouses AS warehouse
          ON warehouse.organization_id = product.organization_id
          AND warehouse.field_key = product.field_key
        WHERE product.id = ${c}
          AND warehouse.id = ${g}
          AND product.organization_id = ${b.organizationId}
          AND warehouse.organization_id = ${b.organizationId}
          AND product.field_key = 'usaha'
          AND product.status = 'active'
          AND product.product_kind = 'physical'
          AND product.track_stock = true
          AND warehouse.status = 'active'
        FOR UPDATE OF product, warehouse
      ),
      locked_stock AS MATERIALIZED (
        SELECT
          stock.product_id,
          stock.warehouse_id,
          stock.organization_id,
          stock.field_key,
          stock.on_hand,
          stock.reserved
        FROM v9.business_product_stock AS stock
        INNER JOIN locked
          ON locked.product_id = stock.product_id
          AND locked.warehouse_id = stock.warehouse_id
          AND locked.organization_id = stock.organization_id
          AND locked.field_key = stock.field_key
        ORDER BY stock.product_id, stock.warehouse_id
        FOR UPDATE OF stock
      ),
      current_balance AS MATERIALIZED (
        SELECT
          locked.product_id,
          locked.warehouse_id,
          locked.organization_id,
          locked.field_key,
          COALESCE(stock.on_hand, 0)::numeric(14,3) AS on_hand_before,
          COALESCE(stock.reserved, 0)::numeric(14,3) AS reserved
        FROM locked
        LEFT JOIN locked_stock AS stock
          ON stock.product_id = locked.product_id
          AND stock.warehouse_id = locked.warehouse_id
          AND stock.organization_id = locked.organization_id
          AND stock.field_key = locked.field_key
      ),
      calculated AS (
        SELECT
          current_balance.*,
          CASE WHEN ${h} = 'adjustment_out' THEN -${i}::numeric ELSE ${i}::numeric END AS on_hand_delta,
          current_balance.on_hand_before +
            CASE WHEN ${h} = 'adjustment_out' THEN -${i}::numeric ELSE ${i}::numeric END AS on_hand_after
        FROM current_balance
      ),
      stock_updated AS (
        INSERT INTO v9.business_product_stock (
          product_id, warehouse_id, organization_id, field_key,
          on_hand, reserved, updated_by, updated_at
        )
        SELECT
          calculated.product_id,
          calculated.warehouse_id,
          calculated.organization_id,
          calculated.field_key,
          calculated.on_hand_after,
          calculated.reserved,
          ${b.userId},
          now()
        FROM calculated
        WHERE calculated.on_hand_after >= calculated.reserved
          AND calculated.on_hand_after >= 0
        ON CONFLICT (product_id, warehouse_id)
        DO UPDATE SET
          on_hand = EXCLUDED.on_hand,
          updated_by = EXCLUDED.updated_by,
          updated_at = now()
        WHERE EXCLUDED.on_hand >= v9.business_product_stock.reserved
        RETURNING product_id, warehouse_id, organization_id, field_key, on_hand, reserved
      ),
      movement AS (
        INSERT INTO v9.business_inventory_movements (
          organization_id, field_key, product_id, warehouse_id, movement_type,
          quantity, on_hand_before, on_hand_delta, on_hand_after,
          source_reference, note, recorded_by
        )
        SELECT
          calculated.organization_id,
          calculated.field_key,
          calculated.product_id,
          calculated.warehouse_id,
          ${h},
          ${i},
          calculated.on_hand_before,
          calculated.on_hand_delta,
          calculated.on_hand_after,
          NULLIF(${j}, ''),
          NULLIF(${k}, ''),
          ${b.userId}
        FROM calculated
        INNER JOIN stock_updated
          ON stock_updated.product_id = calculated.product_id
          AND stock_updated.warehouse_id = calculated.warehouse_id
          AND stock_updated.organization_id = calculated.organization_id
          AND stock_updated.field_key = calculated.field_key
        RETURNING id, organization_id, field_key, reference_no,
          product_id, warehouse_id, movement_type, quantity, on_hand_after
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'business_inventory_movement.' || movement_type,
          'business_inventory_movement',
          id::text,
          jsonb_build_object('field_key', field_key, 'reference_no', reference_no,
            'product_id', product_id, 'warehouse_id', warehouse_id,
            'movement_type', movement_type, 'quantity', quantity, 'on_hand_after', on_hand_after)
        FROM movement
        RETURNING id
      )
      SELECT movement.id::text AS id
      FROM movement
      INNER JOIN audit ON true
    `;l=1===(0,e._)(d).length}catch(a){an("business-inventory-movement",a),(0,d.redirect)(al("error","persediaan"))}l||(0,d.redirect)(al("stock-insufficient-or-unavailable","persediaan")),ao(),(0,d.redirect)(al("stock-movement-recorded","persediaan"))}function ax(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function ay(a){return a.trim().replace(/\s+/g," ")}function az(a){return`/app/bidang/usaha/katalog?result=${encodeURIComponent(a)}`}function aA(){(0,c.revalidatePath)("/app/bidang/usaha/katalog"),(0,c.revalidatePath)("/lot")}function aB(a){let b=String(a.get("product_id")??"").trim(),c=ay(String(a.get("lot_code")??"")),d=ay(String(a.get("slug")??"")||c).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""),e=String(a.get("harvest_date")??"").trim(),f=ay(String(a.get("plot_label")??"")),g=ay(String(a.get("geo_point")??"")),h=ay(String(a.get("quantity_label")??"")),i=String(a.get("notes")??"").trim();return{ok:ax(b)&&c.length>=2&&c.length<=60&&d.length>=2&&d.length<=120&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d)&&(""===e||/^\d{4}-\d{2}-\d{2}$/.test(e))&&f.length<=160&&g.length<=120&&h.length<=80&&i.length<=2e3,productId:b,lotCode:c,slug:d,harvestDate:e,plotLabel:f,geoPoint:g,quantityLabel:h,notes:i}}async function aC(a){let b=await (0,f.H)("field:usaha:manage"),c=aB(a);c.ok||(0,d.redirect)(az("lot-invalid"));let g=!1;try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.business_product_lots (
          organization_id, field_key, product_id, lot_code, slug, harvest_date,
          plot_label, geo_point, quantity_label, notes,
          status, publication_status, created_by, updated_by
        )
        SELECT
          product.organization_id,
          product.field_key,
          product.id,
          ${c.lotCode},
          ${c.slug},
          ${c.harvestDate}::date,
          NULLIF(${c.plotLabel}, ''),
          NULLIF(${c.geoPoint}, ''),
          NULLIF(${c.quantityLabel}, ''),
          NULLIF(${c.notes}, ''),
          'active',
          'private',
          ${b.userId},
          ${b.userId}
        FROM v9.business_products AS product
        WHERE product.id = ${c.productId}
          AND product.organization_id = ${b.organizationId}
          AND product.field_key = 'usaha'
          AND product.status <> 'archived'
        RETURNING id, organization_id, lot_code, slug, harvest_date, plot_label, quantity_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_product_lot.created',
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug, 'harvest_date', harvest_date,
            'plot_label', plot_label, 'quantity_label', quantity_label,
            'note', 'lot panen ketertelusuran')
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;g=1===(0,e._)(d).length}catch(b){let a=b instanceof Error?b.message.toLowerCase():"";a.includes("business_product_lots_organization_id_lot_code_key")&&(0,d.redirect)(az("lot-duplicate-code")),a.includes("business_product_lots_organization_id_slug_key")&&(0,d.redirect)(az("lot-duplicate-slug")),(0,d.redirect)(az("lot-error"))}g||(0,d.redirect)(az("lot-product-stale")),aA(),(0,d.redirect)(az("lot-created"))}async function aD(a){let b=await (0,f.H)("field:usaha:manage"),c=String(a.get("lot_id")??"").trim(),g=aB(a);ax(c)&&g.ok||(0,d.redirect)(az("lot-invalid"));let h=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_product_lots
        SET
          product_id = ${g.productId},
          lot_code = ${g.lotCode},
          harvest_date = ${g.harvestDate}::date,
          plot_label = NULLIF(${g.plotLabel}, ''),
          geo_point = NULLIF(${g.geoPoint}, ''),
          quantity_label = NULLIF(${g.quantityLabel}, ''),
          notes = NULLIF(${g.notes}, ''),
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND status <> 'archived'
        RETURNING id, organization_id, lot_code, slug, harvest_date, plot_label, quantity_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'business_product_lot.updated',
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug, 'harvest_date', harvest_date,
            'plot_label', plot_label, 'quantity_label', quantity_label)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;h=1===(0,e._)(d).length}catch(b){let a=b instanceof Error?b.message.toLowerCase():"";a.includes("business_product_lots_organization_id_lot_code_key")&&(0,d.redirect)(az("lot-duplicate-code")),a.includes("business_product_lots_organization_id_slug_key")&&(0,d.redirect)(az("lot-duplicate-slug")),(0,d.redirect)(az("lot-error"))}h||(0,d.redirect)(az("lot-stale")),aA(),(0,d.redirect)(az("lot-updated"))}async function aE(a){let b=await (0,f.H)("field:usaha:manage"),c=String(a.get("lot_id")??"").trim(),g=String(a.get("publication_status")??"").trim();ax(c)&&["published","hidden","private"].includes(g)||(0,d.redirect)(az("lot-invalid"));let h=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.business_product_lots
        SET
          publication_status = ${g},
          published_by = CASE WHEN ${g}::text = 'published' THEN ${b.userId}::uuid ELSE NULL END,
          published_at = CASE WHEN ${g}::text = 'published' THEN now() ELSE NULL END,
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
          AND status = 'active'
        RETURNING id, organization_id, lot_code, slug, publication_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId},
          'business_product_lot.publication.' || publication_status,
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug, 'publication_status', publication_status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;h=1===(0,e._)(d).length}catch(a){(0,d.redirect)(az("lot-error"))}h||(0,d.redirect)(az("lot-stale")),aA(),(0,d.redirect)(az("lot-publication-updated"))}async function aF(a){let b=await (0,f.H)("field:usaha:manage"),c=String(a.get("lot_id")??"").trim();ax(c)||(0,d.redirect)(az("lot-invalid"));let g=!1;try{let a=(0,e.y)(),d=await a`
      WITH removed AS (
        DELETE FROM v9.business_product_lots
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND field_key = 'usaha'
        RETURNING id, lot_code, slug, harvest_date, plot_label, quantity_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${b.organizationId}, ${b.userId}, 'business_product_lot.deleted',
          'business_product_lot', id::text,
          jsonb_build_object('lot_code', lot_code, 'slug', slug,
            'note', 'lot dihapus dari form Produk/Persediaan; salinan audit dipertahankan')
        FROM removed
        RETURNING id
      )
      SELECT removed.id::text AS id FROM removed INNER JOIN audit ON true
    `;g=1===(0,e._)(d).length}catch(a){(0,d.redirect)(az("lot-error"))}g||(0,d.redirect)(az("lot-stale")),aA(),(0,d.redirect)(az("lot-deleted"))}(0,i.ensureServerEntryExports)([ap,aq,ar,as,at,au,av,aw]),(0,b.registerServerReference)(ap,"40e31a11e3b54d82f7cb2995253f6ddbf2b6d86901",null),(0,b.registerServerReference)(aq,"4070f5bb93eb9b2badc329d1756299873ad3217479",null),(0,b.registerServerReference)(ar,"401f064707cc7b94bf00782cb592f0670a544b6bdc",null),(0,b.registerServerReference)(as,"40fcd2dac00801edc7947badbc238ad818088e1f0d",null),(0,b.registerServerReference)(at,"403469d6e729dbb468599ca96b42f7a0d6784d1bd4",null),(0,b.registerServerReference)(au,"40a3d27b4b90177e9aeb311b22b4524a6af7f56416",null),(0,b.registerServerReference)(av,"4067d6e49b3b7ac1c33de2dba25aca463a90f48183",null),(0,b.registerServerReference)(aw,"4080b9a64ca0870ae030036bb91794a7217d5f62da",null),a.s(["h",0,ap,"K",0,au,"j",0,aq,"Y",0,aw,"i",0,ar,"Q",0,at,"l",0,as,"m",0,av],32049),(0,i.ensureServerEntryExports)([aC,aD,aE,aF]),(0,b.registerServerReference)(aC,"40bc64a0841ea75a682092f86557454dc29db734ca",null),(0,b.registerServerReference)(aD,"40545f78bccd7c8996edd64c515e4a66dfc354ebe8",null),(0,b.registerServerReference)(aE,"4089f9ec993917c200e6c7d7826e9a0812ec5f61e5",null),(0,b.registerServerReference)(aF,"408b1a1a79239d7e07b58f519ddfd088a4c48ad7c3",null),a.s(["K",0,aC,"B",0,aF,"f",0,aD,"A",0,aE],88262)}];

//# sourceMappingURL=src_app_actions_field-team_ts_0cq20ilu_c5zx._.js.map