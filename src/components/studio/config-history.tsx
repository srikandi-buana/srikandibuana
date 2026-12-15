import Link from 'next/link';
import {ConfigHistoryExport} from '@/components/studio/config-history-export';
import {ConfigRollbackButton} from '@/components/studio/config-rollback-button';
import {CONFIG_HISTORY_KINDS,configHistoryLabel,historyHref} from '@/lib/studio-history-schema';
import type {ConfigHistoryResult} from '@/lib/studio-history';
import {defaultHistoryExportDates} from '@/lib/studio-history-csv';
export function ConfigHistory({result}:{result:ConfigHistoryResult}){
 const {filter,events,nextCursor,error,unavailable}=result;
 const isPage=!!filter.cursorId;
 const exportDates=defaultHistoryExportDates(filter);
 return <section id="riwayat-konfigurasi" className="mt-5 scroll-mt-24 rounded-xl border border-line bg-white p-4 sm:p-5" aria-labelledby="history-heading">
  <h2 id="history-heading" className="text-base font-semibold">Riwayat perubahan konfigurasi</h2>
  <p className="mt-2 text-sm text-muted">Riwayat perubahan pengaturan situs, profil, kebijakan, halaman login, tema, kepadatan, layout Beranda, dan konfigurasi workflow. Hanya metadata ditampilkan; bukan isi konfigurasi, kredensial, snapshot pemulihan, atau bukti deployment. Setiap entri dapat dikembalikan ke keadaan sebelum perubahan sebagai versi baru yang diaudit. Waktu dalam WIB.</p>
  <form method="get" action="/studio/rilis#riwayat-konfigurasi" className="mt-4 flex min-w-0 flex-wrap items-end gap-3">
   <label className="min-w-0 flex-1 text-sm">Jenis konfigurasi<select aria-label="Jenis konfigurasi" name="kind" className="sb-input mt-1" defaultValue={filter.kind}><option value="all">Semua konfigurasi</option>{CONFIG_HISTORY_KINDS.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
   <label className="min-w-0 text-sm">Dari tanggal<input className="sb-input mt-1" type="date" name="from" defaultValue={filter.from} min="1900-01-01" max="2199-12-31"/></label>
   <label className="min-w-0 text-sm">Sampai tanggal<input className="sb-input mt-1" type="date" name="to" defaultValue={filter.to} min="1900-01-01" max="2199-12-31"/></label>
   <button className="sb-btn sb-btn-primary">Terapkan filter</button><Link className="sb-btn sb-btn-outline" href="/studio/rilis#riwayat-konfigurasi">Reset filter</Link>
  </form>
  {error?<p role="alert" className="mt-4 text-sm text-danger">{error}</p>:unavailable?<p role="alert" className="mt-4 text-sm text-danger">Riwayat tidak dapat dimuat. Ini bukan riwayat kosong. Muat ulang setelah layanan pulih.</p>:events.length?<>
   <p className="mt-4 text-xs text-muted">Menampilkan {events.length} catatan{isPage?' pada halaman lanjutan':''}. Referensi akun adalah potongan ID, bukan nama atau alamat email.</p>
   <ol className="mt-3 divide-y divide-line" aria-label="Catatan perubahan konfigurasi">{events.map(event=><li key={event.id} className="min-w-0 py-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2"><strong>{configHistoryLabel(event.action)}</strong><time dateTime={event.occurred_at} className="text-xs text-muted">{event.display_time} WIB</time></div>
    <p className="mt-1 break-words text-xs text-muted">{event.actor_ref?'Referensi akun …'+event.actor_ref:'Akun tidak tercatat / sudah dihapus'} · Referensi audit <code>{event.id}</code></p>
    <ConfigRollbackButton auditId={event.id} />
   </li>)}</ol>
  </>:<p className="mt-4 text-sm text-muted">{isPage?'Tidak ada catatan berikutnya untuk filter ini.':'Belum ada catatan yang cocok dengan filter ini. Ini bukan berarti belum pernah ada perubahan.'}</p>}
  {!error&&!unavailable&&(isPage||nextCursor)?<nav aria-label="Paginasi riwayat konfigurasi" className="mt-4 flex flex-wrap gap-2">{isPage?<Link className="sb-btn sb-btn-outline" href={historyHref(filter)}>Kembali ke awal</Link>:null}{nextCursor?<Link className="sb-btn sb-btn-outline" href={historyHref(filter,nextCursor)}>Catatan lebih lama</Link>:null}</nav>:null}
  <ConfigHistoryExport kind={filter.kind} from={exportDates.from} to={exportDates.to} unavailable={unavailable} />
 </section>;
}
