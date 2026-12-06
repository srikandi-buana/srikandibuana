import 'server-only';
import nodemailer from 'nodemailer';
import {brandedEmailFrame,emailBrandText,escapeEmailHtml, emailColorScheme} from '@/lib/email-branding';

/** Only trusted server environment determines credentials and link origin. Never use request Host. */
export function memberMailConfiguration(env: NodeJS.ProcessEnv = process.env) {
  const user = (env.GMAIL_USER || env.SMTP_USER || env.EMAIL_USER || '').trim();
  const password = (env.GMAIL_APP_PASSWORD || env.SMTP_PASSWORD || env.SMTP_PASS || env.EMAIL_PASS || '').replace(/\s/g, '');
  const port = Number(env.SMTP_PORT || '465');
  const rawOrigin = env.MEMBER_ACTIVATION_ORIGIN || '';
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(user) || !password || ![465, 587].includes(port) || !rawOrigin)
    throw new Error('Member mail configuration is incomplete');
  const origin = new URL(rawOrigin);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash)
    throw new Error('Member activation origin must be a trusted HTTPS origin');
  return { user, password, port, origin: origin.origin };
}

export function memberActivationMessage(to: string, token: string, origin: string) {
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) || to.length > 254 || !/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid activation message');
  const url = `${origin}/aktivasi-anggota/${token}`;
  const e=escapeEmailHtml;
  const c = emailColorScheme();
  return {
    to,
    subject: 'Verifikasi email & aktivasi portal anggota — Srikandi Buana',
    text: `Sekretariat Srikandi Buana mengundang Anda mengaktifkan portal anggota.\n\nBuka tautan berikut untuk memverifikasi akses email dan membuat kata sandi sendiri:\n${url}\n\nTautan berlaku 48 jam sejak undangan dibuat dan hanya sekali pakai. Link lama tidak berlaku jika undangan baru dikirim.\n\nJika Anda tidak mengajukan atau tidak mengenali undangan ini, jangan buka tautannya dan hubungi Sekretariat. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. Aktivasi tidak memerlukan pembayaran.\n\n${emailBrandText(origin)}`,
    html: brandedEmailFrame({origin,preheader:'Verifikasi email dan buat kata sandi sendiri. Tautan berlaku 48 jam, sekali pakai.',category:'AKTIVASI PORTAL ANGGOTA',
      contentHtml:`<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Selamat datang di portal anggota.</h1><p style="font-size:15px;line-height:1.8">Sekretariat Srikandi Buana mengundang Anda memverifikasi akses email dan membuat kata sandi sendiri.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:${c.panelBg};border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Tautan berlaku <strong>48 jam</strong> sejak undangan dibuat dan hanya <strong>sekali pakai</strong>. Link lama tidak berlaku jika undangan baru dikirim.</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0"><tr><td style="border-radius:8px;background:${c.buttonBg}"><a href="${e(url)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-weight:bold">Verifikasi email &amp; aktifkan akun →</a></td></tr></table><p style="font-size:12px;line-height:1.8;color:${c.muted};word-break:break-all">Jika tombol tidak terbuka, salin tautan ini:<br>${e(url)}</p>`,
      footerHtml:'<p style="margin:0">Tidak mengenali undangan ini? Abaikan tautannya dan hubungi Sekretariat. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. <strong>Aktivasi tidak memerlukan pembayaran.</strong></p>',
    }),
  };
}

/** SMTP acceptance is not proof of inbox delivery. Never log the message, token or transport error. */
export async function sendMemberActivationEmail(to: string, token: string): Promise<boolean> {
  const config = memberMailConfiguration();
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: config.port, secure: config.port === 465,
    requireTLS: true, tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    logger: false, debug: false,
  });
  try {
    const message = memberActivationMessage(to, token, config.origin);
    const result = await transport.sendMail({ ...message, from: { name: 'Sekretariat Srikandi Buana', address: config.user } });
    return result.accepted.some(address => address.toLowerCase() === to.toLowerCase()) && result.rejected.length === 0;
  } catch {
    console.warn('[member-mail] SMTP did not confirm acceptance');
    return false;
  } finally { transport.close(); }
}
