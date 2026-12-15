'use client';
import {useActionState,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {
 saveDashboardLayout,hapusLayoutDashboard,type SaveDashboardLayoutState,
} from '@/app/actions/dashboard-layouts';
import {
 LAUNCHER_WIDGET_IDS,MAX_CUSTOM_WIDGETS,audienceWidgetIds,tautanSah,
 type CustomWidget,type DashboardDomainOption,type DashboardWidgetOption,
} from '@/lib/dashboard-layout-schema';

interface StoredLayout {revision:number;columns:1|2;order:string[];customWidgets:CustomWidget[]}

export interface DashboardLayoutEditorProps {
 domains:DashboardDomainOption[];
 roles:{key:string;label:string}[];
 layouts:Record<string,StoredLayout>;
 legacy:{columns:1|2;order:string[]};
 available:boolean;
}

const initialState:SaveDashboardLayoutState={ok:false,message:''};

interface EditorState {
 source:'tersimpan'|'dasar-organisasi';
 storedRevision:number;
 columns:1|2;
 audienceOrder:string[];
 berandaOrder:string[];
 customWidgets:CustomWidget[];
}

function stateFromLayouts(
 domainOption:DashboardDomainOption,
 domainKey:string,
 roleKey:string,
 props:Pick<DashboardLayoutEditorProps,'layouts'|'legacy'>,
):EditorState{
 const audienceIds=new Set(domainOption.widgets.filter((widget)=>widget.kind==='audience').map((widget)=>widget.key));
 const stored=props.layouts[domainKey+'|'+roleKey];
 if(stored){
  return {
   source:'tersimpan',
   storedRevision:stored.revision,
   columns:stored.columns,
   audienceOrder:stored.order.filter((key)=>audienceIds.has(key)),
   berandaOrder:stored.order.filter((key)=>!audienceIds.has(key)),
   customWidgets:stored.customWidgets,
  };
 }
 const legacyIds=new Set(props.legacy.order);
 return {
  source:'dasar-organisasi',
  storedRevision:0,
  columns:props.legacy.columns,
  audienceOrder:domainOption.widgets.filter((widget)=>widget.kind==='audience').map((widget)=>widget.key),
  berandaOrder:[
   ...props.legacy.order.filter((key)=>(LAUNCHER_WIDGET_IDS as readonly string[]).includes(key)),
   ...domainOption.widgets.filter((widget)=>widget.kind==='launcher'&&!legacyIds.has(widget.key)).map((widget)=>widget.key),
  ],
  customWidgets:[],
 };
}

export function DashboardLayoutEditor({domains,roles,layouts,legacy,available}:DashboardLayoutEditorProps){
 const [domainKey,setDomainKey]=useState(domains[0]?.key??'');
 const [roleKey,setRoleKey]=useState('');
 const domainOption=domains.find((option)=>option.key===domainKey)??domains[0];
 const [state,setState]=useState<EditorState>(()=>stateFromLayouts(domainOption!,domainKey,roleKey,{layouts,legacy}));
 const [customLabel,setCustomLabel]=useState('');
 const [customDescription,setCustomDescription]=useState('');
 const [customHref,setCustomHref]=useState('');
 const [customError,setCustomError]=useState('');
 const [reason,setReason]=useState('');
 const [saveState,saveAction,savePending]=useActionState(saveDashboardLayout,initialState);
 const [hapusState,hapusAction,hapusPending]=useActionState(hapusLayoutDashboard,initialState);
 const router=useRouter();
 useEffect(()=>{
  const option=domains.find((item)=>item.key===domainKey)??domains[0];
  if(option)setState(stateFromLayouts(option,domainKey,roleKey,{layouts,legacy}));
  // Sinkron saat pasangan domain/peran berganti; setelah simpan, form terkunci.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[domainKey,roleKey]);
 useEffect(()=>{if(saveState.ok&&saveState.revision!==undefined){setState((old)=>({...old,source:'tersimpan',storedRevision:saveState.revision!}));router.refresh();}},[saveState,router]);
 useEffect(()=>{if(hapusState.ok){setState((old)=>({...old,source:'dasar-organisasi',storedRevision:0}));router.refresh();}},[hapusState,router]);

 const locked=!available||savePending||hapusPending||saveState.ok||hapusState.ok;
 const audienceLabels=new Map<string,DashboardWidgetOption>((domainOption?.widgets??[]).map((widget)=>[widget.key,widget] as [string,DashboardWidgetOption]));
 const hiddenAudience=(domainOption?.widgets??[]).filter((widget)=>widget.kind==='audience'&&!state.audienceOrder.includes(widget.key));
 const visibleBeranda=new Set(state.berandaOrder);
 const hiddenBuiltin=(domainOption?.widgets??[]).filter((widget)=>widget.kind==='launcher'&&!visibleBeranda.has(widget.key));
 const hiddenCustoms=state.customWidgets.filter((widget)=>!visibleBeranda.has(widget.id));
 const customById=new Map<string,CustomWidget>(state.customWidgets.map((widget)=>[widget.id,widget] as [string,CustomWidget]));

 function move(list:'audienceOrder'|'berandaOrder',index:number,step:number){
  setState((old)=>{
   const order=[...old[list]];
   const target=index+step;
   if(target<0||target>=order.length)return old;
   [order[index],order[target]]=[order[target],order[index]];
   return {...old,[list]:order};
  });
 }
 function show(list:'audienceOrder'|'berandaOrder',key:string){setState((old)=>old[list].includes(key)?old:{...old,[list]:[...old[list],key]});}
 function hide(list:'audienceOrder'|'berandaOrder',key:string){setState((old)=>({...old,[list]:old[list].filter((item)=>item!==key)}));}
 function removeCustom(id:string){setState((old)=>({...old,customWidgets:old.customWidgets.filter((widget)=>widget.id!==id),berandaOrder:old.berandaOrder.filter((key)=>key!==id)}));}
 function addCustom(){
  const label=customLabel.trim();
  const description=customDescription.trim();
  const href=customHref.trim();
  if(label.length<1||label.length>60){setCustomError('Label widget bebas wajib 1–60 karakter.');return;}
  if(description.length>140){setCustomError('Deskripsi maksimal 140 karakter.');return;}
  if(!tautanSah(href)){setCustomError('Tautan diawali /app atau https:// (maksimal 300 karakter).');return;}
  if(state.customWidgets.length>=MAX_CUSTOM_WIDGETS){setCustomError(`Maksimal ${MAX_CUSTOM_WIDGETS} widget bebas per tata letak.`);return;}
  let id='';
  do{id='kustom-'+Math.random().toString(36).slice(2,8);}while([...(audienceLabels.keys()),...LAUNCHER_WIDGET_IDS,...state.customWidgets.map((widget)=>widget.id)].includes(id));
  setCustomError('');
  setCustomLabel('');setCustomDescription('');setCustomHref('');
  setState((old)=>({...old,customWidgets:[...old.customWidgets,{id,label,description,href}],berandaOrder:[...old.berandaOrder,id]}));
 }
 function resetLocal(){
  setState((old)=>({
   ...old,
   columns:2,
   audienceOrder:audienceWidgetIds(domainKey),
   berandaOrder:[...(LAUNCHER_WIDGET_IDS as readonly string[])],
   // Widget bebas tidak dihapus — tampilkan ulang bila perlu.
  }));
 }
 const layoutJson=JSON.stringify({columns:state.columns,order:[...state.audienceOrder,...state.berandaOrder],customWidgets:state.customWidgets});

 function widgetRow(list:'audienceOrder'|'berandaOrder',key:string,index:number,total:number){
  const custom=customById.get(key);
  const label=custom?.label??audienceLabels.get(key)?.label??key;
  return (
   <li key={key} className="flex min-w-0 flex-wrap items-center justify-between gap-2 p-3">
    <span className="min-w-0 text-sm">
     <span className="mr-2 text-muted2">{index+1}.</span>
     <span className="font-medium text-ink">{label}</span>
     {custom?<span className="ml-2 rounded-full bg-[var(--sb-border)] px-2 py-0.5 text-[9px] font-semibold text-muted">Widget bebas</span>:null}
    </span>
    <span className="flex flex-wrap gap-2">
     <button type="button" className="sb-btn sb-btn-outline min-h-11" disabled={locked||index===0} aria-label={'Naikkan '+label} onClick={()=>move(list,index,-1)}>Naik</button>
     <button type="button" className="sb-btn sb-btn-outline min-h-11" disabled={locked||index===total-1} aria-label={'Turunkan '+label} onClick={()=>move(list,index,1)}>Turun</button>
     <button type="button" className="sb-btn sb-btn-outline min-h-11" disabled={locked} aria-label={'Sembunyikan '+label} onClick={()=>hide(list,key)}>Sembunyikan</button>
     {custom?<button type="button" className="sb-btn sb-btn-outline min-h-11" disabled={locked} aria-label={'Hapus widget bebas '+label} onClick={()=>removeCustom(key)}>Hapus</button>:null}
    </span>
   </li>
  );
 }

 if(!domainOption)return null;
 return (
  <section className="my-5 rounded-xl border border-line bg-white p-4 sm:p-5" aria-labelledby="dashboard-builder-heading">
   <h2 id="dashboard-builder-heading" className="font-semibold">Dashboard Builder — tata letak per domain dan per peran</h2>
   <p className="mt-2 text-sm text-muted">
    Susun widget Beranda Aplikasi untuk setiap dashboard domain (audience), dengan penimpaan per peran, jumlah kolom, dan widget bebas (kartu tautan). Widget yang tidak dicantumkan disembunyikan. Tata letak hanya mengatur tampilan — kueri data dan pembatasan akses tetap diperiksa di server per widget.
   </p>
   {!available?<p role="alert" className="mt-3 text-sm text-danger">Pengaturan tata letak belum dapat dibaca. Penyimpanan dinonaktifkan sampai layanan pulih.</p>:null}
   <div className="mt-4 flex flex-wrap gap-3">
    <label className="block w-full text-sm sm:w-auto">Dashboard domain
     <select aria-label="Dashboard domain" className="sb-input mt-1 w-full sm:max-w-xs" value={domainKey} onChange={(event)=>setDomainKey(event.target.value)}>
      {domains.map((option)=><option key={option.key} value={option.key}>{option.label}</option>)}
     </select>
    </label>
    <label className="block w-full text-sm sm:w-auto">Peran tata letak
     <select aria-label="Peran tata letak" className="sb-input mt-1 w-full sm:max-w-xs" value={roleKey} onChange={(event)=>setRoleKey(event.target.value)}>
      <option value="">Semua peran (bawaan domain)</option>
      {roles.map((role)=><option key={role.key} value={role.key}>{role.label}</option>)}
     </select>
    </label>
   </div>
   <p className="mt-3 text-xs text-muted">
    Sumber saat ini: <span className="font-semibold text-ink2">{state.source==='tersimpan'?`tersimpan (revisi ${state.storedRevision})`:'susunan dasar organisasi (diwarisi)'}</span>.
    {' '}Urutan penyelesaian: tata letak per peran → bawaan domain → susunan dasar organisasi → bawaan sistem.
   </p>
   <form action={saveAction} className="mt-4 space-y-4">
    <input type="hidden" name="domain" value={domainKey}/>
    <input type="hidden" name="role" value={roleKey}/>
    <input type="hidden" name="revision" value={String(state.storedRevision)}/>
    <input type="hidden" name="layout_json" value={layoutJson}/>
    <fieldset disabled={locked} className="min-w-0 space-y-4">
     <legend className="sr-only">Penyuntingan tata letak dashboard</legend>
     <label className="block text-sm">Jumlah kolom desktop
      <select aria-label="Jumlah kolom desktop" className="sb-input mt-1 max-w-xs" value={state.columns} onChange={(event)=>setState((old)=>({...old,columns:Number(event.target.value) as 1|2}))}>
       <option value={1}>Satu kolom</option>
       <option value={2}>Dua kolom</option>
      </select>
     </label>
     <div>
      <h3 className="text-sm font-semibold">Widget dashboard domain</h3>
      <p className="mt-1 text-xs text-muted">Widget data audience ini. Tetap diperiksa izinnya per widget.</p>
      {state.audienceOrder.length?
       <ol aria-label="Urutan widget dashboard domain" className="mt-2 divide-y divide-line rounded-xl border border-line">
        {state.audienceOrder.map((key,index)=>widgetRow('audienceOrder',key,index,state.audienceOrder.length))}
       </ol>
       :<p className="mt-2 text-xs text-muted">Semua widget dashboard domain disembunyikan.</p>}
      {hiddenAudience.length?
       <div className="mt-2 flex flex-wrap gap-2">
        {hiddenAudience.map((widget)=>(
         <button key={widget.key} type="button" className="sb-btn sb-btn-outline min-h-11 !whitespace-normal" disabled={locked} aria-label={'Tampilkan '+widget.label} onClick={()=>show('audienceOrder',widget.key)}>Tampilkan {widget.label}</button>
        ))}
       </div>
       :null}
     </div>
     <div>
      <h3 className="text-sm font-semibold">Widget Beranda dan widget bebas</h3>
      <p className="mt-1 text-xs text-muted">Kartu kerja Beranda (persetujuan, tugas, agenda, dan lainnya) plus kartu tautan kustom Anda.</p>
      {state.berandaOrder.length?
       <ol aria-label="Urutan widget Beranda dan widget bebas" className="mt-2 divide-y divide-line rounded-xl border border-line">
        {state.berandaOrder.map((key,index)=>widgetRow('berandaOrder',key,index,state.berandaOrder.length))}
       </ol>
       :<p className="mt-2 text-xs text-muted">Semua widget Beranda disembunyikan.</p>}
      {(hiddenBuiltin.length||hiddenCustoms.length)?
       <div className="mt-2 flex flex-wrap gap-2">
        {hiddenBuiltin.map((widget)=>(
         <button key={widget.key} type="button" className="sb-btn sb-btn-outline min-h-11 !whitespace-normal" disabled={locked} aria-label={'Tampilkan '+widget.label} onClick={()=>show('berandaOrder',widget.key)}>Tampilkan {widget.label}</button>
        ))}
        {hiddenCustoms.map((widget)=>(
         <button key={widget.id} type="button" className="sb-btn sb-btn-outline min-h-11 !whitespace-normal" disabled={locked} aria-label={'Tampilkan '+widget.label} onClick={()=>show('berandaOrder',widget.id)}>Tampilkan {widget.label}</button>
        ))}
       </div>
       :null}
     </div>
     <div className="rounded-xl border border-dashed border-line p-3">
      <h3 className="text-sm font-semibold">Tambah widget bebas</h3>
      <p className="mt-1 text-xs text-muted">Kartu tautan menuju halaman aplikasi (/app/…) atau alamat https. Maksimal {MAX_CUSTOM_WIDGETS} per tata letak. Halaman tujuan tetap memeriksa izinnya sendiri.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
       <label className="block text-sm sm:col-span-1">Label
        <input className="sb-input mt-1" value={customLabel} maxLength={60} onChange={(event)=>setCustomLabel(event.target.value)} placeholder="Misal: Buku Panduan"/>
       </label>
       <label className="block text-sm sm:col-span-1">Deskripsi (boleh kosong)
        <input className="sb-input mt-1" value={customDescription} maxLength={140} onChange={(event)=>setCustomDescription(event.target.value)} placeholder="Keterangan singkat"/>
       </label>
       <label className="block text-sm sm:col-span-1">Tautan
        <input className="sb-input mt-1" value={customHref} maxLength={300} onChange={(event)=>setCustomHref(event.target.value)} placeholder="/app/berkas atau https://…"/>
       </label>
      </div>
      {customError?<p role="alert" className="mt-2 text-sm text-danger">{customError}</p>:null}
      <button type="button" className="sb-btn sb-btn-outline mt-3 min-h-11" disabled={locked} onClick={addCustom}>Tambah widget bebas</button>
     </div>
     <div className="flex flex-wrap gap-2">
      <button className="sb-btn sb-btn-primary min-h-11">{savePending?'Menyimpan…':'Simpan tata letak'}</button>
      <button type="button" className="sb-btn sb-btn-outline min-h-11 !whitespace-normal" disabled={locked} onClick={resetLocal}>Kembalikan susunan bawaan</button>
     </div>
    </fieldset>
    <p className="text-xs text-muted">Simpan menimpa tata letak untuk pasangan domain dan peran ini. Kembalikan susunan bawaan hanya mengatur ulang pilihan lokal dan tidak menyimpan otomatis; widget bebas yang sudah ada tidak dihapus.</p>
    {saveState.message?<p role={saveState.ok?'status':'alert'} className={'text-sm '+(saveState.ok?'text-success':'text-danger')}>{saveState.message}</p>:null}
    {saveState.ok?<button type="button" className="sb-btn sb-btn-outline !whitespace-normal" onClick={()=>window.location.reload()}>Muat ulang untuk menyunting lagi</button>:null}
   </form>
   {state.source==='tersimpan'?
    <form action={hapusAction} className="mt-4 border-t border-line pt-4">
     <input type="hidden" name="domain" value={domainKey}/>
     <input type="hidden" name="role" value={roleKey}/>
     <h3 className="text-sm font-semibold">Hapus tata letak tersimpan</h3>
     <p className="mt-1 text-xs text-muted">Pasangan domain dan peran ini kembali mewarisi susunan dasar organisasi. Penghapusan teraudit dan dapat dikembalikan lewat rollback konfigurasi.</p>
     <label className="mt-2 block text-sm">Alasan penghapusan
      <input className="sb-input mt-1" value={reason} maxLength={1000} onChange={(event)=>setReason(event.target.value)} placeholder="Alasan 10–1000 karakter"/>
     </label>
     <button className="sb-btn sb-btn-outline mt-3 min-h-11" disabled={locked||reason.trim().length<10}>{hapusPending?'Menghapus…':'Hapus tata letak tersimpan'}</button>
     {hapusState.message?<p role={hapusState.ok?'status':'alert'} className={'mt-2 text-sm '+(hapusState.ok?'text-success':'text-danger')}>{hapusState.message}</p>:null}
    </form>
    :null}
   <div className="mt-5 border-t border-line pt-4">
    <h3 className="text-sm font-semibold">Pratinjau susunan — tanpa data pengguna</h3>
    <div className="mt-3 grid gap-4 sm:grid-cols-2">
     <div>
      <h4 className="text-xs font-semibold text-muted">Widget dashboard domain</h4>
      <ol aria-label="Pratinjau widget dashboard domain" className="mt-2 space-y-2">
       {state.audienceOrder.map((key)=><li key={key} className="rounded-xl border border-dashed border-line bg-paper p-3 text-sm">{audienceLabels.get(key)?.label??key}</li>)}
      </ol>
     </div>
     <div>
      <h4 className="text-xs font-semibold text-muted">Widget Beranda dan widget bebas</h4>
      <ol aria-label="Pratinjau widget Beranda" className={'mt-2 grid gap-2 '+(state.columns===2?'sm:grid-cols-2':'grid-cols-1')}>
       {state.berandaOrder.map((key)=>{
        const custom=customById.get(key);
        return <li key={key} className="rounded-xl border border-dashed border-line bg-paper p-3 text-sm">{custom?custom.label+' (widget bebas)':audienceLabels.get(key)?.label??key}</li>;
       })}
      </ol>
     </div>
    </div>
   </div>
   <p className="mt-3 text-xs text-muted">Di ponsel tetap satu kolom. Menambahkan kartu ke tata letak tidak memberi izin baru — widget keuangan dan data pribadi tetap hanya tampil bila akun berwenang.</p>
  </section>
 );
}
