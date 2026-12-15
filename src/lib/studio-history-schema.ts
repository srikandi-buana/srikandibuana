export const CONFIG_HISTORY_KINDS=[
 {key:'site',label:'Situs publik',action:'public_site.settings.updated',entity:'public_site'},
 {key:'profile',label:'Profil publik',action:'public_profile_content.settings.updated',entity:'public_profile_content'},
 {key:'policies',label:'Dokumen & kebijakan',action:'public_policies.settings.updated',entity:'public_policies'},
 {key:'login',label:'Tampilan Halaman Login',action:'login_page_content.settings.updated',entity:'login_page_content'},
 {key:'theme',label:'Tema & warna',action:'design_theme.settings.updated',entity:'design_theme'},
 {key:'density',label:'Kepadatan tampilan',action:'workspace_density.settings.updated',entity:'workspace_density'},
 {key:'launcher',label:'Layout Beranda',action:'launcher_layout.settings.updated',entity:'launcher_layout'},
 {key:'dashboard-layout',label:'Tata letak dashboard',action:'dashboard_layout.settings.updated',entity:'dashboard_layout'},
 {key:'dashboard-layout-reset',label:'Penghapusan tata letak dashboard',action:'dashboard_layout.settings.removed',entity:'dashboard_layout'},
 {key:'workflow',label:'Konfigurasi alur kerja',action:'workflow.configuration_saved',entity:'workflow_configuration'},
 {key:'workflow-reset',label:'Penghapusan konfigurasi alur kerja',action:'workflow.configuration_reset',entity:'workflow_configuration'},
] as const;
export interface HistoryFilter {kind:string;from:string;to:string;cursorTime:string|null;cursorId:string|null}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validDate(value:string){return /^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function parseHistoryFilter(params:Record<string,string|string[]|undefined>):{filter:HistoryFilter;error?:string}{
 const get=(key:string)=>typeof params[key]==='string'?params[key] as string:params[key]===undefined?'':null;
 const kind=get('kind')||'all',from=get('from'),to=get('to'),cursor=get('cursor');
 const empty={kind:'all',from:'',to:'',cursorTime:null,cursorId:null};
 if(['kind','from','to','cursor'].some(key=>Array.isArray(params[key])))return {filter:empty,error:'Parameter filter berulang tidak valid.'};
 if(kind!=='all'&&!CONFIG_HISTORY_KINDS.some(item=>item.key===kind))return {filter:empty,error:'Jenis konfigurasi tidak dikenal.'};
 if(from===null||to===null||cursor===null||(from&&!validDate(from))||(to&&!validDate(to))||(from&&to&&from>to))return {filter:empty,error:'Rentang tanggal tidak valid. Gunakan tanggal awal sebelum atau sama dengan tanggal akhir.'};
 let cursorTime:string|null=null,cursorId:string|null=null;
 if(cursor){
  const parts=cursor.split('|');
  if(parts.length!==2||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(parts[0])||!validDate(parts[0].slice(0,10))||!Number.isFinite(Date.parse(parts[0]))||!uuid.test(parts[1]))return {filter:empty,error:'Tautan halaman riwayat tidak valid. Mulai lagi dari halaman pertama.'};
  cursorTime=parts[0];cursorId=parts[1];
 }
 return {filter:{kind,from:from||'',to:to||'',cursorTime,cursorId}};
}
export function configHistoryLabel(action:string){return CONFIG_HISTORY_KINDS.find(item=>item.action===action)?.label||'Konfigurasi';}
export function historyHref(filter:HistoryFilter,cursor?:string){
 const params=new URLSearchParams();if(filter.kind!=='all')params.set('kind',filter.kind);if(filter.from)params.set('from',filter.from);if(filter.to)params.set('to',filter.to);if(cursor)params.set('cursor',cursor);
 return '/studio/rilis'+(params.size?'?'+params.toString():'')+'#riwayat-konfigurasi';
}
