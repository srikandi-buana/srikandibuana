import type { Metadata } from 'next';
import {requireIdentity} from '@/lib/session';
export const metadata: Metadata = { title: 'Agenda Saya' };
import {getV9Sql,rowsFromResult} from '@/lib/db';
export default async function MyAgendaPage(){
 const identity=await requireIdentity();let unavailable=false;
 let meetings:{id:string;title:string;date:string;time_label:string|null;location:string|null;status:string}[]=[];
 try {const sql=getV9Sql();meetings=rowsFromResult(await sql`SELECT m.id::text,m.title,to_char(m.meeting_date,'YYYY-MM-DD') AS date,m.time_label,m.location,m.status
 FROM v9.secretariat_meetings m JOIN v9.meeting_email_recipients r ON r.meeting_id=m.id AND r.organization_id=m.organization_id
 WHERE r.user_id=${identity.userId} AND m.organization_id=${identity.organizationId}
 AND EXISTS(SELECT 1 FROM v9.memberships ms JOIN v9.user_accounts u ON u.person_id=ms.person_id
 WHERE u.id=${identity.userId} AND u.status='active' AND ms.organization_id=m.organization_id AND ms.status='active'
 AND (ms.valid_from IS NULL OR ms.valid_from<=(now() AT TIME ZONE 'Asia/Jakarta')::date) AND (ms.valid_until IS NULL OR ms.valid_until>=(now() AT TIME ZONE 'Asia/Jakarta')::date))
 ORDER BY m.meeting_date DESC LIMIT 100`);}catch{unavailable=true;}
 return <main className="mx-auto max-w-3xl space-y-4 p-5"><h1 className="text-2xl font-bold">Agenda saya</h1><p className="text-sm text-muted">Agenda yang mengundang akun Anda secara langsung. Tanggal dan waktu menggunakan WIB.</p>{unavailable?<p role="alert">Agenda belum dapat dimuat.</p>:!meetings.length?<p>Belum ada undangan agenda.</p>:meetings.map(m=><article key={m.id} className="space-y-2 rounded-xl border border-line bg-white p-5"><h2 className="font-bold">{m.title}</h2><p>{m.date} · {m.time_label||'Waktu menyusul'}</p><p>{m.location||'Lokasi menyusul'}</p><p className="text-sm font-semibold">{({scheduled:'Terjadwal',completed:'Terlaksana',cancelled:'Dibatalkan'})[m.status]||m.status}</p></article>)}<a href="/app/notifikasi" className="text-sm underline">Kembali ke notifikasi</a></main>;
}
