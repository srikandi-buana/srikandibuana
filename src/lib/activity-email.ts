import 'server-only';
import nodemailer from 'nodemailer';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {memberMailConfiguration} from '@/lib/member-activation-email';
import {normalizeActivityEmailSettings, type ActivityEmailSettings} from '@/lib/activity-email-settings';
import {activityEmailMessage} from '@/lib/activity-email-template';

export async function processActivityEmails() {
 const config=memberMailConfiguration(); // fail closed before claiming work
 const sql=getV9Sql();
 // One reminder per date + recipient + source + due date. No unbounded overdue spam.
 await sql`INSERT INTO v9.activity_email_outbox(organization_id,user_id,source_type,source_id,kind,dedupe_key)
 SELECT t.organization_id,t.assigned_to_user_id,'task',t.id,'reminder', 'task:'||t.id||':'||t.assigned_to_user_id||':'||t.due_date||':'||(now() AT TIME ZONE 'Asia/Jakarta')::date
 FROM v9.field_tasks t LEFT JOIN v9.activity_email_settings es ON es.organization_id=t.organization_id WHERE t.assigned_to_user_id IS NOT NULL AND t.status IN ('belum','proses')
 AND COALESCE((es.settings->>'enabled')::boolean,true) AND COALESCE((es.settings->>'reminder')::boolean,true)
 AND extract(hour FROM now() AT TIME ZONE 'Asia/Jakarta')>=COALESCE((es.settings->>'reminder_hour')::integer,8)
 AND ((t.due_date=(now() AT TIME ZONE 'Asia/Jakarta')::date AND COALESCE((es.settings->>'day_of')::boolean,true))
 OR (t.due_date=(now() AT TIME ZONE 'Asia/Jakarta')::date+1 AND COALESCE((es.settings->>'day_before')::boolean,true)))
 UNION ALL
 SELECT m.organization_id,r.user_id,'meeting',m.id,'reminder','meeting:'||m.id||':'||r.user_id||':'||m.meeting_date||':'||(now() AT TIME ZONE 'Asia/Jakarta')::date
 FROM v9.secretariat_meetings m LEFT JOIN v9.activity_email_settings es ON es.organization_id=m.organization_id JOIN v9.meeting_email_recipients r ON r.meeting_id=m.id AND r.organization_id=m.organization_id
 WHERE m.status='scheduled' AND COALESCE((es.settings->>'enabled')::boolean,true) AND COALESCE((es.settings->>'reminder')::boolean,true)
 AND extract(hour FROM now() AT TIME ZONE 'Asia/Jakarta')>=COALESCE((es.settings->>'reminder_hour')::integer,8)
 AND ((m.meeting_date=(now() AT TIME ZONE 'Asia/Jakarta')::date AND COALESCE((es.settings->>'day_of')::boolean,true))
 OR (m.meeting_date=(now() AT TIME ZONE 'Asia/Jakarta')::date+1 AND COALESCE((es.settings->>'day_before')::boolean,true)))
 ON CONFLICT(dedupe_key) DO NOTHING`;
 const batch=rowsFromResult<{id:string; attempts:number}>(await sql`WITH candidates AS (
 SELECT id FROM v9.activity_email_outbox q WHERE COALESCE((SELECT (es.settings->>'enabled')::boolean FROM v9.activity_email_settings es WHERE es.organization_id=q.organization_id),true) AND ((state='pending' AND available_at<=now()) OR (state='sending' AND lease_until<now())) AND attempts<5
 AND (kind<>'reminder' OR extract(hour FROM now() AT TIME ZONE 'Asia/Jakarta')>=COALESCE((SELECT (es.settings->>'reminder_hour')::integer FROM v9.activity_email_settings es WHERE es.organization_id=q.organization_id),8))
 ORDER BY created_at LIMIT 5 FOR UPDATE SKIP LOCKED
 ) UPDATE v9.activity_email_outbox q SET state='sending',attempts=q.attempts+1,lease_until=now()+interval '10 minutes'
 FROM candidates c WHERE q.id=c.id RETURNING q.id::text,q.attempts`);
 let accepted=0,skipped=0;
 for(const job of batch) {
  try {
   // Re-read current ownership, membership, verified email, preference and source. No stale recipient snapshot.
   const row=rowsFromResult<{email:string;source_type:string;kind:string;title:string;reference:string;status:string;date:string|null;location:string|null;settings:ActivityEmailSettings|null}>(await sql`
   SELECT es.settings,u.email,q.source_type,q.kind,COALESCE(t.title,m.title) AS title,COALESCE(t.reference_no,m.reference_no) AS reference,
    COALESCE(t.status,m.status) AS status,to_char(COALESCE(t.due_date,m.meeting_date),'YYYY-MM-DD') AS date,
    concat_ws(' · ',m.location,m.time_label) AS location
   FROM v9.activity_email_outbox q JOIN v9.user_accounts u ON u.id=q.user_id AND u.status='active' AND u.email_verified_at IS NOT NULL
   JOIN v9.people p ON p.id=u.person_id AND p.status='active'
   JOIN v9.organizations o ON o.id=q.organization_id AND o.status='active'
   LEFT JOIN v9.activity_email_settings es ON es.organization_id=q.organization_id
   LEFT JOIN v9.activity_email_preferences pref ON pref.user_id=u.id AND pref.organization_id=q.organization_id
   LEFT JOIN v9.field_tasks t ON q.source_type='task' AND t.id=q.source_id AND t.organization_id=q.organization_id AND t.assigned_to_user_id=q.user_id
   LEFT JOIN v9.secretariat_meetings m ON q.source_type='meeting' AND m.id=q.source_id AND m.organization_id=q.organization_id
    AND EXISTS(SELECT 1 FROM v9.meeting_email_recipients r WHERE r.meeting_id=m.id AND r.organization_id=m.organization_id AND r.user_id=u.id)
   WHERE q.id=${job.id}::uuid AND COALESCE(pref.enabled,true)
   AND COALESCE((es.settings->>'enabled')::boolean,true) AND COALESCE((es.settings->>q.kind)::boolean,true)
   AND CASE q.kind WHEN 'assigned' THEN COALESCE(pref.assigned,true) WHEN 'status' THEN COALESCE(pref.status,true)
     WHEN 'agenda' THEN COALESCE(pref.agenda,true) ELSE COALESCE(pref.reminder,true) END
   AND (q.kind<>'reminder' OR (extract(hour FROM now() AT TIME ZONE 'Asia/Jakarta')>=COALESCE((es.settings->>'reminder_hour')::integer,8)
     AND ((COALESCE(t.due_date,m.meeting_date)=(now() AT TIME ZONE 'Asia/Jakarta')::date AND COALESCE((es.settings->>'day_of')::boolean,true))
       OR (COALESCE(t.due_date,m.meeting_date)=(now() AT TIME ZONE 'Asia/Jakarta')::date+1 AND COALESCE((es.settings->>'day_before')::boolean,true)))))
   AND EXISTS(SELECT 1 FROM v9.memberships ms WHERE ms.person_id=u.person_id AND ms.organization_id=q.organization_id AND ms.status='active'
     AND (ms.valid_from IS NULL OR ms.valid_from<=(now() AT TIME ZONE 'Asia/Jakarta')::date) AND (ms.valid_until IS NULL OR ms.valid_until>=(now() AT TIME ZONE 'Asia/Jakarta')::date))
   AND (t.id IS NOT NULL OR m.id IS NOT NULL)
   AND (q.kind<>'reminder' OR (t.status IN ('belum','proses') AND t.due_date BETWEEN (now() AT TIME ZONE 'Asia/Jakarta')::date AND (now() AT TIME ZONE 'Asia/Jakarta')::date+1)
    OR (m.status='scheduled' AND m.meeting_date BETWEEN (now() AT TIME ZONE 'Asia/Jakarta')::date AND (now() AT TIME ZONE 'Asia/Jakarta')::date+1))
   AND (q.kind<>'assigned' OR t.status IN ('belum','proses'))
   AND (q.kind<>'agenda' OR m.status='scheduled') LIMIT 1`)[0];
   if(!row) {await sql`UPDATE v9.activity_email_outbox SET state='skipped',lease_until=NULL WHERE id=${job.id}::uuid`;skipped++;continue;}
   const transport=nodemailer.createTransport({host:'smtp.gmail.com',port:config.port,secure:config.port===465,requireTLS:true,tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},auth:{user:config.user,pass:config.password},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,logger:false,debug:false});
   let ok=false;
   const settings=normalizeActivityEmailSettings(row.settings);
   try {
    const result=await transport.sendMail({...activityEmailMessage({...row,settings,origin:config.origin}),to:row.email,from:{name:settings.sender_name,address:config.user},messageId:`<activity-${job.id}@${new URL(config.origin).hostname}>`});
    ok=result.accepted.some(a=>a.toLowerCase()===row.email.toLowerCase()) && !result.rejected.length;
   } finally {transport.close();}
   if(!ok) throw new Error('SMTP not accepted');
   await sql`UPDATE v9.activity_email_outbox SET state='accepted',accepted_at=now(),lease_until=NULL WHERE id=${job.id}::uuid`;
   accepted++;
  } catch {
   // Ambiguous SMTP acceptance can cause duplicates on retry; stable Message-ID is best effort only.
   await sql`UPDATE v9.activity_email_outbox SET state=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END,
    available_at=now()+interval '15 minutes'*attempts,lease_until=NULL WHERE id=${job.id}::uuid`;
  }
 }
 await sql`UPDATE v9.activity_email_outbox SET state='failed',lease_until=NULL WHERE state='sending' AND lease_until<now() AND attempts>=5`;
 return {processed:batch.length,accepted,skipped};
}
