import {timingSafeEqual} from 'node:crypto';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {runEmailSelfTest} from '@/lib/email-selftest';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=300;

/**
 * Manual ops probe: the same real test send as the Studio button, callable
 * without a browser session. Protected by CRON_SECRET; never scheduled.
 */
export async function GET(request:Request) {
 const secret=process.env.CRON_SECRET;
 const actual=Buffer.from(request.headers.get('authorization') || '');
 const expected=Buffer.from(`Bearer ${secret}`);
 if(!secret || secret.length<32 || actual.length!==expected.length || !timingSafeEqual(actual,expected))
  return Response.json({error:'Unauthorized'},{status:401});
 try {
  const sql=getV9Sql();
  const admin=rowsFromResult<{organization_id:string;user_id:string}>(await sql`
   SELECT assignment.organization_id,assignment.user_id
   FROM v9.role_assignments assignment
   JOIN v9.user_accounts u ON u.id=assignment.user_id
   WHERE assignment.role_key='organization_admin' AND assignment.is_active=true
     AND u.status='active' AND u.email_verified_at IS NOT NULL
   ORDER BY assignment.created_at ASC LIMIT 1`)[0];
  if(!admin)return Response.json({error:'No verified admin account found'},{status:404,headers:{'Cache-Control':'no-store'}});
  return Response.json(await runEmailSelfTest(admin.organization_id,admin.user_id),{headers:{'Cache-Control':'no-store'}});
 } catch {return Response.json({error:'Surel self-test unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
