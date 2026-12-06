module.exports=[88705,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(72288),h=a.i(70982),i=a.i(13095);let j=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;function k(a){(0,d.redirect)(`/app/pengurus/persetujuan?result=${a}`)}async function l(a){let b=await (0,f.H)();(0,g._)(b,"organization:tasks:write")||(0,d.redirect)("/app");let i=String(a.get("delegator_user_id")??b.userId).trim(),l=String(a.get("delegate_user_id")??"").trim(),m=String(a.get("reason")??"").trim(),n=String(a.get("valid_from")??"").trim(),o=String(a.get("valid_until")??"").trim(),p=a.getAll("powers").map(a=>String(a).trim()).filter(Boolean);j.test(i)&&j.test(l)&&i!==l||k("invalid"),(m.length<3||m.length>500)&&k("reason-required"),(!n||!o||new Date(o)<=new Date(n))&&k("invalid"),(!p.length||p.some(a=>!h.v.includes(a)))&&k("invalid");try{let a=(0,e.y)();(0,e._)(await a`
      WITH delegator AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.id = ${i}::uuid AND account.status = 'active'
      ),
      delegate AS (
        SELECT account.id
        FROM v9.user_accounts AS account
        WHERE account.id = ${l}::uuid AND account.status = 'active'
      ),
      inserted AS (
        INSERT INTO v9.approval_delegations (
          organization_id, delegator_user_id, delegate_user_id, powers,
          reason, valid_from, valid_until, created_by
        )
        SELECT ${b.organizationId}, delegator.id, delegate.id, ${p}::text[],
          ${m}, ${n}::timestamptz, ${o}::timestamptz, ${b.userId}
        FROM delegator, delegate
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${b.organizationId}, ${b.userId}, 'approval_delegation.created',
          'approval_delegation', inserted.id::text,
          jsonb_build_object(
            'delegator_user_id', ${i}::text, 'delegate_user_id', ${l}::text,
            'powers', to_jsonb(${p}::text[]), 'reason', ${m}::text,
            'valid_from', ${n}::text, 'valid_until', ${o}::text
          ))
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted JOIN audit ON true
    `).length||k("stale")}catch(a){console.warn("[approval-delegation] create failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),k("error")}(0,c.revalidatePath)("/app/pengurus/persetujuan"),(0,d.redirect)("/app/pengurus/persetujuan?result=delegation-created")}async function m(a){let b=await (0,f.H)();(0,g._)(b,"organization:tasks:write")||(0,d.redirect)("/app");let h=String(a.get("delegation_id")??"").trim(),i=String(a.get("reason")??"").trim();(!j.test(h)||i.length<3||i.length>500)&&k("reason-required");try{let a=(0,e.y)();(0,e._)(await a`
      WITH revoked AS (
        UPDATE v9.approval_delegations AS delegation
        SET revoked_at = now()
        WHERE delegation.id = ${h}::uuid
          AND delegation.organization_id = ${b.organizationId}
          AND delegation.revoked_at IS NULL
        RETURNING delegation.id
      ),
      audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${b.organizationId}, ${b.userId}, 'approval_delegation.revoked',
          'approval_delegation', revoked.id::text,
          jsonb_build_object('alasan', ${i}::text))
        FROM revoked
        RETURNING id
      )
      SELECT revoked.id::text AS id FROM revoked JOIN audit ON true
    `).length||k("stale")}catch(a){console.warn("[approval-delegation] revoke failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),k("error")}(0,c.revalidatePath)("/app/pengurus/persetujuan"),(0,d.redirect)("/app/pengurus/persetujuan?result=delegation-revoked")}(0,i.ensureServerEntryExports)([l,m]),(0,b.registerServerReference)(l,"40c7dd91dc6f6f2a495d4726f362f689bc4ee73f0c",null),(0,b.registerServerReference)(m,"40874a813481dd1c5e40572b96a12bab1c72b17cce",null),a.s(["i",0,l,"B",0,m])}];

//# sourceMappingURL=src_app_actions_approval-delegations_ts_089z6cmu9-14f._.js.map