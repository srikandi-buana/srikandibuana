import 'server-only';
import nodemailer from 'nodemailer';
import { brandedEmailFrame, emailBrandText, escapeEmailHtml, emailColorScheme} from '@/lib/email-branding';
import { memberMailConfiguration } from '@/lib/member-activation-email';

/**
 * Email pengaturan ulang kata sandi (alur "Lupa sandi"). Tautan sekali pakai,
 * berlaku 2 jam; token mentah hanya dikirim ke email pemilik akun dan tidak
 * pernah dicatat. Permintaan yang tidak dikenal tidak dibedakan dari yang
 * dikenal (tidak membocorkan keberadaan akun).
 */
export function passwordResetMessage(to: string, token: string, origin: string) {
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) || to.length > 254 || !/^[a-f0-9]{64}$/.test(token)) {
    throw new Error('Invalid password reset message');
  }
  const url = `${origin}/reset-sandi/${token}`;
  const e = escapeEmailHtml;
  const c = emailColorScheme();
  return {
    to,
    subject: 'Pengaturan ulang kata sandi — Srikandi Buana',
    text: `Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda.\n\nBuka tautan berikut untuk membuat kata sandi baru:\n${url}\n\nTautan berlaku 2 jam dan hanya sekali pakai. Jika Anda tidak merasa meminta pengaturan ulang, abaikan email ini — kata sandi Anda tidak berubah — dan segera hubungi Sekretariat bila ragu. Petugas tidak pernah meminta kata sandi Anda.\n\n${emailBrandText(origin)}`,
    html: brandedEmailFrame({
      origin,
      preheader: 'Tautan pengaturan ulang kata sandi akun Anda. Berlaku 2 jam, sekali pakai.',
      category: 'KEAMANAN AKUN',
      contentHtml: `<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Pengaturan ulang kata sandi</h1><p style="font-size:15px;line-height:1.8">Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda. Buka tautan berikut untuk membuat kata sandi baru.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:${c.panelBg};border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Tautan berlaku <strong>2 jam</strong> dan hanya <strong>sekali pakai</strong>.</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0"><tr><td style="border-radius:8px;background:${c.buttonBg}"><a href="${e(url)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-bold">Atur ulang kata sandi →</a></td></tr></table><p style="font-size:12px;line-height:1.8;color:${c.muted};word-break:break-all">Jika tombol tidak terbuka, salin tautan ini:<br>${e(url)}</p>`,
      footerHtml: '<p style="margin:0">Tidak merasa meminta pengaturan ulang? Abaikan email ini — kata sandi Anda tidak berubah — dan hubungi Sekretariat bila ragu. <strong>Petugas tidak pernah meminta kata sandi Anda.</strong></p>',
    }),
  };
}

/** SMTP acceptance is not proof of inbox delivery. Never log the message, token or transport error. */
export async function sendPasswordResetEmail(to: string, token: string): Promise<boolean> {
  const config = memberMailConfiguration();
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: config.port, secure: config.port === 465,
    requireTLS: true, tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    logger: false, debug: false,
  });
  try {
    const message = passwordResetMessage(to, token, config.origin);
    const result = await transport.sendMail({ ...message, from: { name: 'Sekretariat Srikandi Buana', address: config.user } });
    return result.accepted.some(address => address.toLowerCase() === to.toLowerCase()) && result.rejected.length === 0;
  } catch {
    console.warn('[password-reset-mail] SMTP did not confirm acceptance');
    return false;
  } finally { transport.close(); }
}
