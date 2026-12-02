import {timingSafeEqual} from 'node:crypto';
import {processActivityEmails} from '@/lib/activity-email';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=300;
export async function GET(request:Request) {
 const secret=process.env.CRON_SECRET;
 const actual=Buffer.from(request.headers.get('authorization') || '');
 const expected=Buffer.from(`Bearer ${secret}`);
 if(!secret || secret.length<32 || actual.length!==expected.length || !timingSafeEqual(actual,expected))
  return Response.json({error:'Unauthorized'},{status:401});
 try {return Response.json(await processActivityEmails(),{headers:{'Cache-Control':'no-store'}});}
 catch {return Response.json({error:'Email processing unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
