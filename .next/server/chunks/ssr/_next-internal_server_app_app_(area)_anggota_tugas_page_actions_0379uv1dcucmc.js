module.exports=[71759,a=>{"use strict";var b=a.i(19789),c=a.i(37936),d=a.i(18558),e=a.i(61469),f=a.i(49529);async function g(a,b){let c=await (0,f.H)("member:self"),g=String(a??"").trim();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(g))return{ok:!1,message:"Identitas tugas tidak valid."};if(!["proses","selesai"].includes(b))return{ok:!1,message:"Status tugas tidak dikenali."};try{let a=(0,e.y)(),f=(0,e._)(await a`
      WITH changed AS (
        UPDATE v9.field_tasks
        SET
          status = ${b},
          completed_at = CASE WHEN ${b} = 'selesai' THEN now() ELSE NULL END,
          updated_by = ${c.userId},
          updated_at = now()
        WHERE id = ${g}
          AND organization_id = ${c.organizationId}
          AND assigned_to_user_id = ${c.userId}
          AND EXISTS (
            SELECT 1
            FROM v9.user_accounts AS account
            INNER JOIN v9.people AS person
              ON person.id = account.person_id
            INNER JOIN v9.memberships AS membership
              ON membership.person_id = person.id
            WHERE account.id = ${c.userId}
              AND account.status = 'active'
              AND person.status = 'active'
              AND membership.organization_id = ${c.organizationId}
              AND membership.status = 'active'
              AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
              AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          )
          AND (
            (status = 'belum' AND ${b} = 'proses')
            OR (status = 'proses' AND ${b} = 'selesai')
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
          'member_task.status.' || changed.status,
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
    `);if(!f[0])return{ok:!1,message:"Status tidak berubah. Tugas mungkin sudah ditutup atau tidak dialokasikan kepada akun Anda."};return(0,d.revalidatePath)("/app/anggota"),(0,d.revalidatePath)("/app/anggota/tugas"),(0,d.revalidatePath)("/app/pengurus/tugas"),(0,d.revalidatePath)(`/app/bidang/${f[0].field_key}/tugas`),{ok:!0,message:"proses"===b?"Tugas ditandai sedang dikerjakan.":"Tugas berhasil ditandai selesai."}}catch(a){return console.warn("[member-task-status] Update failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{ok:!1,message:"Status tugas belum dapat disimpan. Silakan coba kembali."}}}(0,a.i(13095).ensureServerEntryExports)([g]),(0,c.registerServerReference)(g,"6016428117dd643796044471b16323b07a9f91820a",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m,"6016428117dd643796044471b16323b07a9f91820a",0,g],71759)}];

//# sourceMappingURL=_next-internal_server_app_app_%28area%29_anggota_tugas_page_actions_0379uv1dcucmc.js.map