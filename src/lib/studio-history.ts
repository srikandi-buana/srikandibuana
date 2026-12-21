import 'server-only';
import {requireRoles} from '@/lib/session';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {CONFIG_HISTORY_KINDS,parseHistoryFilter,type HistoryFilter} from '@/lib/studio-history-schema';
import {historyExportRangeError,HISTORY_EXPORT_MAX_ROWS} from '@/lib/studio-history-csv';
export interface ConfigHistoryEvent {id:string;action:string;actor_ref:string|null;occurred_at:string;display_time:string}
export interface ConfigHistoryResult {events:ConfigHistoryEvent[];filter:HistoryFilter;nextCursor:string|null;error?:string;unavailable:boolean}
// Private query helper: entry points below authenticate independently. Never
// export this function or accept organization IDs from request parameters.
async function readConfigHistory(organizationId:string,filter:HistoryFilter,limit:number):Promise<ConfigHistoryEvent[]>{
 const allowed=CONFIG_HISTORY_KINDS.filter(item=>filter.kind==='all'||item.key===filter.kind).map(item=>({action:item.action,entity:item.entity}));
  const sql=getV9Sql();
  const result=await sql`
   SELECT audit.id::text,audit.action,
    right(audit.actor_user_id::text,8) AS actor_ref,
    to_char(audit.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS occurred_at,
    to_char(audit.occurred_at AT TIME ZONE 'Asia/Jakarta','DD Mon YYYY, HH24:MI:SS') AS display_time
   FROM v9.audit_events AS audit
   WHERE audit.organization_id=${organizationId}
    AND audit.entity_type IN ('system_setting','workflow_configuration')
    AND (audit.action,audit.entity_id) IN (SELECT entry->>'action',entry->>'entity' FROM jsonb_array_elements(${JSON.stringify(allowed)}::jsonb) AS entry)
    AND (${filter.from||null}::date IS NULL OR audit.occurred_at>=(${filter.from||null}::date::timestamp AT TIME ZONE 'Asia/Jakarta'))
    AND (${filter.to||null}::date IS NULL OR audit.occurred_at<((${filter.to||null}::date+1)::timestamp AT TIME ZONE 'Asia/Jakarta'))
    AND (${filter.cursorTime}::timestamptz IS NULL OR (audit.occurred_at,audit.id)<(${filter.cursorTime}::timestamptz,${filter.cursorId}::uuid))
   ORDER BY audit.occurred_at DESC,audit.id DESC LIMIT ${limit}::int
  `;
  return rowsFromResult<ConfigHistoryEvent>(result);
}
export async function getStudioConfigHistory(params:Record<string,string|string[]|undefined>):Promise<ConfigHistoryResult>{
 const identity=await requireRoles(['platform_admin','organization_admin']);
 const parsed=parseHistoryFilter(params),filter=parsed.filter;
 const empty={events:[],filter,nextCursor:null,unavailable:false};
 if(parsed.error)return {...empty,error:parsed.error};
 try{
  const rows=await readConfigHistory(identity.organizationId,filter,26),events=rows.slice(0,25),last=events.at(-1);
  return {events,filter,nextCursor:rows.length>25&&last?last.occurred_at+'|'+last.id:null,unavailable:false};
 }catch{
  console.warn('[studio-history] Configuration history unavailable');
  return {...empty,unavailable:true};
 }
}

export type ConfigHistoryExportResult=
 | {ok:true;events:ConfigHistoryEvent[];filter:HistoryFilter}
 | {ok:false;status:400|422|503;message:string};
export async function getStudioConfigHistoryExport(params:Record<string,string|string[]|undefined>):Promise<ConfigHistoryExportResult>{
 const identity=await requireRoles(['platform_admin','organization_admin']);
 const parsed=parseHistoryFilter(params);
 if(parsed.error)return {ok:false,status:400,message:parsed.error};
 const error=historyExportRangeError(parsed.filter);
 if(error)return {ok:false,status:400,message:error};
 try{
  // One bounded snapshot query, not a traversal that could silently skip or
  // duplicate data between requests. Extra row detects truncation.
  const rows=await readConfigHistory(identity.organizationId,parsed.filter,HISTORY_EXPORT_MAX_ROWS+1);
  if(rows.length>HISTORY_EXPORT_MAX_ROWS)return {ok:false,status:422,message:'Lebih dari 500 catatan cocok. Persempit rentang tanggal atau jenis konfigurasi; tidak ada CSV parsial yang dibuat.'};
  // Jejak ekspor (D12): setiap ekspor tercatat — siapa, apa, kapan.
  const sql=getV9Sql();
  await sql`INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state, occurred_at)
    VALUES (${identity.organizationId}, ${identity.userId}, 'studio.config_history.exported', 'system_setting', 'config_history',
      jsonb_build_object('dari', ${parsed.filter.from}::text, 'sampai', ${parsed.filter.to}::text, 'jenis', ${parsed.filter.kind}::text, 'baris', ${rows.length}::int, 'sumber', 'ekspor-riwayat-konfigurasi'), now())`;
  return {ok:true,events:rows,filter:parsed.filter};
 }catch(error){
  console.warn('[studio-history] Export unavailable', error instanceof Error ? error.message : error);
  return {ok:false,status:503,message:'Ekspor belum dapat dibuat. Coba kembali setelah layanan pulih; kegagalan ini bukan hasil kosong.'};
 }
}
