module.exports=[5705,a=>{"use strict";var b=a.i(37936),c=a.i(49529),d=a.i(61469),e=a.i(18558);a.i(70396);var f=a.i(73727);async function g(a){let b=await (0,c.H)(),f=(0,d.y)();await f`INSERT INTO v9.activity_email_preferences(organization_id,user_id,enabled,assigned,status,agenda,reminder)
 VALUES(${b.organizationId},${b.userId},${"on"===a.get("enabled")},${"on"===a.get("assigned")},${"on"===a.get("status")},${"on"===a.get("agenda")},${"on"===a.get("reminder")})
 ON CONFLICT(organization_id,user_id) DO UPDATE SET enabled=EXCLUDED.enabled,assigned=EXCLUDED.assigned,status=EXCLUDED.status,agenda=EXCLUDED.agenda,reminder=EXCLUDED.reminder`,(0,e.revalidatePath)("/app/preferensi-email")}async function h(a){let b=await (0,c.H)("secretariat:meetings:write"),g=String(a.get("meeting_id")||""),h=String(a.get("email")||"").trim().toLowerCase();if(!/^[a-f0-9-]{36}$/i.test(g)||h.length>254)return;let i=(0,d.y)(),j=await i`WITH added AS (
 INSERT INTO v9.meeting_email_recipients(organization_id,meeting_id,user_id)
 SELECT m.organization_id,m.id,u.id FROM v9.secretariat_meetings m CROSS JOIN v9.user_accounts u
 WHERE m.id=${g}::uuid AND m.organization_id=${b.organizationId} AND m.status='scheduled'
 AND u.email=${h} AND u.status='active' AND u.email_verified_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM v9.memberships ms JOIN v9.people p ON p.id=ms.person_id AND p.status='active'
 WHERE ms.person_id=u.person_id AND ms.organization_id=m.organization_id AND ms.status='active'
 AND (ms.valid_from IS NULL OR ms.valid_from<=(now() AT TIME ZONE 'Asia/Jakarta')::date) AND (ms.valid_until IS NULL OR ms.valid_until>=(now() AT TIME ZONE 'Asia/Jakarta')::date))
 ON CONFLICT DO NOTHING RETURNING *
 ) INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
 SELECT organization_id,${b.userId},'meeting.email_recipient.add','meeting',meeting_id::text FROM added RETURNING id`;(0,e.revalidatePath)("/app/sekretariat/rapat"),(0,f.redirect)("/app/sekretariat/rapat?result="+((0,d._)(j).length?"email_queued":"email_unchanged"))}async function i(a){let b=await (0,c.H)("secretariat:meetings:write"),f=String(a.get("meeting_id")||""),g=String(a.get("email")||"").trim().toLowerCase();if(!/^[a-f0-9-]{36}$/i.test(f)||g.length>254)return;let h=(0,d.y)();await h`WITH removed AS (
 DELETE FROM v9.meeting_email_recipients r USING v9.secretariat_meetings m,v9.user_accounts u
 WHERE r.meeting_id=m.id AND r.organization_id=m.organization_id AND r.user_id=u.id
 AND m.id=${f}::uuid AND m.organization_id=${b.organizationId} AND u.email=${g}
 RETURNING r.organization_id,r.meeting_id
 ) INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
 SELECT organization_id,${b.userId},'meeting.email_recipient.remove','meeting',meeting_id::text FROM removed`,(0,e.revalidatePath)("/app/sekretariat/rapat")}(0,a.i(13095).ensureServerEntryExports)([g,h,i]),(0,b.registerServerReference)(g,"409561bd1c097a717376ded0c702766f88e17661da",null),(0,b.registerServerReference)(h,"407e169c8524844977f987b093842ac71165208fee",null),(0,b.registerServerReference)(i,"40f002a9946eb89a3d97478bc4c93424b8c0a31d24",null),a.s(["h",0,h,"s",0,i,"Q",0,g])}];

//# sourceMappingURL=src_app_actions_activity-email_ts_1vd6astuhcvvt._.js.map