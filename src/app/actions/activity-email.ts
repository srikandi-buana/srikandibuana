'use server';
import {requireIdentity} from '@/lib/session';
import {getV9Sql} from '@/lib/db';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {rowsFromResult} from '@/lib/db';
export async function saveActivityEmailPreference(form:FormData) {
 const identity=await requireIdentity(); const sql=getV9Sql();
 await sql`INSERT INTO v9.activity_email_preferences(organization_id,user_id,enabled,assigned,status,agenda,reminder)
 VALUES(${identity.organizationId},${identity.userId},${form.get('enabled')==='on'},${form.get('assigned')==='on'},${form.get('status')==='on'},${form.get('agenda')==='on'},${form.get('reminder')==='on'})
 ON CONFLICT(organization_id,user_id) DO UPDATE SET enabled=EXCLUDED.enabled,assigned=EXCLUDED.assigned,status=EXCLUDED.status,agenda=EXCLUDED.agenda,reminder=EXCLUDED.reminder`;
 revalidatePath('/app/preferensi-email');
 redirect('/app/preferensi-email?result=saved');
}
export async function addMeetingEmailRecipient(form:FormData) {
 const identity=await requireIdentity('secretariat:meetings:write');
 const id=String(form.get('meeting_id')||'');const email=String(form.get('email')||'').trim().toLowerCase();
 if(!/^[a-f0-9-]{36}$/i.test(id) || email.length>254) return;
 const sql=getV9Sql();
 const result=await sql`WITH added AS (
 INSERT INTO v9.meeting_email_recipients(organization_id,meeting_id,user_id)
 SELECT m.organization_id,m.id,u.id FROM v9.secretariat_meetings m CROSS JOIN v9.user_accounts u
 WHERE m.id=${id}::uuid AND m.organization_id=${identity.organizationId} AND m.status='scheduled'
 AND u.email=${email} AND u.status='active' AND u.email_verified_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM v9.memberships ms JOIN v9.people p ON p.id=ms.person_id AND p.status='active'
 WHERE ms.person_id=u.person_id AND ms.organization_id=m.organization_id AND ms.status='active'
 AND (ms.valid_from IS NULL OR ms.valid_from<=(now() AT TIME ZONE 'Asia/Jakarta')::date) AND (ms.valid_until IS NULL OR ms.valid_until>=(now() AT TIME ZONE 'Asia/Jakarta')::date))
 ON CONFLICT DO NOTHING RETURNING *
 ) INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
 SELECT organization_id,${identity.userId},'meeting.email_recipient.add','meeting',meeting_id::text FROM added RETURNING id`;
 revalidatePath('/app/sekretariat/rapat');
 redirect('/app/sekretariat/rapat?result='+ (rowsFromResult(result).length?'email_queued':'email_unchanged'));
}
export async function removeMeetingEmailRecipient(form:FormData) {
 const identity=await requireIdentity('secretariat:meetings:write');
 const id=String(form.get('meeting_id')||'');const email=String(form.get('email')||'').trim().toLowerCase();
 if(!/^[a-f0-9-]{36}$/i.test(id)||email.length>254)return;
 const sql=getV9Sql();
 await sql`WITH removed AS (
 DELETE FROM v9.meeting_email_recipients r USING v9.secretariat_meetings m,v9.user_accounts u
 WHERE r.meeting_id=m.id AND r.organization_id=m.organization_id AND r.user_id=u.id
 AND m.id=${id}::uuid AND m.organization_id=${identity.organizationId} AND u.email=${email}
 RETURNING r.organization_id,r.meeting_id
 ) INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id)
 SELECT organization_id,${identity.userId},'meeting.email_recipient.remove','meeting',meeting_id::text FROM removed`;
 revalidatePath('/app/sekretariat/rapat');
 redirect('/app/sekretariat/rapat?result=email_removed');
}
