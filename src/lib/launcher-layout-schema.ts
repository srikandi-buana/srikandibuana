export const LAUNCHER_WIDGETS=[['directory','Pilih aplikasi'],['tasks','Tugas'],['fields','Aplikasi bidang'],['agenda','Agenda'],['approvals','Persetujuan'],['notifications','Pintasan notifikasi']] as const;
export type LauncherWidget=typeof LAUNCHER_WIDGETS[number][0];
export interface LauncherLayoutSettings {schemaVersion:1;revision:number;columns:1|2;order:LauncherWidget[]}
export function validLauncherOrder(value:unknown):value is LauncherWidget[]{
 return Array.isArray(value)&&value.length===LAUNCHER_WIDGETS.length&&new Set(value).size===value.length&&value.every(key=>LAUNCHER_WIDGETS.some(([id])=>id===key));
}
export function normalizeLauncherLayout(value:unknown):LauncherLayoutSettings{
 const source=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 return {schemaVersion:1,revision:Number.isSafeInteger(source.revision)&&Number(source.revision)>=0?Number(source.revision):0,columns:source.columns===1?1:2,order:validLauncherOrder(source.order)?[...source.order]:LAUNCHER_WIDGETS.map(([key])=>key)};
}
