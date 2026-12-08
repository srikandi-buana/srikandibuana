'use client';
import {useActionState,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveWorkspaceDensity,type SaveDensityState} from '@/app/actions/workspace-density';
import {DENSITY_APPS,type WorkspaceDensitySettings,type DensityValues,type WorkspaceDensity} from '@/lib/workspace-density-schema';
const initialState:SaveDensityState={ok:false,message:''};
export function WorkspaceDensityEditor({initialSettings,available}:{initialSettings:WorkspaceDensitySettings;available:boolean}){
 const [apps,setApps]=useState<DensityValues>(initialSettings.apps);
 const [revision,setRevision]=useState(initialSettings.revision);
 const [preview,setPreview]=useState<WorkspaceDensity>('standard');
 const [state,action,pending]=useActionState(saveWorkspaceDensity,initialState);
 const router=useRouter();
 useEffect(()=>{if(state.ok&&state.revision!==undefined){setRevision(state.revision);router.refresh();}},[state,router]);
 return <section className="mt-5 rounded-xl border border-line bg-white p-4 sm:p-5" aria-labelledby="density-heading">
  <h2 id="density-heading" className="font-semibold text-ink">Kepadatan tampilan per aplikasi</h2>
  <p className="mt-2 text-sm text-muted">Atur jarak tabel dan kontrol standar untuk seluruh pengguna organisasi ini. Ukuran huruf, hak akses, data, dan hasil cetak tidak diubah. Komponen dengan tata letak khusus tetap mengikuti desainnya.</p>
  {available?<p className="mt-2 text-xs text-muted">Versi tersimpan: {revision}. Perubahan pada pilihan belum diterapkan sampai Anda menekan Simpan.</p>:null}
  {!available?<p role="alert" className="mt-3 text-sm text-danger">Pengaturan tidak dapat dibaca. Tampilan standar dipakai sementara dan penyimpanan dinonaktifkan; muat ulang setelah layanan pulih.</p>:null}
  <form action={action} className="mt-4 space-y-4">
   <input type="hidden" name="revision" value={revision}/>
   <fieldset disabled={pending||!available} className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
    <legend className="sr-only">Pilihan untuk masing-masing aplikasi</legend>
    {DENSITY_APPS.map(([key,label])=><label key={key} className="min-w-0 text-sm font-medium">{label}<select aria-label={label} name={'density_'+key} className="sb-input mt-1" value={apps[key]} onChange={event=>setApps({...apps,[key]:event.target.value as WorkspaceDensity})}>
     <option value="standard">Standar</option><option value="compact">Ringkas</option><option value="comfortable">Lega</option>
    </select></label>)}
   </fieldset>
   <p className="text-xs text-muted">Pada layar sentuh/kecil, kontrol tetap memiliki target minimal 44 piksel. Pilihan ringkas paling terasa pada tabel desktop.</p>
   <div className="flex flex-wrap gap-2"><button className="sb-btn sb-btn-primary" disabled={pending||!available}>{pending?'Menyimpan…':'Simpan kepadatan'}</button><button type="button" className="sb-btn sb-btn-outline" disabled={pending||!available} onClick={()=>setApps(Object.fromEntries(DENSITY_APPS.map(([key])=>[key,'standard'])) as DensityValues)}>Atur semua ke standar</button></div>
   <p className="text-xs text-muted">Tombol atur semua hanya mengubah pilihan di formulir. Tekan Simpan untuk menerapkan.</p>
   {state.message?<p role={state.ok?'status':'alert'} className={'text-sm '+(state.ok?'text-success':'text-danger')}>{state.message}</p>:null}
  </form>
  <div className="mt-5 border-t border-line pt-4">
   <label className="block text-sm font-medium">Pratinjau lokal<select className="sb-input mt-1 max-w-xs" value={preview} onChange={event=>setPreview(event.target.value as WorkspaceDensity)}><option value="standard">Standar</option><option value="compact">Ringkas</option><option value="comfortable">Lega</option></select></label>
   <div data-workspace-density={preview} className="mt-3 space-y-3 rounded-xl border border-line p-3">
    <p className="text-xs text-muted">Contoh tampilan saja — tidak menyimpan atau mengubah data.</p>
    <div className="overflow-x-auto"><table className="sb-table"><thead><tr><th>Kegiatan</th><th>Status</th></tr></thead><tbody><tr><td>Koordinasi rutin</td><td>Terjadwal</td></tr><tr><td>Pendataan anggota</td><td>Berjalan</td></tr></tbody></table></div>
    <label className="block text-sm">Contoh input<input className="sb-input mt-1" readOnly value="Ruang kerja Srikandi Buana"/></label>
    <button type="button" className="sb-btn sb-btn-outline" disabled>Contoh tombol</button>
   </div>
  </div>
 </section>;
}
