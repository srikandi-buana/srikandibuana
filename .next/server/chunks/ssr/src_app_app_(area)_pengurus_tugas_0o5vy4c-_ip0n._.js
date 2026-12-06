module.exports=[33632,a=>{"use strict";var b=a.i(7997),c=a.i(61469),d=a.i(49529),e=a.i(72288),f=a.i(44554),g=a.i(26996);async function h(){let a=await (0,d.H)("organization:read"),h=(0,e._)(a,"organization:tasks:write"),i=[],j=[],k=!1,l=!1;try{let b=(0,c.y)();i=(0,c._)(await b`
      SELECT
        task.id::text AS id,
        task.reference_no,
        task.title,
        task.field_key,
        task.assignee_label,
        task.assigned_to_user_id::text AS assigned_to_user_id,
        to_char(task.due_date, 'YYYY-MM-DD') AS due_date,
        task.priority,
        task.status,
        program.reference_no AS program_code,
        (
          task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
          AND task.status NOT IN ('selesai', 'dibatalkan')
        ) AS is_overdue
      FROM v9.field_tasks AS task
      LEFT JOIN v9.field_programs AS program
        ON program.id = task.program_id
        AND program.organization_id = task.organization_id
        AND program.field_key = task.field_key
      WHERE task.organization_id = ${a.organizationId}
      ORDER BY
        CASE WHEN task.status IN ('selesai', 'dibatalkan') THEN 1 ELSE 0 END,
        task.due_date ASC NULLS LAST,
        task.created_at DESC
    `).map(a=>({id:a.id,referenceNo:a.reference_no,title:a.title,fieldKey:a.field_key,fieldName:f.j[a.field_key]?.shortName??a.field_key,assigneeLabel:a.assignee_label??"",assignedToUserId:a.assigned_to_user_id,dueDate:a.due_date,priority:a.priority,status:a.status,programCode:a.program_code,isOverdue:a.is_overdue}))}catch(a){console.warn("[management-task-list] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),k=!0}if(h)try{let b=(0,c.y)();j=(0,c._)(await b`
        SELECT
          account.id::text AS user_id,
          COALESCE(person.preferred_name, person.full_name) AS name,
          membership.member_number
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
        INNER JOIN LATERAL (
          SELECT member.member_number
          FROM v9.memberships AS member
          WHERE member.person_id = person.id
            AND member.organization_id = ${a.organizationId}
            AND member.status = 'active'
            AND (member.valid_from IS NULL OR member.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            AND (member.valid_until IS NULL OR member.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          ORDER BY member.created_at DESC
          LIMIT 1
        ) AS membership ON true
        WHERE account.status = 'active'
          AND person.status = 'active'
        ORDER BY name ASC
      `).map(a=>({userId:a.user_id,name:a.name,memberNumber:a.member_number}))}catch(a){console.warn("[management-task-assignees] Source unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),l=!0}return(0,b.jsx)(g.TugasClient,{tasks:i,assignees:j,assigneeLoadError:l,canManage:h,loadError:k})}a.s(["default",0,h,"metadata",0,{title:"Tugas Pengurus"}])},98940,function(a){a.n(a.i(33632))},14389,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call TugasClient() from the server but TugasClient is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/app/app/(area)/pengurus/tugas/tugas-client.tsx","TugasClient");a.s(["TugasClient",0,b])},26996,a=>{"use strict";var b=a.i(14389);a.n(b)}];

//# sourceMappingURL=src_app_app_%28area%29_pengurus_tugas_0o5vy4c-_ip0n._.js.map