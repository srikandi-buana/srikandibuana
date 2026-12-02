'use client';
import {useActionState,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {saveLauncherLayout,type SaveLauncherLayoutState} from '@/app/actions/launcher-layout';
import {LAUNCHER_WIDGETS,normalizeLauncherLayout,type LauncherLayoutSettings} from '@/lib/launcher-layout-schema';
const initialState:SaveLauncherLayoutState={ok:false,message:''};
export function LauncherLayoutEditor({settings,available}:{settings:LauncherLayoutSettings;available:boolean}){
 const [layout,setLayout]=useState(settings);
 const [state,action,pending]=useActionState(saveLauncherLayout,initialState);
 const router=useRouter();
 useEffect(()=>{if(state.ok&&state.revision!==undefined){setLayout(old=>({...old,revision:state.revision!}));router.refresh();}},[state,router]);
 function move(index:number,step:number){setLayout(old=>{const order=[...old.order];[order[index],order[index+step]]=[order[index+step],order[index]];return {...old,order};});}
 return <section className="my-5 rounded-xl border border-line bg-white p-4 sm:p-5" aria-labelledby="launcher-editor-heading">
  <h2 id="launcher-editor-heading" className="font-semibold">Tata letak kartu Beranda Aplikasi</h2>
  <p className="mt-2 text-sm text-muted">Atur urutan enam kartu dan satu atau dua kolom untuk organisasi ini. Di ponsel tetap satu kolom. Kartu yang tidak boleh diakses pengguna tetap tidak ditampilkan; layout tidak memberi izin baru. Banner dan ringkasan angka tetap di bagian atas.</p>
  {!available?<p role="alert" className="mt-3 text-sm text-danger">Pengaturan belum dapat dibaca. Tata letak bawaan dipakai sementara; penyimpanan dinonaktifkan.</p>:null}
  <form action={action} className="mt-4 space-y-4">
   <input type="hidden" name="revision" value={layout.revision}/><input type="hidden" name="layout_json" value={JSON.stringify({columns:layout.columns,order:layout.order})}/>
   <fieldset disabled={!available||pending||state.ok} className="min-w-0 space-y-3">
    <legend className="sr-only">Pengaturan urutan dan kolom Beranda</legend>
    <label className="block text-sm">Kolom desktop<select aria-label="Kolom desktop" className="sb-input mt-1 max-w-xs" value={layout.columns} onChange={event=>setLayout({...layout,columns:Number(event.target.value) as 1|2})}><option value={1}>Satu kolom</option><option value={2}>Dua kolom</option></select></label>
    <ol className="divide-y divide-line rounded-xl border border-line" aria-label="Urutan kartu Beranda">{layout.order.map((key,index)=>{
     const label=LAUNCHER_WIDGETS.find(([id])=>id===key)![1];
     return <li key={key} className="flex min-w-0 flex-wrap items-center justify-between gap-2 p-3"><span className="text-sm">{index+1}. {label}</span><span className="flex gap-2"><button type="button" className="sb-btn sb-btn-outline min-h-11" disabled={index===0} aria-label={'Naikkan '+label} onClick={()=>move(index,-1)}>Naik</button><button type="button" className="sb-btn sb-btn-outline min-h-11" disabled={index===layout.order.length-1} aria-label={'Turunkan '+label} onClick={()=>move(index,1)}>Turun</button></span></li>;
    })}</ol>
    <div className="flex flex-wrap gap-2"><button className="sb-btn sb-btn-primary">{pending?'Menyimpan…':'Simpan tata letak Beranda'}</button><button type="button" className="sb-btn sb-btn-outline" onClick={()=>setLayout(old=>({...normalizeLauncherLayout(null),revision:old.revision}))}>Atur tata letak bawaan</button></div>
   </fieldset>
   <p className="text-xs text-muted">Versi tersimpan: {layout.revision}. Perubahan urutan/kolom dan tombol bawaan baru diterapkan setelah Simpan.</p>
   {state.message?<p role={state.ok?'status':'alert'} className={'text-sm '+(state.ok?'text-success':'text-danger')}>{state.message}</p>:null}
   {state.ok?<button type="button" className="sb-btn sb-btn-outline !whitespace-normal" onClick={()=>window.location.reload()}>Muat ulang untuk menyunting lagi</button>:null}
  </form>
  <div className="mt-4 border-t border-line pt-3"><h3 className="text-sm font-semibold">Pratinjau susunan — tanpa data pengguna</h3><ol aria-label="Pratinjau tata letak Beranda" className={'mt-3 grid gap-3 '+(layout.columns===2?'lg:grid-cols-2':'grid-cols-1')}>{layout.order.map(key=><li key={key} className="min-w-0 rounded-xl border border-dashed border-line bg-paper p-4 text-sm">{LAUNCHER_WIDGETS.find(([id])=>id===key)![1]}</li>)}</ol></div>
  <p className="mt-3 text-xs text-muted">Ini penyusun kartu Beranda yang sudah terpasang, bukan pembuat kueri bebas atau tata letak per peran untuk semua dasbor. Tidak menyembunyikan spanduk, ringkasan, atau mencabut/mengaktifkan aplikasi.</p>
 </section>;
}
