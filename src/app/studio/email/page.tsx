import Link from 'next/link';
import {requireRoles} from '@/lib/session';
import {getV9Sql,rowsFromResult} from '@/lib/db';
import {memberMailConfiguration} from '@/lib/member-activation-email';
import {normalizeActivityEmailSettings,type ActivityEmailSettings} from '@/lib/activity-email-settings';
import {EmailControlsEditor,EmailTestForm,EmailRetryForm} from '@/components/studio/email-controls';
export const metadata={title:'Surel & Notifikasi — Studio'};
export const dynamic='force-dynamic';
const states:Record<string,string>={pending:'Menunggu',sending:'Sedang diproses',accepted:'Diterima SMTP',skipped:'Dilewati',failed:'Gagal'};
const kinds:Record<string,string>={assigned:'Tugas baru',status:'Perubahan status',agenda:'Undangan agenda',reminder:'Pengingat'};
export default async function EmailStudioPage({searchParams}:{searchParams:Promise<{state?:string}>}){
 const identity=await requireRoles(['platform_admin','organization_admin']);
 const query=await searchParams;const filter=query.state&&Object.hasOwn(states,query.state)?query.state:'';
 let configReady=false,origin='https://example.invalid';
 try{origin=memberMailConfiguration().origin;configReady=true;}catch{/* Never return secrets or raw configuration errors. */}
 const cronReady=Boolean(process.env.CRON_SECRET&&process.env.CRON_SECRET.length>=32);
 let unavailable=false,revision=0;let settings=normalizeActivityEmailSettings(null);
 let jobs:{id:string;kind:string;state:string;attempts:number;created_at:string;accepted_at:string|null;available_at:string;email:string}[]=[];
 let counts:{state:string;count:string}[]=[];let lastTest:{state:string;requested_at:string}|undefined;
 try{
  const sql=getV9Sql();
  const [saved,queue,totals,test]=await Promise.all([
   sql`SELECT settings,revision FROM v9.activity_email_settings WHERE organization_id=${identity.organizationId}`,
   sql`SELECT q.id::text,q.kind,q.state,q.attempts,q.created_at::text,q.accepted_at::text,q.available_at::text,u.email
    FROM v9.activity_email_outbox q JOIN v9.user_accounts u ON u.id=q.user_id
    WHERE q.organization_id=${identity.organizationId} AND (${filter}::text='' OR q.state=${filter}) ORDER BY q.created_at DESC LIMIT 30`,
   sql`SELECT state,count(*)::text AS count FROM v9.activity_email_outbox WHERE organization_id=${identity.organizationId} GROUP BY state`,
   sql`SELECT state,requested_at::text FROM v9.activity_email_tests WHERE organization_id=${identity.organizationId} AND user_id=${identity.userId}`,
  ]);
  const row=rowsFromResult<{settings:ActivityEmailSettings;revision:number}>(saved)[0];settings=normalizeActivityEmailSettings(row?.settings);revision=row?.revision??0;
  jobs=rowsFromResult(queue);counts=rowsFromResult(totals);lastTest=rowsFromResult<{state:string;requested_at:string}>(test)[0];
 }catch{unavailable=true;}
 const box='rounded-xl border border-line bg-white p-4 sm:p-6';
 const date=(s:string)=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(s));
 const masked=(s:string)=>s.replace(/^(.).*(@.*)$/,'$1•••$2');
 return <div className="min-w-0 space-y-6 p-4 sm:p-6"><header><p className="text-xs font-bold uppercase tracking-widest text-muted">Studio Pengelola</p><h1 className="mt-2 text-2xl font-bold">Surel & Notifikasi</h1><p className="mt-2 max-w-3xl text-sm text-muted">Atur surel aktivitas organisasi, pratinjau templat, dan pantau pengiriman. Diterima SMTP bukan bukti masuk kotak masuk.</p></header>
 <section className={`${box} space-y-4`}><h2 className="text-lg font-bold">Kesiapan layanan</h2><div className="grid gap-3 sm:grid-cols-3">{[['Gmail SMTP & origin',configReady?'Konfigurasi lengkap secara format':'Belum lengkap / format tidak valid'],['Rahasia penjadwal (cron)',cronReady?'Tersedia (nilai disembunyikan)':'Belum tersedia / kurang dari 32 karakter'],['Basis data surel',unavailable?'Belum tersedia / migrasi belum lengkap':'Tabel pengaturan dan antrean dapat dibaca']].map(([k,v])=><div key={k} className="rounded-lg bg-slate-50 p-3"><h3 className="text-xs font-semibold text-muted">{k}</h3><p className="mt-2 text-sm font-semibold">{v}</p></div>)}</div><p className="text-xs leading-relaxed text-muted">Kelengkapan format bukan bukti kredensial valid. Rahasia hanya melalui lingkungan server: GMAIL_USER, GMAIL_APP_PASSWORD, MEMBER_ACTIVATION_ORIGIN dan CRON_SECRET. Tidak ada nilai rahasia yang ditampilkan atau disimpan melalui formulir ini.</p><p className="text-xs leading-relaxed text-muted">Jadwal bawaan worker: sekali sehari pukul 08.00 WIB (sesuai batas paket Vercel Hobby), maksimal 5 pesan per proses. Cron Vercel hanya berjalan di produksi, bukan pada pratinjau. Untuk pengiriman lebih sering diperlukan penjadwal eksternal atau paket yang mendukung. Halaman ini tidak mengubah jadwal cron dan tidak membuktikan penjadwal sedang berjalan.</p><Link href="/studio/email" className="text-sm underline">Muat ulang status</Link></section>
 {unavailable?<section className={box}><p role="alert">Pengaturan surel belum dapat dimuat. Periksa koneksi basis data dan terapkan migrasi 0048 serta 0049 sebelum menggunakan kontrol ini. Penyimpanan dan surel uji dinonaktifkan pada halaman ini.</p></section>:<><EmailControlsEditor settings={settings} revision={revision} origin={origin}/><section className={`${box} space-y-3`}><h2 className="text-lg font-bold">Uji pengiriman nyata</h2><EmailTestForm/>{lastTest&&<p className="text-xs text-muted">Uji terakhir akun Anda: {states[lastTest.state]} · {date(lastTest.requested_at)} WIB</p>}</section>
 <section className={`${box} space-y-4`}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Antrean & riwayat pengiriman</h2><Link href="/studio/email" className="text-sm underline">Segarkan</Link></div><div className="flex flex-wrap gap-2">{Object.entries(states).map(([key,label])=><Link key={key} href={'/studio/email?state='+key} className={`rounded-lg border px-3 py-2 text-xs ${filter===key?'border-green-700 bg-green-50':'border-line'}`}>{label}: {counts.find(c=>c.state===key)?.count||'0'}</Link>)}<Link href="/studio/email" className="px-3 py-2 text-xs underline">Semua</Link></div><p className="text-xs text-muted">30 kiriman terbaru sesuai penyaring, khusus organisasi ini. Penerima ditampilkan tersamarkan. Jam dalam WIB. Riwayat surel aktivasi akun terpisah dari antrean aktivitas.</p>{!jobs.length?<p className="text-sm">Belum ada kiriman sesuai penyaring.</p>:<ul className="space-y-3">{jobs.map(job=><li key={job.id} className="min-w-0 rounded-lg border border-line p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="text-sm font-semibold">{kinds[job.kind]||job.kind} · {states[job.state]}</h3><span className="text-xs text-muted">Percobaan {job.attempts}/5</span></div><p className="mt-2 break-all text-xs text-muted">{masked(job.email)} · {date(job.created_at)} WIB</p><p className="mt-1 break-all font-mono text-[11px] text-muted">{job.id}</p>{job.accepted_at&&<p className="mt-1 text-xs text-muted">Diterima SMTP: {date(job.accepted_at)} WIB — bukan bukti kotak masuk.</p>}{job.state==='pending'&&<p className="mt-1 text-xs text-muted">Paling cepat diproses: {date(job.available_at)} WIB{!settings.enabled?' · Pengiriman sedang dijeda':''}</p>}{job.state==='skipped'&&<p className="mt-1 text-xs text-muted">Dilewati karena sumber/penerima/preferensi atau kebijakan tidak lagi memenuhi syarat.</p>}{job.state==='failed'&&<EmailRetryForm id={job.id}/>}</li>)}</ul>}</section></>}
 </div>;
}
