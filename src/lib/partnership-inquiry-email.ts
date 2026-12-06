import "server-only";

import nodemailer from "nodemailer";
import { brandedEmailFrame, emailBrandText, escapeEmailHtml, emailColorScheme} from '@/lib/email-branding';
import { memberMailConfiguration } from "@/lib/member-activation-email";

/** Token verification confirms control of this email inbox, not institutional authority or partner status. */
export function partnershipInquiryVerificationMessage(
  to: string,
  token: string,
  referenceNo: string,
  origin: string,
) {
  if (
    !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to) ||
    to.length > 254 ||
    !/^[a-f0-9]{64}$/.test(token) ||
    !/^KMI-\d{4}-\d{6}$/.test(referenceNo)
  ) {
    throw new Error("Invalid partnership inquiry verification message");
  }

  const url = `${origin}/kemitraan/verifikasi/${token}`;
  const e = escapeEmailHtml;
  const c = emailColorScheme();
  return {
    to,
    subject: "Verifikasi email pengajuan kerja sama — Srikandi Buana",
    text: `Terima kasih telah mengajukan penjajakan kerja sama kelembagaan kepada Srikandi Buana.\n\nNomor referensi: ${referenceNo}\n\nBuka tautan berikut untuk memverifikasi bahwa Anda memiliki akses ke alamat email ini:\n${url}\n\nTautan berlaku 48 jam dan hanya sekali pakai. Verifikasi email hanya membuktikan kendali atas alamat email — bukan bukti jabatan, mandat, kewenangan lembaga, persetujuan kerja sama, atau status mitra aktif. Pengajuan tetap ditinjau oleh Sekretariat dan bidang terkait.\n\nJika Anda tidak mengirim pengajuan ini, jangan buka tautan dan abaikan email ini. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. Pengajuan awal tidak memerlukan pembayaran.\n\n${emailBrandText(origin)}`,
    html: brandedEmailFrame({
      origin,
      preheader: "Verifikasi akses email kontak pengajuan kerja sama. Tautan berlaku 48 jam dan sekali pakai.",
      category: "PENJAJAKAN KERJA SAMA KELEMBAGAAN",
      contentHtml: `<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Verifikasi email kontak pengajuan kerja sama.</h1><p style="font-size:15px;line-height:1.8">Terima kasih telah mengajukan penjajakan kerja sama kelembagaan kepada Srikandi Buana.</p><p style="font-size:13px;line-height:1.8">Nomor referensi: <strong>${e(referenceNo)}</strong></p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:${c.panelBg};border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Tautan berlaku <strong>48 jam</strong> dan hanya <strong>sekali pakai</strong>. Verifikasi email hanya membuktikan kendali atas alamat email — bukan bukti jabatan, mandat, kewenangan lembaga, persetujuan kerja sama, atau status mitra aktif. Pengajuan tetap ditinjau Sekretariat dan bidang terkait.</td></tr></table><table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0"><tr><td style="border-radius:8px;background:${c.buttonBg}"><a href="${e(url)}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-weight:bold">Verifikasi alamat email →</a></td></tr></table><p style="font-size:12px;line-height:1.8;color:${c.muted};word-break:break-all">Jika tombol tidak terbuka, salin tautan ini:<br>${e(url)}</p>`,
      footerHtml: "<p style=\"margin:0\">Tidak merasa mengajukan kerja sama? Abaikan tautannya. Jangan teruskan email ini. Petugas tidak meminta kata sandi Anda. <strong>Pengajuan awal tidak memerlukan pembayaran.</strong></p>",
    }),
  };
}

/** SMTP acceptance does not prove inbox delivery. Never log message, token or SMTP errors. */
export async function sendPartnershipInquiryVerificationEmail(
  to: string,
  token: string,
  referenceNo: string,
): Promise<boolean> {
  const config = memberMailConfiguration();
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: config.port,
    secure: config.port === 465,
    requireTLS: true,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    logger: false,
    debug: false,
  });

  try {
    const message = partnershipInquiryVerificationMessage(to, token, referenceNo, config.origin);
    const result = await transport.sendMail({
      ...message,
      from: { name: "Sekretariat Srikandi Buana", address: config.user },
    });
    return result.accepted.some((address) => address.toLowerCase() === to.toLowerCase()) && result.rejected.length === 0;
  } catch {
    console.warn("[partnership-inquiry-mail] SMTP did not confirm acceptance");
    return false;
  } finally {
    transport.close();
  }
}
