import 'server-only';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {normalizeLauncherLayout} from '@/lib/launcher-layout-schema';
export async function getLauncherLayout(organizationId:string){
 try{
  const sql=getV9Sql();
  const rows=await sql`SELECT setting_value FROM v9.system_settings WHERE organization_id=${organizationId} AND setting_key='launcher_layout' AND visibility='internal' LIMIT 1`;
  return {settings:normalizeLauncherLayout(rowsFromResult<{setting_value:unknown}>(rows)[0]?.setting_value),available:true};
 }catch{
  console.warn('[launcher-layout] Settings unavailable');
  return {settings:normalizeLauncherLayout(null),available:false};
 }
}
