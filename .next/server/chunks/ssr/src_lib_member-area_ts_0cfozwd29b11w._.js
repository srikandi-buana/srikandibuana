module.exports=[21727,a=>{"use strict";var b=a.i(61469);function c(a,b){console.warn(`[${a}] Source unavailable`,b instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(b.name)?b.name:"UnknownError")}async function d(a){let d,e={profile:null,attendance:null,events:[],trainings:[],tasks:[],errors:[]};try{d=(0,b.y)()}catch(a){return c("member-area-connection",a),e.errors=["profile","events","trainings","tasks","attendance"],e}let f=(async()=>{try{let c=(0,b._)(await d`
        SELECT
          person.id::text AS person_id,
          person.full_name,
          person.preferred_name,
          person.village,
          membership.id::text AS membership_id,
          membership.member_number,
          CASE
            WHEN membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              THEN 'active'
            WHEN membership.status = 'active' THEN 'inactive'
            ELSE membership.status
          END AS membership_status,
          (
            membership.status = 'active'
            AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          ) AS is_current_membership,
          to_char(membership.valid_from, 'YYYY-MM-DD') AS joined_on
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
        LEFT JOIN LATERAL (
          SELECT
            member.id,
            member.member_number,
            member.status,
            member.valid_from,
            member.valid_until
          FROM v9.memberships AS member
          WHERE member.person_id = person.id
            AND member.organization_id = ${a.organizationId}
          ORDER BY
            CASE
              WHEN member.status = 'active'
                AND (member.valid_from IS NULL OR member.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
                AND (member.valid_until IS NULL OR member.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
                THEN 0
              WHEN member.status = 'pending' THEN 1
              WHEN member.status = 'inactive' THEN 2
              WHEN member.status = 'left' THEN 3
              ELSE 4
            END,
            member.created_at DESC
          LIMIT 1
        ) AS membership ON true
        WHERE account.id = ${a.userId}
          AND person.status = 'active'
        LIMIT 1
      `)[0];c&&(e.profile={personId:c.person_id,legalName:c.full_name,preferredName:c.preferred_name,memberNumber:c.member_number,village:c.village,membershipId:c.is_current_membership?c.membership_id:null,membershipStatus:c.membership_status,joinedOn:c.joined_on})}catch(a){c("member-area-profile",a),e.errors.push("profile")}})(),g=(async()=>{try{e.events=(0,b._)(await d`
        SELECT
          activity.id::text AS id,
          activity.title,
          to_char(activity.activity_date, 'YYYY-MM-DD') AS date,
          CASE
            WHEN activity.start_time IS NULL THEN NULL
            ELSE to_char(activity.start_time, 'HH24:MI')
          END AS time_label,
          activity.location,
          'kegiatan'::text AS kind,
          activity.reference_no
        FROM v9.field_activities AS activity
        WHERE activity.organization_id = ${a.organizationId}
          AND activity.open_to_public = true
          AND activity.status IN ('scheduled', 'in_progress')
          AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date

        UNION ALL

        SELECT
          meeting.id::text AS id,
          meeting.title,
          to_char(meeting.meeting_date, 'YYYY-MM-DD') AS date,
          meeting.time_label,
          meeting.location,
          'rapat'::text AS kind,
          meeting.reference_no
        FROM v9.secretariat_meetings AS meeting
        WHERE meeting.organization_id = ${a.organizationId}
          AND meeting.meeting_type = 'anggota'
          AND meeting.open_to_public = true
          AND meeting.status = 'scheduled'
          AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date

        ORDER BY date ASC, time_label ASC NULLS LAST
        LIMIT 12
      `).map(a=>({id:a.id,title:a.title,date:a.date,timeLabel:a.time_label,location:a.location,kind:a.kind,referenceNo:a.reference_no}))}catch(a){c("member-area-events",a),e.errors.push("events")}})(),h=(async()=>{try{e.tasks=(0,b._)(await d`
        SELECT
          task.id::text AS id,
          task.reference_no,
          task.title,
          task.field_key,
          to_char(task.due_date, 'YYYY-MM-DD') AS due_date,
          task.priority,
          task.status,
          (
            task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND task.status NOT IN ('selesai', 'dibatalkan')
          ) AS is_overdue
        FROM v9.field_tasks AS task
        WHERE task.organization_id = ${a.organizationId}
          AND task.assigned_to_user_id = ${a.userId}
        ORDER BY
          CASE WHEN task.status IN ('selesai', 'dibatalkan') THEN 1 ELSE 0 END,
          task.due_date ASC NULLS LAST,
          task.created_at DESC
        LIMIT 10
      `).map(a=>({id:a.id,referenceNo:a.reference_no,title:a.title,fieldKey:a.field_key,dueDate:a.due_date,priority:a.priority,status:a.status,isOverdue:a.is_overdue}))}catch(a){c("member-area-tasks",a),e.errors.push("tasks")}})();await Promise.all([f,g,h]);let i=(async()=>{let f=e.profile?.membershipId??null;if(f)try{e.attendance=(0,b._)(await d`
        SELECT
          count(*) FILTER (WHERE enrollment.attendance_status <> 'not_marked')::int AS marked,
          count(*) FILTER (WHERE enrollment.attendance_status = 'hadir')::int AS attended,
          count(*) FILTER (WHERE enrollment.attendance_status = 'izin')::int AS excused,
          count(*) FILTER (WHERE enrollment.attendance_status = 'sakit')::int AS sick,
          count(*) FILTER (WHERE enrollment.attendance_status = 'alpa')::int AS absent
        FROM v9.training_enrollments AS enrollment
        WHERE enrollment.organization_id = ${a.organizationId}
          AND enrollment.membership_id = ${f}::uuid
          AND enrollment.field_key = 'pelatihan'
      `)[0]??{marked:0,attended:0,excused:0,sick:0,absent:0}}catch(a){c("member-area-attendance",a),e.errors.push("attendance")}})(),j=(async()=>{try{let c=e.profile?.membershipId??null;e.trainings=(0,b._)(await d`
        SELECT
          session.id::text AS id,
          session.reference_no,
          session.title,
          session.topic,
          to_char(session.session_date, 'YYYY-MM-DD') AS date,
          CASE
            WHEN session.start_time IS NULL THEN NULL
            ELSE to_char(session.start_time, 'HH24:MI')
          END AS start_time,
          session.location,
          session.trainer_label AS trainer,
          session.max_participants,
          session.registered_count,
          session.status,
          enrollment.registration_status,
          enrollment.attendance_status
        FROM v9.training_sessions AS session
        LEFT JOIN v9.training_enrollments AS enrollment
          ON enrollment.session_id = session.id
          AND enrollment.organization_id = session.organization_id
          AND enrollment.field_key = session.field_key
          AND enrollment.membership_id = ${c}::uuid
        WHERE session.organization_id = ${a.organizationId}
          AND session.field_key = 'pelatihan'
          AND session.status IN ('planned', 'registration_open')
          AND session.session_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
        ORDER BY session.session_date ASC, session.start_time ASC NULLS LAST
        LIMIT 10
      `).map(a=>({id:a.id,referenceNo:a.reference_no,title:a.title,topic:a.topic,date:a.date,startTime:a.start_time,location:a.location,trainer:a.trainer,maxParticipants:a.max_participants,registeredCount:a.registered_count,status:a.status,registrationStatus:a.registration_status,attendanceStatus:a.attendance_status}))}catch(a){c("member-area-trainings",a),e.errors.push("trainings")}})();return await Promise.all([j,i]),e}a.s(["f",0,d])}];

//# sourceMappingURL=src_lib_member-area_ts_0cfozwd29b11w._.js.map