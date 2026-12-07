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
  throw new Error('Email brand requires a trusted HTTPS origin');
 return origin.origin;
}

function mixHex(base: string, target: string, amount: number): string {
  const parse = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const from = parse(base), to = parse(target);
  return "#" + from.map((v, i) => Math.round(v + (to[i] - v) * amount).toString(16).padStart(2, "0")).join("");
}

/** Skema warna email — semua diturunkan dari primary_color/accent_color pada
 *  pengaturan email (dapat dikonfigurasi), sehingga klien email yang tidak
 *  mendukung var() tetap mengikuti warna organisasi. */
export function emailColorScheme(settings?: Partial<ActivityEmailSettings>) {
  const s = normalizeActivityEmailSettings(settings);
  const p = s.primary_color, a = s.accent_color;
  return {
    headerBg: p,
    headerTitle: mixHex(a, "#ffffff", 0.45),
    headerSub: mixHex(p, "#ffffff", 0.8),
    bodyBg: mixHex(p, "#ffffff", 0.95),
    panelBg: mixHex(p, "#ffffff", 0.96),
    panelBorder: mixHex(p, "#ffffff", 0.87),
    ink: mixHex(p, "#ffffff", 0.1),
    muted: mixHex(p, "#ffffff", 0.32),
    footerBg: mixHex(p, "#ffffff", 0.97),
    footerStrong: mixHex(p, "#ffffff", 0.12),
    link: mixHex(p, "#ffffff", 0.16),
    categoryLabel: mixHex(p, "#ffffff", 0.28),
    buttonBg: p,
    buttonText: "#ffffff",
    accent: a,
  };
}

export function emailBrandText(origin:string,settings?:Partial<ActivityEmailSettings>) {
 const s=normalizeActivityEmailSettings(settings);
 return `${EMAIL_BRAND.legalName}\n${s.tagline}\n${s.footer}\nWebsite: ${emailBrandOrigin(origin)}`;
}

/** contentHtml/footerHtml must be internal markup with escaped dynamic values, never user HTML. */
export function brandedEmailFrame(data:{origin:string;preheader:string;category:string;contentHtml:string;footerHtml:string;settings?:Partial<ActivityEmailSettings>}) {
 const s=normalizeActivityEmailSettings(data.settings),e=escapeEmailHtml,c=emailColorScheme(data.settings);
 const origin=emailBrandOrigin(data.origin);
 const logo=origin+EMAIL_BRAND.logoPath;
 return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(EMAIL_BRAND.name)} — ${e(data.category)}</title></head><body style="margin:0;background:${c.bodyBg};font-family:Arial,Helvetica,sans-serif;color:${c.ink}"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${e(data.preheader)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid ${c.panelBorder}"><tr><td style="background:${c.headerBg};padding:26px 24px;border-top:5px solid ${c.accent}"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td width="62" valign="middle"><a href="${e(origin)}" style="text-decoration:none"><img src="${e(logo)}" alt="Logo Srikandi Buana" width="48" height="48" style="display:block;border:0;object-fit:contain;color:${c.headerTitle};font-size:10px"></a></td><td valign="middle"><p style="margin:0;color:${c.headerTitle};font-size:16px;font-weight:bold;letter-spacing:2px;line-height:1.5">SRIKANDI BUANA</p><p style="margin:5px 0 0;color:${c.headerSub};font-size:11px;line-height:1.6;overflow-wrap:anywhere">${e(s.tagline)}</p>${s.sender_name!==EMAIL_BRAND.name?`<p style="margin:4px 0 0;color:${c.headerSub};font-size:10px">${e(s.sender_name)}</p>`:''}</td></tr></table></td></tr><tr><td style="padding:28px 24px"><p style="margin:0 0 14px;font-size:10px;color:${c.categoryLabel};letter-spacing:2px;font-weight:bold">${e(data.category)}</p>${data.contentHtml}</td></tr><tr><td style="padding:22px 24px;background:${c.footerBg};border-top:1px solid ${c.panelBorder};font-size:11px;line-height:1.8;color:${c.muted}"><p style="margin:0 0 6px;font-weight:bold;color:${c.footerStrong}">${e(EMAIL_BRAND.legalName)}</p><p style="margin:0 0 12px;overflow-wrap:anywhere">${e(s.footer)}</p>${data.footerHtml}<p style="margin:14px 0 0"><a href="${e(origin)}" style="color:${c.link};text-decoration:underline">Website Srikandi Buana</a> · Email otomatis</p></td></tr></table></td></tr></table></body></html>`;
}
