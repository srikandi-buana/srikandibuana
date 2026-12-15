import 'server-only';
import {cache} from 'react';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {ttlCached} from '@/lib/ttl-cache';
import {normalizeDashboardLayout,type DashboardLayoutSettings} from '@/lib/dashboard-layout-schema';

interface DashboardLayoutRow {
  dashboard_key: string;
  role_key: string;
  setting: unknown;
}

async function loadDashboardLayouts(organizationId:string){
 try{
  const sql=getV9Sql();
  const rows=await sql`
   SELECT dashboard_key, role_key,
     jsonb_build_object(
       'schemaVersion', 1,
       'revision', revision,
       'columns', columns,
       'order', widget_order,
       'customWidgets', custom_widgets
     ) AS setting
   FROM v9.dashboard_layouts
   WHERE organization_id = ${organizationId}`;
  const map=new Map<string,DashboardLayoutSettings>();
  for(const row of rowsFromResult<DashboardLayoutRow>(rows)){
   map.set(`${row.dashboard_key}|${row.role_key}`,normalizeDashboardLayout(row.setting,row.dashboard_key));
  }
  return {rows:map,available:true};
 }catch{
  console.warn('[dashboard-layouts] Settings unavailable');
  return {rows:new Map<string,DashboardLayoutSettings>(),available:false};
 }
}

/**
 * Per-request + 30 s cross-request cache keyed by organization; save actions
 * call `clearTtlCache()`.
 */
export const getDashboardLayouts = cache((organizationId:string) =>
 ttlCached(`dashboard-layouts:${organizationId}`,30_000,() => loadDashboardLayouts(organizationId)),
);
