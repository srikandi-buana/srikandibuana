import {normalizeActivityEmailSettings, type ActivityEmailSettings} from '@/lib/activity-email-settings';
import {brandedEmailFrame,emailBrandText,escapeEmailHtml,EMAIL_BRAND} from '@/lib/email-branding';
export const escapeMailHtml=escapeEmailHtml;
export function activityEmailMessage(data: {source_type?: string; kind: string; title: string; reference: string; status: string; date: string | null; location?: string | null; origin: string; settings?: Partial<ActivityEmailSettings>}) {
 const e=escapeEmailHtml,settings=normalizeActivityEmailSettings(data.settings);
 const labels: Record<string,string>={assigned:'Ada tugas baru untuk Anda',status:'Pembaruan aktivitas Anda',reminder:'Pengingat jadwal & tenggat',agenda:'Undangan agenda untuk Anda'};
 const heading=labels[data.kind] || 'Pembaruan Srikandi Buana';
 const url=new URL(data.source_type==='meeting'?'/app/agenda-saya':'/app/notifikasi',data.origin).href;
 const preferences=new URL('/app/preferensi-email',data.origin).href;
 const statusLabel: Record<string,string>={belum:'Belum dikerjakan',proses:'Sedang dikerjakan',selesai:'Selesai',dibatalkan:'Dibatalkan',scheduled:'Terjadwal',completed:'Terlaksana',cancelled:'Dibatalkan'};
 const rows=[['Referensi',data.reference],['Status',statusLabel[data.status]||data.status],['Tanggal (WIB)',data.date || 'Belum ditentukan'],...(data.location ? [['Lokasi / waktu',data.location]] : [])];
 return {
 subject:`${heading} — ${EMAIL_BRAND.name}`,
 text:`${heading}\n${data.title}\n${rows.map(r=>r.join(': ')).join('\n')}\n\nBuka portal: ${url}\nSilakan masuk terlebih dahulu. Informasi terbaru di portal menjadi acuan.\nPreferensi surel: ${preferences}\n\n${emailBrandText(data.origin,settings)}`,
 html:brandedEmailFrame({origin:data.origin,settings,preheader:`${heading}. Lihat detail aktivitas Anda di portal.`,category:data.kind==='agenda'?'UNDANGAN AGENDA':data.kind==='reminder'?'PENGINGAT AKTIVITAS':'NOTIFIKASI AKTIVITAS',
 contentHtml:`<h1 style="font-size:26px;line-height:1.3;margin:0 0 16px">${e(heading)}</h1><p style="font-size:17px;line-height:1.6;margin-bottom:24px;overflow-wrap:anywhere">${e(data.title)}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7f2;border-radius:10px">${rows.map(([k,v])=>`<tr><td style="padding:12px;border-bottom:1px solid #e2e9df;font-size:12px;color:#617064">${e(k)}</td><td style="padding:12px;border-bottom:1px solid #e2e9df;font-size:13px;font-weight:bold;overflow-wrap:anywhere">${e(v)}</td></tr>`).join('')}</table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0"><tr><td style="border-radius:8px;background:${settings.primary_color}"><a href="${e(url)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-weight:bold">${e(settings.cta_label)} →</a></td></tr></table><p style="font-size:12px;line-height:1.7;color:#647368">Silakan masuk terlebih dahulu. Jadwal dan status dapat berubah; informasi terbaru di portal menjadi acuan.</p><p style="font-size:11px;line-height:1.7;word-break:break-all;color:#647368">Tombol tidak terbuka? ${e(url)}</p>`,
 footerHtml:`<p style="margin:0">Surel otomatis untuk penerima aktivitas terkait. Jangan bagikan informasi internal.<br><a href="${e(preferences)}" style="color:#205c3e">Kelola preferensi surel aktivitas</a></p>`,
 }),
 };
}
