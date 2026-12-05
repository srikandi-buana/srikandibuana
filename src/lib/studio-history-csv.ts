import {configHistoryLabel,type HistoryFilter} from '@/lib/studio-history-schema';
import type {ConfigHistoryEvent} from '@/lib/studio-history';
export const HISTORY_EXPORT_MAX_ROWS=500;
export const HISTORY_EXPORT_MAX_DAYS=31;
export function historyExportRangeError(filter:HistoryFilter):string|null{
 if(!filter.from||!filter.to)return 'Tanggal awal dan akhir wajib diisi untuk ekspor.';
 if(filter.cursorId||filter.cursorTime)return 'Ekspor tidak menggunakan cursor halaman. Pilih rentang tanggal.';
 const days=(Date.parse(filter.to)-Date.parse(filter.from))/86400000+1;
 if(days<1||days>HISTORY_EXPORT_MAX_DAYS)return 'Rentang ekspor maksimal 31 hari, termasuk tanggal awal dan akhir.';
 return null;
}
// RFC 4180 quoting is not sufficient to stop spreadsheet formula evaluation.
export function csvCell(value:string):string{
 const safe=/^[\t\r\n]|^[\s\uFEFF]*[=+\-@]/.test(value)?"'"+value:value;
 return '"'+safe.replaceAll('"','""')+'"';
}
export function configHistoryCsv(events:ConfigHistoryEvent[]):string{
 if(events.length>HISTORY_EXPORT_MAX_ROWS)throw Error('EXPORT_LIMIT_EXCEEDED');
 const rows=[['Referensi audit','Jenis konfigurasi','Waktu WIB','Waktu UTC','Referensi akun (8 karakter terakhir)'],
  ...events.map(event=>[event.id,configHistoryLabel(event.action),event.display_time+' WIB',event.occurred_at,event.actor_ref?'Akun …'+event.actor_ref:'Tidak tercatat / sudah dihapus'])];
 return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
export function defaultHistoryExportDates(filter:HistoryFilter,now=Date.now()){
 const today=new Date(now+7*3600000).toISOString().slice(0,10);
 return {from:filter.from||new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10),to:filter.to||today};
}
