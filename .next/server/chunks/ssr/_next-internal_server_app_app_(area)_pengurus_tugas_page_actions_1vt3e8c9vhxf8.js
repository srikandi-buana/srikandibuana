module.exports=[27309,a=>{"use strict";var b=a.i(19789),c=a.i(37936),d=a.i(18558),e=a.i(61469),f=a.i(49529),g=a.i(44554);function h(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function i(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function j(a){return a.trim().replace(/\s+/g," ")}function k(a,b){return console.warn(`[${a}] Persistence failed`,b instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(b.name)?b.name:"UnknownError"),{ok:!1,message:"Perubahan belum tersimpan. Periksa koneksi lalu coba kembali."}}function l(a){(0,d.revalidatePath)("/app/pengurus/tugas"),(0,d.revalidatePath)("/app/anggota"),(0,d.revalidatePath)("/app/anggota/tugas"),a&&(0,d.revalidatePath)(`/app/bidang/${a}/tugas`)}async function m(a){let b=await (0,f.H)("organization:tasks:write"),c=j(String(a?.title??"")),d=String(a?.fieldKey??"").trim(),m=j(String(a?.assigneeLabel??"")),n=String(a?.assigneeUserId??"").trim(),o=String(a?.dueDate??"").trim(),p=String(a?.priority??"");if(c.length<3||c.length>300||!g.j[d]||m.length>160||n&&!i(n)||!h(o)||!["tinggi","sedang","rendah"].includes(p))return{ok:!1,message:"Periksa judul, bidang, penanggung jawab, tenggat, dan prioritas."};try{let a=(0,e.y)(),f=(0,e._)(await a`
      WITH target_assignee AS (
        SELECT
          account.id AS user_id,
          COALESCE(person.preferred_name, person.full_name) AS person_name,
          active_membership.id AS membership_id
        FROM (SELECT 1) AS seed
        LEFT JOIN v9.user_accounts AS account
          ON account.id = NULLIF(${n}, '')::uuid
          AND account.status = 'active'
        LEFT JOIN v9.people AS person
          ON person.id = account.person_id
          AND person.status = 'active'
        LEFT JOIN LATERAL (
          SELECT membership.id
          FROM v9.memberships AS membership
          WHERE membership.person_id = person.id
            AND membership.organization_id = ${b.organizationId}
            AND membership.status = 'active'
            AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          ORDER BY membership.created_at DESC
          LIMIT 1
        ) AS active_membership ON true
        WHERE NULLIF(${n}, '') IS NULL
          OR active_membership.id IS NOT NULL
      ),
      inserted AS (
        INSERT INTO v9.field_tasks (
          organization_id,
          field_key,
          title,
          assignee_label,
          assigned_to_user_id,
          due_date,
          priority,
          status,
          created_by,
          updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          ${c},
          COALESCE(NULLIF(target_assignee.person_name, ''), NULLIF(${m}, '')),
          target_assignee.user_id,
          ${o}::date,
          ${p},
          'belum',
          ${b.userId},
          ${b.userId}
        FROM v9.field_applications AS application
        CROSS JOIN target_assignee
        WHERE application.organization_id = ${b.organizationId}
          AND application.field_key = ${d}
          AND application.is_enabled = true
        RETURNING id, reference_no, organization_id, field_key, title, assignee_label,
          assigned_to_user_id, status, priority, due_date
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          inserted.organization_id,
          ${b.userId},
          'field_task.created_by_management',
          'field_task',
          inserted.id::text,
          jsonb_build_object(
            'reference_no', inserted.reference_no,
            'field_key', inserted.field_key,
            'title', inserted.title,
            'assignee_label', inserted.assignee_label,
            'assigned_to_user_id', inserted.assigned_to_user_id,
            'status', inserted.status,
            'priority', inserted.priority,
            'due_date', inserted.due_date
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `);if(1!==f.length)return{ok:!1,message:n?"Akun penanggung jawab tidak memiliki keanggotaan aktif pada organisasi ini.":"Bidang belum aktif untuk menerima tugas."};return l(d),{ok:!0,message:"Tugas berhasil disimpan."}}catch(a){return k("management-task-create",a)}}async function n(a,b){let c=await (0,f.H)("organization:tasks:write"),d=String(a??"").trim();if(!i(d))return{ok:!1,message:"Identitas tugas tidak valid."};if(!["belum","proses","selesai","dibatalkan"].includes(b))return{ok:!1,message:"Status tugas tidak dikenali."};try{let a=(0,e.y)(),f=(0,e._)(await a`
      WITH changed AS (
        UPDATE v9.field_tasks
        SET
          status = ${b},
          completed_at = CASE WHEN ${b} = 'selesai' THEN now() ELSE NULL END,
          updated_by = ${c.userId},
          updated_at = now()
        WHERE id = ${d}
          AND organization_id = ${c.organizationId}
          AND (
            (status = 'belum' AND ${b} IN ('proses', 'dibatalkan'))
            OR (status = 'proses' AND ${b} IN ('belum', 'selesai', 'dibatalkan'))
          )
        RETURNING id, organization_id, field_key, reference_no, title, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          changed.organization_id,
          ${c.userId},
          'field_task.status.' || changed.status,
          'field_task',
          changed.id::text,
          jsonb_build_object(
            'reference_no', changed.reference_no,
            'field_key', changed.field_key,
            'title', changed.title,
            'status', changed.status
          )
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id, changed.field_key
      FROM changed
      INNER JOIN audit ON true
    `);if(!f[0])return{ok:!1,message:"Status tidak berubah. Tugas mungkin sudah diproses oleh pengguna lain."};return l(f[0].field_key),{ok:!0,message:"Status tugas berhasil diperbarui."}}catch(a){return k("management-task-status",a)}}async function o(a,b,c,d){let g=await (0,f.H)("organization:tasks:write"),m=String(a??"").trim(),n=String(b??"").trim(),o=j(String(c??"")),p=String(d??"").trim();if(!i(m))return{ok:!1,message:"Identitas tugas tidak valid."};if(o.length>160||n&&!i(n)||!h(p))return{ok:!1,message:"Penanggung jawab atau tenggat tidak valid."};try{let a=(0,e.y)(),b=(0,e._)(await a`
      WITH target_assignee AS (
        SELECT
          account.id AS user_id,
          COALESCE(person.preferred_name, person.full_name) AS person_name,
          active_membership.id AS membership_id
        FROM (SELECT 1) AS seed
        LEFT JOIN v9.user_accounts AS account
          ON account.id = NULLIF(${n}, '')::uuid
          AND account.status = 'active'
        LEFT JOIN v9.people AS person
          ON person.id = account.person_id
          AND person.status = 'active'
        LEFT JOIN LATERAL (
          SELECT membership.id
          FROM v9.memberships AS membership
          WHERE membership.person_id = person.id
            AND membership.organization_id = ${g.organizationId}
            AND membership.status = 'active'
            AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          ORDER BY membership.created_at DESC
          LIMIT 1
        ) AS active_membership ON true
        WHERE NULLIF(${n}, '') IS NULL
          OR active_membership.id IS NOT NULL
      ),
      changed AS (
        UPDATE v9.field_tasks AS task
        SET
          assignee_label = COALESCE(
            NULLIF(target_assignee.person_name, ''),
            NULLIF(${o}, '')
          ),
          assigned_to_user_id = target_assignee.user_id,
          due_date = ${p}::date,
          updated_by = ${g.userId},
          updated_at = now()
        FROM target_assignee
        WHERE task.id = ${m}
          AND task.organization_id = ${g.organizationId}
          AND task.status IN ('belum', 'proses')
        RETURNING task.id, task.organization_id, task.field_key, task.reference_no, task.title,
          task.assignee_label, task.assigned_to_user_id, task.due_date, task.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          changed.organization_id,
          ${g.userId},
          'field_task.reassigned',
          'field_task',
          changed.id::text,
          jsonb_build_object(
            'reference_no', changed.reference_no,
            'field_key', changed.field_key,
            'title', changed.title,
            'assignee_label', changed.assignee_label,
            'assigned_to_user_id', changed.assigned_to_user_id,
            'due_date', changed.due_date,
            'status', changed.status
          )
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id, changed.field_key
      FROM changed
      INNER JOIN audit ON true
    `);if(!b[0])return{ok:!1,message:n?"Akun penanggung jawab tidak memiliki keanggotaan aktif, atau tugas sudah ditutup.":"Tugas tidak ditemukan atau sudah ditutup."};return l(b[0].field_key),{ok:!0,message:"Delegasi dan tenggat berhasil diperbarui."}}catch(a){return k("management-task-reassign",a)}}(0,a.i(13095).ensureServerEntryExports)([m,n,o]),(0,c.registerServerReference)(m,"4087be832eb0c966c2c1cab47b4d6c502641f5f3e5",null),(0,c.registerServerReference)(n,"60b6ae436e83884f829be85497e2f0341b6c7bf046",null),(0,c.registerServerReference)(o,"7880d33668ad4d3331c179c42daf0ce80080f6a6d1",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"4087be832eb0c966c2c1cab47b4d6c502641f5f3e5",0,m,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m,"60b6ae436e83884f829be85497e2f0341b6c7bf046",0,n,"7880d33668ad4d3331c179c42daf0ce80080f6a6d1",0,o],27309)}];

//# sourceMappingURL=_next-internal_server_app_app_%28area%29_pengurus_tugas_page_actions_1vt3e8c9vhxf8.js.map