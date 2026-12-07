import {getStudioConfigHistoryExport} from '@/lib/studio-history';
import {configHistoryCsv} from '@/lib/studio-history-csv';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const search=new URL(request.url).searchParams;
 const params:Record<string,string|string[]>={};
 // Keep duplicate values so the shared validator can reject ambiguity.
 for(const key of ['kind','from','to','cursor']){const values=search.getAll(key);if(values.length)params[key]=values.length===1?values[0]:values;}
 const result=await getStudioConfigHistoryExport(params);
 const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
 if(!result.ok)return Response.json({error:result.message},{status:result.status,headers});
 return new Response(configHistoryCsv(result.events),{headers:{...headers,
  'Content-Type':'text/csv; charset=utf-8',
  'Content-Disposition':`attachment; filename="riwayat-konfigurasi-${result.filter.from}-${result.filter.to}.csv"`,
  'X-Export-Row-Count':String(result.events.length),
 }});
}
