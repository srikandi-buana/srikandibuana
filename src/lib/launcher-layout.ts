import 'server-only';
import {cache} from 'react';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {ttlCached} from '@/lib/ttl-cache';
import {normalizeLauncherLayout} from '@/lib/launcher-layout-schema';

async function loadLauncherLayout(organizationId:string){
 try{
  const sql=getV9Sql();
  const rows=await sql`SELECT setting_value FROM v9.system_settings WHERE organization_id=${organizationId} AND setting_key='launcher_layout' AND visibility='internal' LIMIT 1`;
  return {settings:normalizeLauncherLayout(rowsFromResult<{setting_value:unknown}>(rows)[0]?.setting_value),available:true};
 }catch{
  console.warn('[launcher-layout] Settings unavailable');
  return {settings:normalizeLauncherLayout(null),available:false};
 }
}

/**
 * Per-request + 30 s cross-request cache keyed by organization; save actions
 * call `clearTtlCache()`.
 */
export const getLauncherLayout = cache((organizationId:string) =>
 ttlCached(`launcher-layout:${organizationId}`,30_000,() => loadLauncherLayout(organizationId)),
);
