module.exports=[74266,a=>{"use strict";var b=a.i(37936),c=a.i(18558),d=a.i(61469),e=a.i(49529);async function f(a){let b=await (0,e.H)("member:self"),f=String(a??"").trim();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(f))return{ok:!1,message:"Identitas pelatihan tidak valid."};try{let a=(0,d.y)(),e=(0,d._)(await a`
      WITH member AS (
        SELECT
          membership.id,
          person.full_name
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
        INNER JOIN v9.memberships AS membership
          ON membership.person_id = person.id
          AND membership.organization_id = ${b.organizationId}
        WHERE account.id = ${b.userId}
          AND account.status = 'active'
          AND person.status = 'active'
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
        ORDER BY membership.created_at DESC
        LIMIT 1
      ),
      target AS (
        SELECT
          session.id,
          session.organization_id,
          session.field_key,
          session.max_participants,
          session.registered_count,
          member.id AS membership_id,
          member.full_name AS participant_name,
          (
            session.max_participants IS NULL
            OR session.registered_count < session.max_participants
          ) AS has_slot
        FROM v9.training_sessions AS session
        CROSS JOIN member
        WHERE session.id = ${f}
          AND session.organization_id = ${b.organizationId}
          AND session.field_key = 'pelatihan'
          AND session.status = 'registration_open'
          AND session.session_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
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
      inserted AS (
        INSERT INTO v9.training_enrollments (
          organization_id,
          field_key,
          session_id,
          membership_id,
          participant_name,
          registration_status,
          attendance_status,
          recorded_by
        )
        SELECT
          target.organization_id,
          target.field_key,
          target.id,
          target.membership_id,
          target.participant_name,
          CASE WHEN target.has_slot THEN 'registered' ELSE 'waitlisted' END,
          'not_marked',
          ${b.userId}
        FROM target
        INNER JOIN capacity_update ON capacity_update.id = target.id
        RETURNING id, organization_id, field_key, session_id, membership_id,
          participant_name, registration_status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          inserted.organization_id,
          ${b.userId},
          'training_enrollment.created_by_member',
          'training_enrollment',
          inserted.id::text,
          jsonb_build_object(
            'field_key', inserted.field_key,
            'session_id', inserted.session_id,
            'membership_id', inserted.membership_id,
            'participant_name', inserted.participant_name,
            'registration_status', inserted.registration_status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.registration_status
      FROM inserted
      INNER JOIN audit ON true
    `)[0];if(!e)return{ok:!1,message:"Pendaftaran tidak tersedia. Pastikan keanggotaan aktif dan jadwal masih membuka pendaftaran."};return(0,c.revalidatePath)("/app/anggota"),(0,c.revalidatePath)("/app/anggota/agenda"),"registered"===e.registration_status?{ok:!0,status:"registered",message:"Pendaftaran Anda berhasil dicatat."}:{ok:!0,status:"waitlisted",message:"Kuota utama telah penuh. Nama Anda masuk daftar tunggu."}}catch(b){let a=b instanceof Error?b.message.toLowerCase():"";if(console.warn("[member-training-enrollment] Registration failed",b instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(b.name)?b.name:"UnknownError"),a.includes("training_enrollments_member_session_uq"))return{ok:!1,message:"Anda sudah terdaftar pada pelatihan ini."};return{ok:!1,message:"Pendaftaran belum dapat disimpan. Periksa koneksi lalu coba kembali."}}}(0,a.i(13095).ensureServerEntryExports)([f]),(0,b.registerServerReference)(f,"40fb2ec6825d669ecfb37a0e0694380a9fa3dbfc89",null),a.s(["f",0,f])}];

//# sourceMappingURL=src_app_actions_member-training_ts_1g2urhnb5ld9m._.js.map