import 'server-only';
import nodemailer from 'nodemailer';
import {brandedEmailFrame,emailBrandText,escapeEmailHtml, emailColorScheme} from '@/lib/email-branding';
import {memberMailConfiguration} from '@/lib/member-activation-email';

/**
 * Email verifikasi pendaftaran (langkah 1 formulir berjenjang).
 * Tautan sekali pakai, berlaku 48 jam; setelah diverifikasi pendaftar OTOMATIS
 * menjadi anggota dengan No ID (KWT-YYYY-NNNN) otomatis dan tercatat di
 * komunitas (keputusan pengguna 2026-11-30). Pengajuan hanya untuk
 * institusi/mitra (NGO, pemerintah, yayasan, dsb.).
 */
export function communityRegistrationMessage(to: string, token: string, origin: string) {
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) || to.length > 254 || !/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid community registration message');
  const url = `${origin}/verifikasi-email/${token}`;
  const e=escapeEmailHtml;
  const c = emailColorScheme();
  return {
    to,
    subject: 'Verifikasi email pendaftaran — Srikandi Buana',
    text: `Terima kasih telah mendaftar di Srikandi Buana.\n\nBuka tautan berikut untuk memverifikasi alamat email Anda:\n${url}\n\nTautan berlaku 48 jam dan hanya sekali pakai. Setelah diverifikasi, Anda menjadi anggota Srikandi Buana dan memperoleh No ID anggota otomatis — akses dasbor, komunitas, dan forum langsung terbuka. Bila Anda mewakili lembaga, NGO, pemerintah, yayasan, atau mitra baru, keterlibatan kelembagaan diajukan terpisah lewat jalur Mitra.\n\nJika Anda tidak merasa mendaftar, jangan buka tautannya dan hubungi Sekretariat. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. Pendaftaran tidak memerlukan pembayaran.\n\n${emailBrandText(origin)}`,
    html: brandedEmailFrame({origin,preheader:'Verifikasi alamat email pendaftaran Anda. Tautan berlaku 48 jam, sekali pakai.',category:'PENDAFTARAN',
      contentHtml:`<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Verifikasi email pendaftaran Anda.</h1><p style="font-size:15px;line-height:1.8">Terima kasih telah mendaftar di Srikandi Buana. Buka tautan berikut untuk memverifikasi alamat email Anda.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:${c.panelBg};border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Tautan berlaku <strong>48 jam</strong> dan hanya <strong>sekali pakai</strong>. Setelah diverifikasi, Anda <strong>menjadi anggota Srikandi Buana dan memperoleh No ID anggota otomatis</strong> — akses dasbor, komunitas, dan forum langsung terbuka. Bila Anda mewakili lembaga, NGO, pemerintah, yayasan, atau mitra baru, keterlibatan kelembagaan diajukan terpisah lewat jalur Mitra.</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0"><tr><td style="border-radius:8px;background:${c.buttonBg}"><a href="${e(url)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-bold">Verifikasi email sekarang →</a></td></tr></table><p style="font-size:12px;line-height:1.8;color:${c.muted};word-break:break-all">Jika tombol tidak terbuka, salin tautan ini:<br>${e(url)}</p>`,
      footerHtml:'<p style="margin:0">Tidak merasa mendaftar? Abaikan tautannya dan hubungi Sekretariat. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. <strong>Pendaftaran tidak memerlukan pembayaran.</strong></p>',
    }),
  };
}

/** SMTP acceptance is not proof of inbox delivery. Never log the message, token or transport error. */
export async function sendCommunityRegistrationEmail(to: string, token: string): Promise<boolean> {
  const config = memberMailConfiguration();
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: config.port, secure: config.port === 465,
    requireTLS: true, tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    logger: false, debug: false,
  });
  try {
    const message = communityRegistrationMessage(to, token, config.origin);
    const result = await transport.sendMail({ ...message, from: { name: 'Sekretariat Srikandi Buana', address: config.user } });
    return result.accepted.some(address => address.toLowerCase() === to.toLowerCase()) && result.rejected.length === 0;
  } catch {
    console.warn('[community-registration-mail] SMTP did not confirm acceptance');
    return false;
  } finally { transport.close(); }
}

/**
 * Jejak diagnostik galat persistensi pendaftaran ke akun organisasi — jalur
 * cadangan bila penulisan jejak ke database ikut gagal (galat koneksi).
 * Dipanggil hanya dari blok catch; kegagalannya pun diabaikan.
 */
export async function sendRegistrationDiagnosticEmail(traces: string): Promise<void> {
  const config = memberMailConfiguration();
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: config.port, secure: config.port === 465,
    requireTLS: true, tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    logger: false, debug: false,
  });
  try {
    await transport.sendMail({
      from: { name: 'Sistem Srikandi Buana', address: config.user },
      to: config.user,
      subject: '[Diagnostik] Galat pendaftaran Kontributor',
      text: `Jejak galat persistensi pendaftaran:\n\n${traces}\n\nWaktu: ${new Date().toISOString()}`,
    });
  } catch {
    // abaikan — diagnostik tidak boleh menutupi alur utama
  } finally { transport.close(); }
}
