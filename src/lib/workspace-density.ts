import 'server-only';
import {cache} from 'react';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {ttlCached} from '@/lib/ttl-cache';
import {normalizeWorkspaceDensity} from '@/lib/workspace-density-schema';

async function loadWorkspaceDensity(organizationId:string){
 try{
  const sql=getV9Sql();
  const rows=await sql`SELECT setting_value FROM v9.system_settings WHERE organization_id=${organizationId} AND setting_key='workspace_density' AND visibility='internal' LIMIT 1`;
  return {settings:normalizeWorkspaceDensity(rowsFromResult<{setting_value:unknown}>(rows)[0]?.setting_value),available:true};
 }catch{
  console.warn('[workspace-density] Settings unavailable');
  return {settings:normalizeWorkspaceDensity(null),available:false};
 }
}

/**
 * Per-request + 30 s cross-request cache keyed by organization: the app and
 * studio layouts both read this on every navigation. Save actions call
 * `clearTtlCache()`.
 */
export const getWorkspaceDensity = cache((organizationId:string) =>
 ttlCached(`workspace-density:${organizationId}`,30_000,() => loadWorkspaceDensity(organizationId)),
);
