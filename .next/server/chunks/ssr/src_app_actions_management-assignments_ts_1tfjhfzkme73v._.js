module.exports=[67556,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(18558);a.i(70396);var e=a.i(73727),f=a.i(61469),g=a.i(49529),h=a.i(72288),i=a.i(70982),j=a.i(16988),k=a.i(13095);let l=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,m=/^\d{4}-\d{2}-\d{2}$/,n=new Set(["organization","unit","self"]);function o(a){(0,e.redirect)(`/app/pengurus/struktur?result=${a}`)}async function p(a){let b=await (0,g.H)();(0,h._)(b,"organization:tasks:write")||(0,e.redirect)("/app");let c=String(a.get("user_id")??"").trim(),j=String(a.get("role_key")??"").trim(),k=String(a.get("scope_kind")??"").trim(),p=String(a.get("scope_unit_id")??"").trim(),q=String(a.get("valid_from")??"").trim(),r=String(a.get("valid_until")??"").trim(),s=String(a.get("sk_nomor")??"").trim(),t=String(a.get("sk_tanggal")??"").trim(),u=String(a.get("catatan")??"").trim();l.test(c)&&i.J.includes(j)||o("invalid"),n.has(k)||o("invalid"),"unit"!==k||l.test(p)||o("invalid"),m.test(q)&&(!r||m.test(r))||o("invalid"),r&&r<q&&o("invalid"),(s.length<3||s.length>100||!m.test(t))&&o("sk-required"),u.length>1e3&&o("invalid");try{let a=(0,f.y)();(0,f._)(await a`
      WITH target AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.id = ${c}::uuid
          AND account.status = 'active'
          AND NOT EXISTS (
            SELECT 1 FROM v9.role_assignments AS existing
            WHERE existing.user_id = account.id
              AND existing.organization_id = ${b.organizationId}
              AND existing.role_key = ${j}
              AND existing.is_active = true
              AND existing.scope_kind = ${k}
              AND existing.scope_unit_id IS NOT DISTINCT FROM NULLIF(${p}, '')::uuid
          )
      ),
      inserted AS (
        INSERT INTO v9.role_assignments (
          organization_id, user_id, role_key, scope_kind, scope_unit_id,
          conditions, is_active, valid_from, valid_until
        )
        SELECT
          ${b.organizationId}, target.id, ${j}, ${k},
          CASE WHEN ${k} = 'unit' THEN NULLIF(${p}, '')::uuid ELSE NULL END,
          jsonb_build_object(
            'sk_nomor', ${s}::text,
            'sk_tanggal', ${t}::text,
            'catatan', NULLIF(${u}, '')
          )),
          true, ${q}::date, NULLIF(${r}, '')::date
        FROM target
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${b.organizationId}, ${b.userId}, 'role_assignment.created',
          'role_assignment', inserted.id::text,
          jsonb_build_object(
            'user_id', ${c}::text, 'role_key', ${j}::text, 'scope_kind', ${k}::text,
            'scope_unit_id', NULLIF(${p}, ''),
            'valid_from', ${q}::text, 'valid_until', NULLIF(${r}, ''),
            'sk_nomor', ${s}::text, 'sk_tanggal', ${t}::text, 'catatan', NULLIF(${u}, '')
          ))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
    `).length||o("stale")}catch(a){console.warn("[role-assignment] create failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),o("error")}(0,d.revalidatePath)("/app/pengurus/struktur"),(0,e.redirect)("/app/pengurus/struktur?result=assignment-created")}async function q(a){let b=await (0,g.H)();(0,h._)(b,"organization:tasks:write")||(0,e.redirect)("/app");let c=String(a.get("assignment_id")??"").trim(),i=String(a.get("catatan")??"").trim();(!l.test(c)||i.length<3||i.length>1e3)&&o("invalid");try{let a=(0,f.y)();(0,f._)(await a`
      WITH ended AS (
        UPDATE v9.role_assignments AS assignment
        SET is_active = false,
            valid_until = LEAST(COALESCE(assignment.valid_until, current_date), current_date),
            conditions = assignment.conditions || jsonb_build_object('alasan_berakhir', ${i}::text))
        WHERE assignment.id = ${c}::uuid
          AND assignment.organization_id = ${b.organizationId}
          AND assignment.is_active = true
        RETURNING assignment.id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${b.organizationId}, ${b.userId}, 'role_assignment.ended',
          'role_assignment', ended.id::text,
          jsonb_build_object('alasan_berakhir', ${i}::text))
        FROM ended
        RETURNING id
      )
      SELECT ended.id::text AS id FROM ended JOIN audit ON true
    `).length||o("stale")}catch(a){console.warn("[role-assignment] end failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),o("error")}(0,d.revalidatePath)("/app/pengurus/struktur"),(0,e.redirect)("/app/pengurus/struktur?result=assignment-ended")}function r(a){(0,e.redirect)(`/app/pengurus/penugasan?result=${a}`)}async function s(a){let b=await (0,g.H)();(0,h._)(b,"organization:tasks:write")||(0,e.redirect)("/app");let k=String(a.get("nama")??"").trim().replace(/\s+/g," "),o=String(a.get("email")??"").trim().toLowerCase(),p=String(a.get("telepon")??"").trim(),q=String(a.get("role_key")??"").trim(),s=String(a.get("scope_kind")??"").trim(),t=String(a.get("scope_unit_id")??"").trim(),u=String(a.get("valid_from")??"").trim(),v=String(a.get("valid_until")??"").trim(),w=String(a.get("sk_nomor")??"").trim(),x=String(a.get("sk_tanggal")??"").trim(),y=String(a.get("catatan")??"").trim();(k.length<3||k.length>160)&&r("invalid"),(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(o)||o.length>254)&&r("invalid"),p&&!/^[0-9+\-\s()]{8,20}$/.test(p)&&r("invalid"),i.J.includes(q)||r("invalid"),n.has(s)||r("invalid"),"unit"!==s||l.test(t)||r("invalid"),m.test(u)&&(!v||m.test(v))||r("invalid"),v&&v<u&&r("invalid"),(w.length<3||w.length>100||!m.test(x))&&r("sk-required"),y.length>1e3&&r("invalid");let z=(0,c.randomBytes)(32).toString("hex"),A=(0,c.createHash)("sha256").update(z).digest("hex");try{let a=(0,f.y)(),c=await a`
      WITH target_org AS (
        SELECT id FROM v9.organizations
        WHERE id = ${b.organizationId}::uuid AND status = 'active'
      ), matched AS (
        SELECT person.id
        FROM v9.people AS person
        WHERE (person.email IS NOT NULL AND lower(person.email) = lower(${o}))
           OR (${p} <> '' AND person.phone = ${p} AND lower(person.full_name) = lower(${k}))
        ORDER BY CASE WHEN person.email IS NOT NULL AND lower(person.email) = lower(${o}) THEN 0 ELSE 1 END,
          person.created_at DESC
        LIMIT 1
      ), ensured_person AS (
        INSERT INTO v9.people (full_name, phone, email, email_verified_at, status)
        SELECT ${k}, NULLIF(${p}, ''), lower(btrim(${o})), now(), 'active'
        FROM target_org
        WHERE NOT EXISTS (SELECT 1 FROM matched)
        RETURNING id
      ), resolved_person AS (
        SELECT id FROM matched
        UNION ALL
        SELECT id FROM ensured_person
      ), refreshed_email AS (
        UPDATE v9.people AS person
        SET email = lower(btrim(${o})),
            email_verified_at = now(),
            updated_at = now()
        FROM resolved_person
        WHERE person.id = resolved_person.id
          AND (person.email IS DISTINCT FROM lower(btrim(${o})) OR person.email_verified_at IS NULL)
        RETURNING person.id
      ), ensured_membership AS (
        INSERT INTO v9.memberships (organization_id, person_id, status, valid_from)
        SELECT target_org.id, resolved_person.id, 'active', ${u}::date
        FROM resolved_person CROSS JOIN target_org
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.memberships
          WHERE person_id = resolved_person.id AND organization_id = target_org.id
        )
        RETURNING id, organization_id, person_id
      ), membership AS (
        SELECT id, organization_id, person_id FROM ensured_membership
        UNION ALL
        SELECT membership.id, membership.organization_id, membership.person_id
        FROM v9.memberships AS membership
        JOIN resolved_person ON membership.person_id = resolved_person.id
        CROSS JOIN target_org
        WHERE membership.organization_id = target_org.id
      ), activated_membership AS (
        UPDATE v9.memberships AS m
        SET status = 'active',
            valid_from = COALESCE(m.valid_from, ${u}::date),
            updated_at = now()
        FROM membership
        WHERE m.id = membership.id
          AND (m.status IS DISTINCT FROM 'active' OR m.valid_from IS NULL)
        RETURNING m.id
      ), existing_account AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.status = 'active'
          AND (
            account.person_id IN (SELECT id FROM resolved_person)
            OR lower(account.email) = lower(${o})
          )
        LIMIT 1
      ), revoked AS (
        UPDATE v9.member_portal_invitations SET revoked_at = now()
        WHERE membership_id IN (SELECT id FROM membership)
          AND consumed_at IS NULL AND revoked_at IS NULL
        RETURNING id
      ), direct_assignment AS (
        INSERT INTO v9.role_assignments (
          organization_id, user_id, role_key, scope_kind, scope_unit_id,
          conditions, is_active, valid_from, valid_until
        )
        SELECT
          membership.organization_id, existing_account.id, ${q}, ${s},
          CASE WHEN ${s} = 'unit' THEN NULLIF(${t}, '')::uuid ELSE NULL END,
          jsonb_build_object(
            'sk_nomor', ${w}::text, 'sk_tanggal', ${x}::text,
            'catatan', NULLIF(${y}, ''), 'appointed_via', 'officer_direct'
          )),
          true, ${u}::date, NULLIF(${v}, '')::date
        FROM membership CROSS JOIN existing_account
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.role_assignments AS existing
          WHERE existing.user_id = existing_account.id
            AND existing.organization_id = membership.organization_id
            AND existing.role_key = ${q}
            AND existing.is_active = true
            AND existing.scope_kind = ${s}
            AND existing.scope_unit_id IS NOT DISTINCT FROM
              CASE WHEN ${s} = 'unit' THEN NULLIF(${t}, '')::uuid ELSE NULL END
        )
        RETURNING id
      ), invitation AS (
        INSERT INTO v9.member_portal_invitations (
          organization_id, membership_id, email, token_hash, created_by, delivery_method, pending_assignment
        )
        SELECT
          membership.organization_id, membership.id, lower(btrim(${o})), ${A}, ${b.userId}, 'email',
          jsonb_build_object(
            'role_key', ${q}::text, 'scope_kind', ${s}::text,
            'scope_unit_id', NULLIF(${t}, ''),
            'valid_from', ${u}::text, 'valid_until', NULLIF(${v}, ''),
            'sk_nomor', ${w}::text, 'sk_tanggal', ${x}::text, 'catatan', NULLIF(${y}, '')
          ))
        FROM membership
        WHERE NOT EXISTS (SELECT 1 FROM existing_account)
          AND (SELECT count(*) FROM revoked) >= 0
        RETURNING id
      ), audit_direct AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT membership.organization_id, ${b.userId}, 'role_assignment.created', 'role_assignment',
          direct_assignment.id::text,
          jsonb_build_object(
            'user_id', existing_account.id, 'person_id', membership.person_id,
            'email', lower(btrim(${o})), 'role_key', ${q}::text, 'scope_kind', ${s}::text,
            'scope_unit_id', NULLIF(${t}, ''), 'valid_from', ${u}::text,
            'valid_until', NULLIF(${v}, ''), 'sk_nomor', ${w}::text,
            'sk_tanggal', ${x}::text, 'catatan', NULLIF(${y}, ''),
            'appointed_via', 'officer_direct'
          ))
        FROM direct_assignment
        CROSS JOIN membership CROSS JOIN existing_account
        RETURNING id
      ), audit_invited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT membership.organization_id, ${b.userId}, 'officer.appointment_initiated', 'membership',
          membership.id::text,
          jsonb_build_object(
            'person_id', membership.person_id, 'email', lower(btrim(${o})),
            'role_key', ${q}::text, 'scope_kind', ${s}::text, 'scope_unit_id', NULLIF(${t}, ''),
            'valid_from', ${u}::text, 'valid_until', NULLIF(${v}, ''),
            'sk_nomor', ${w}::text, 'sk_tanggal', ${x}::text, 'catatan', NULLIF(${y}, ''),
            'appointed_via', 'officer_invitation'
          ))
        FROM invitation CROSS JOIN membership
        RETURNING id
      )
      SELECT 'assigned' AS kind, direct_assignment.id::text AS id FROM direct_assignment
      UNION ALL
      SELECT 'invited' AS kind, invitation.id::text AS id FROM invitation
    `,g=(0,f._)(c);g.length||r("stale"),"assigned"===g[0].kind&&((0,d.revalidatePath)("/app/pengurus/penugasan"),(0,e.redirect)("/app/pengurus/penugasan?result=officer-assigned"));let h=!1;try{h=await (0,j.H)(o,z)}catch{h=!1,console.warn("[officer-appointment] mail not configured or send threw"),r("officer-mail-unconfigured")}h||(await a`
        WITH revoked AS (
          UPDATE v9.member_portal_invitations SET revoked_at = now()
          WHERE token_hash = ${A} AND organization_id = ${b.organizationId}
            AND consumed_at IS NULL AND revoked_at IS NULL RETURNING id
        ), audit AS (
          INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
          SELECT organization_id,${b.userId},'member.portal.email_failed','member_invitation',id::text,
            jsonb_build_object('smtp_accepted',false)) FROM revoked RETURNING id
        ) SELECT id FROM audit
      `,r("officer-email-failed"));let i=await a`
      WITH delivered AS (
        UPDATE v9.member_portal_invitations SET smtp_accepted_at = now()
        WHERE token_hash = ${A} AND organization_id = ${b.organizationId}
          AND delivery_method = 'email' AND revoked_at IS NULL AND consumed_at IS NULL AND expires_at > now()
        RETURNING id
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${b.userId},'member.portal.email_accepted','member_invitation',id::text,
          jsonb_build_object('smtp_accepted',true)) FROM delivered RETURNING id
      ) SELECT id FROM audit
    `;(0,f._)(i).length||r("officer-email-failed"),(0,d.revalidatePath)("/app/pengurus/penugasan"),(0,e.redirect)("/app/pengurus/penugasan?result=officer-invited")}catch(a){if(a&&"object"==typeof a&&"digest"in a)throw a;console.warn("[officer-appointment] create failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),r("error")}}async function t(a){let b=await (0,g.H)();(0,h._)(b,"organization:tasks:write")||(0,e.redirect)("/app");let c=String(a.get("membership_id")??"").trim(),i=String(a.get("position_public")??"").trim();l.test(c)&&("true"===i||"false"===i)||o("invalid");let j="true"===i;try{let a=(0,f.y)(),g=await a`
      WITH updated AS (
        UPDATE v9.memberships AS membership
        SET position_public = ${j},
            updated_at = now()
        WHERE membership.id = ${c}::uuid
          AND membership.organization_id = ${b.organizationId}::uuid
          AND membership.status = 'active'
          AND membership.position_title IS NOT NULL
        RETURNING membership.id, membership.organization_id, membership.person_id, membership.position_title
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${b.userId},
          CASE WHEN ${j} THEN 'officer.position_published' ELSE 'officer.position_withdrawn' END,
          'membership', id::text,
          jsonb_build_object('position_public', ${j}::boolean, 'position_title', position_title::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated JOIN audit ON true
    `;(0,f._)(g).length||o("stale"),(0,d.revalidatePath)("/app/pengurus/struktur"),(0,d.revalidatePath)("/profil"),(0,e.redirect)(`/app/pengurus/struktur?result=${j?"position-published":"position-withdrawn"}`)}catch(a){if(a&&"object"==typeof a&&"digest"in a)throw a;console.warn("[officer-publication] update failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),o("error")}}(0,k.ensureServerEntryExports)([p,q,s,t]),(0,b.registerServerReference)(p,"4096171327336e7b599ab9a5b9187967e53ffc3a0d",null),(0,b.registerServerReference)(q,"400b7a0de8f407430a6a26473bc5f4f66ac4677769",null),(0,b.registerServerReference)(s,"40dd6cbf809f90f5291ff959b206a6895dc23338d6",null),(0,b.registerServerReference)(t,"404f325b0f7b713e1ab2f23b39b84b88bc80e7d5fa",null),a.s(["k",0,s,"H",0,p,"I",0,q,"t",0,t])}];

//# sourceMappingURL=src_app_actions_management-assignments_ts_1tfjhfzkme73v._.js.map