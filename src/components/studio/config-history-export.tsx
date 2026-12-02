'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {CONFIG_HISTORY_KINDS,parseHistoryFilter} from '@/lib/studio-history-schema';
import {historyExportRangeError} from '@/lib/studio-history-csv';
export function ConfigHistoryExport({kind,from,to,unavailable}:{kind:string;from:string;to:string;unavailable:boolean}){
 const [pending,setPending]=useState(false);
 const [notice,setNotice]=useState<{error:boolean;text:string}|null>(null);
 const active=useRef<AbortController|null>(null);
 const urls=useRef(new Map<string,ReturnType<typeof setTimeout>>());
 useEffect(()=>()=>{
  active.current?.abort();active.current=null;
  for(const [url,timer] of urls.current){clearTimeout(timer);URL.revokeObjectURL(url);}urls.current.clear();
 },[]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(active.current||unavailable)return;
  const data=new FormData(event.currentTarget);
  const params=new URLSearchParams();for(const key of ['kind','from','to'])params.set(key,String(data.get(key)||''));
  const parsed=parseHistoryFilter(Object.fromEntries(params));
  const error=parsed.error||historyExportRangeError(parsed.filter);
  if(error){setNotice({error:true,text:error});return;}
  const controller=new AbortController();active.current=controller;setPending(true);setNotice(null);
  try{
   const response=await fetch('/studio/rilis/ekspor?'+params.toString(),{signal:controller.signal,credentials:'same-origin',cache:'no-store',headers:{Accept:'text/csv'}});
   if(controller.signal.aborted)return;
   if(response.redirected){setNotice({error:true,text:'Sesi atau kewenangan perlu diperiksa kembali. Buka ulang halaman masuk; pilihan ekspor Anda belum diubah.'});return;}
   if(!response.ok){
    const messages:Record<number,string>={400:'Penyaring ekspor tidak valid. Periksa tanggal dan jenis konfigurasi.',401:'Sesi berakhir. Masuk kembali sebelum mengunduh.',403:'Akun ini tidak diizinkan mengekspor riwayat.',422:'Lebih dari 500 catatan cocok. Persempit rentang tanggal atau jenis konfigurasi; tidak ada CSV parsial yang dibuat.',503:'Layanan ekspor belum tersedia. Coba kembali setelah layanan pulih.'};
    // Do not render arbitrary provider/HTML/JSON error bodies in the client.
    setNotice({error:true,text:messages[response.status]||'Unduhan belum berhasil. Coba kembali; tidak ada file yang dinyatakan selesai.'});return;
   }
   if(!response.headers.get('content-type')?.toLowerCase().startsWith('text/csv')){
    setNotice({error:true,text:'Respons unduhan bukan CSV. Periksa sesi dan coba kembali; tidak ada file yang dibuat.'});return;
   }
   const blob=await response.blob();if(controller.signal.aborted)return;
   if(!blob.size){setNotice({error:true,text:'Respons CSV tidak berisi header. Tidak ada file yang dibuat; silakan coba kembali.'});return;}
   if(blob.size>2*1024*1024){setNotice({error:true,text:'Ukuran respons melampaui batas aman. Persempit penyaring ekspor.'});return;}
   const objectUrl=URL.createObjectURL(blob);
   // Filename uses validated date inputs, never an arbitrary response header.
   const anchor=document.createElement('a');anchor.href=objectUrl;anchor.download=`riwayat-konfigurasi-${parsed.filter.from}-${parsed.filter.to}.csv`;document.body.appendChild(anchor);
   try{anchor.click();}finally{anchor.remove();const timer=setTimeout(()=>{URL.revokeObjectURL(objectUrl);urls.current.delete(objectUrl);},60000);urls.current.set(objectUrl,timer);}
   const count=response.headers.get('x-export-row-count');
   setNotice({error:false,text:'File CSV disiapkan'+(count&&/^\d{1,3}$/.test(count)?' ('+count+' catatan)':'')+'. Periksa unduhan peramban; lokasi penyimpanan tidak dapat dipastikan oleh aplikasi.'});
  }catch{
   if(controller.signal.aborted)return;
   setNotice({error:true,text:'Unduhan terputus atau jaringan tidak tersedia. Pilihan penyaring tetap ada; silakan coba kembali.'});
  }finally{
   if(active.current===controller){active.current=null;setPending(false);}
  }
 }
 function cancel(){const controller=active.current;if(!controller)return;controller.abort();active.current=null;setPending(false);setNotice({error:false,text:'Permintaan unduhan dibatalkan di peramban. Berkas tidak disiapkan oleh halaman ini; kueri server mungkin sudah sempat diproses.'});}
 return <section className="mt-5 border-t border-line pt-4" aria-labelledby="history-export-heading">
  <h3 id="history-export-heading" className="font-semibold">Ekspor metadata CSV</h3>
  <p id="history-export-help" className="mt-2 text-xs text-muted">Pilih maksimal 31 hari dan 500 catatan. Jika melebihi batas, ekspor ditolak—bukan dipotong diam-diam. Rentang awal tujuh hari terakhir memakai WIB. Berkas tidak berisi nilai konfigurasi, surel, atau rahasia. Unduhan berisi data internal; simpan dan bagikan hanya sesuai kewenangan.</p>
  <form method="get" action="/studio/rilis/ekspor" onSubmit={submit} aria-describedby="history-export-help" aria-busy={pending} className="mt-3 space-y-3">
   <fieldset disabled={pending||unavailable} className="flex min-w-0 flex-wrap items-end gap-3"><legend className="sr-only">Penyaring unduhan CSV</legend>
    <label className="min-w-0 flex-1 text-sm">Jenis untuk ekspor<select aria-label="Jenis untuk ekspor" name="kind" className="sb-input mt-1" defaultValue={kind}><option value="all">Semua konfigurasi</option>{CONFIG_HISTORY_KINDS.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
    <label className="min-w-0 text-sm">Ekspor dari tanggal<input className="sb-input mt-1" name="from" type="date" min="1900-01-01" max="2199-12-31" required defaultValue={from}/></label>
    <label className="min-w-0 text-sm">Ekspor sampai tanggal<input className="sb-input mt-1" name="to" type="date" min="1900-01-01" max="2199-12-31" required defaultValue={to}/></label>
    <button className="sb-btn sb-btn-outline">{pending?'Menyiapkan CSV…':'Unduh CSV'}</button>
   </fieldset>
   {pending?<button type="button" onClick={cancel} className="sb-btn sb-btn-outline">Batalkan unduhan</button>:null}
  </form>
  {notice?<p role={notice.error?'alert':'status'} className={'mt-3 text-sm '+(notice.error?'text-danger':'text-success')}>{notice.text}</p>:null}
  <p className="mt-2 text-xs text-muted">Berkas dengan nol catatan tetap memiliki header. Jumlah baris di CSV adalah hasil rentang ekspor, bukan jumlah pada halaman riwayat saat ini.</p>
 </section>;
}
