import 'server-only';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {normalizeWorkspaceDensity} from '@/lib/workspace-density-schema';
export async function getWorkspaceDensity(organizationId:string){
 try{
  const sql=getV9Sql();
  const rows=await sql`SELECT setting_value FROM v9.system_settings WHERE organization_id=${organizationId} AND setting_key='workspace_density' AND visibility='internal' LIMIT 1`;
  return {settings:normalizeWorkspaceDensity(rowsFromResult<{setting_value:unknown}>(rows)[0]?.setting_value),available:true};
 }catch{
  console.warn('[workspace-density] Settings unavailable');
  return {settings:normalizeWorkspaceDensity(null),available:false};
 }
}
