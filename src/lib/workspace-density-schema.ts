export const DENSITY_APPS = [
 ['launcher','Beranda & layanan bersama'],['pengurus','Pengurus'],['sekretariat','Sekretariat'],
 ['keuangan','Keuangan'],['organisasi','Bidang Organisasi'],['pertanian','Bidang Pertanian'],
 ['pelatihan','Bidang Pelatihan'],['usaha','Bidang Usaha'],['anggota','Anggota'],
 ['pos','POS'],['berkas','Berkas'],['studio','Studio'],
] as const;
export type DensityApp = typeof DENSITY_APPS[number][0];
export type WorkspaceDensity = 'standard'|'compact'|'comfortable';
export type DensityValues = Record<DensityApp,WorkspaceDensity>;
export interface WorkspaceDensitySettings {schemaVersion:1;revision:number;apps:DensityValues}
export function isDensity(value:unknown):value is WorkspaceDensity {
 return value==='standard'||value==='compact'||value==='comfortable';
}
export function normalizeWorkspaceDensity(value:unknown):WorkspaceDensitySettings {
 const source=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const apps=source.apps&&typeof source.apps==='object'&&!Array.isArray(source.apps)?source.apps as Record<string,unknown>:{};
 return {schemaVersion:1,revision:Number.isSafeInteger(source.revision)&&Number(source.revision)>=0?Number(source.revision):0,
  apps:Object.fromEntries(DENSITY_APPS.map(([key])=>[key,isDensity(apps[key])?apps[key]:'standard'])) as DensityValues};
}
export function densityAppForPath(path:string):DensityApp|null {
 if(path==='/studio'||path.startsWith('/studio/'))return 'studio';
 if(path!=='/app'&&!path.startsWith('/app/'))return null;
 const parts=path.split('/').filter(Boolean);
 if(parts[1]==='bidang')return DENSITY_APPS.some(([key])=>key===parts[2]&&['organisasi','pertanian','pelatihan','usaha'].includes(key))?parts[2] as DensityApp:'launcher';
 return DENSITY_APPS.some(([key])=>key===parts[1])?parts[1] as DensityApp:'launcher';
}
