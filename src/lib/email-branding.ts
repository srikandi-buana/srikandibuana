import {normalizeActivityEmailSettings, type ActivityEmailSettings} from '@/lib/activity-email-settings';

export const EMAIL_BRAND = {
 name:'Srikandi Buana',
 legalName:'Kelompok Wanita Tani Srikandi Buana',
 tagline:'Perempuan tani. Penggerak kemandirian.',
 logoPath:'/brand/mark.png',
};
export const escapeEmailHtml = (s:string) => s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

/** First-party image and home links only. Never derive identity URLs from request Host. */
export function emailBrandOrigin(raw:string) {
 const origin=new URL(raw);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)
  throw new Error('Surel brand requires a trusted HTTPS origin');
 return origin.origin;
}
export function emailBrandText(origin:string,settings?:Partial<ActivityEmailSettings>) {
 const s=normalizeActivityEmailSettings(settings);
 return `${EMAIL_BRAND.legalName}\n${s.tagline}\n${s.footer}\nWebsite: ${emailBrandOrigin(origin)}`;
}

/** contentHtml/footerHtml must be internal markup with escaped dynamic values, never user HTML. */
export function brandedEmailFrame(data:{origin:string;preheader:string;category:string;contentHtml:string;footerHtml:string;settings?:Partial<ActivityEmailSettings>}) {
 const s=normalizeActivityEmailSettings(data.settings),e=escapeEmailHtml;
 const origin=emailBrandOrigin(data.origin);
 const logo=origin+EMAIL_BRAND.logoPath;
 return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(EMAIL_BRAND.name)} — ${e(data.category)}</title></head><body style="margin:0;background:#f2f5f1;font-family:Arial,Helvetica,sans-serif;color:#20382c"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${e(data.preheader)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #dce5dc"><tr><td style="background:${s.primary_color};padding:26px 24px;border-top:5px solid ${s.accent_color}"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td width="62" valign="middle"><a href="${e(origin)}" style="text-decoration:none"><img src="${e(logo)}" alt="Logo Srikandi Buana" width="48" height="48" style="display:block;border:0;object-fit:contain;color:#ead49b;font-size:10px"></a></td><td valign="middle"><p style="margin:0;color:#ead49b;font-size:16px;font-weight:bold;letter-spacing:2px;line-height:1.5">SRIKANDI BUANA</p><p style="margin:5px 0 0;color:#d4e3d8;font-size:11px;line-height:1.6;overflow-wrap:anywhere">${e(s.tagline)}</p>${s.sender_name!==EMAIL_BRAND.name?`<p style="margin:4px 0 0;color:#d4e3d8;font-size:10px">${e(s.sender_name)}</p>`:''}</td></tr></table></td></tr><tr><td style="padding:28px 24px"><p style="margin:0 0 14px;font-size:10px;color:#58765c;letter-spacing:2px;font-weight:bold">${e(data.category)}</p>${data.contentHtml}</td></tr><tr><td style="padding:22px 24px;background:#f8faf7;border-top:1px solid #e3e9df;font-size:11px;line-height:1.8;color:#647368"><p style="margin:0 0 6px;font-weight:bold;color:#254b35">${e(EMAIL_BRAND.legalName)}</p><p style="margin:0 0 12px;overflow-wrap:anywhere">${e(s.footer)}</p>${data.footerHtml}<p style="margin:14px 0 0"><a href="${e(origin)}" style="color:#205c3e;text-decoration:underline">Situs Web Srikandi Buana</a> · Surel otomatis</p></td></tr></table></td></tr></table></body></html>`;
}
