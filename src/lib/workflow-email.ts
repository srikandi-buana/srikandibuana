import nodemailer from "nodemailer";
import { brandedEmailFrame, emailColorScheme, escapeEmailHtml } from "@/lib/email-branding";
import { memberMailConfiguration } from "@/lib/member-activation-email";

/**
 * Pengingat SLA alur kerja (Pembuat Alur Kerja) — dikirim hanya bila konfigurasi
 * workflow mengaktifkan sakelar notifikasi. Isi pesan: identitas alur, jumlah
 * butir lewat SLA, dan sampel nomor referensi — tanpa data pribadi anggota.
 */

export interface WorkflowSlaReminderPayload {
  workflowLabel: string;
  organizationName: string;
  overdueCount: number;
  referenceNos: string[];
  slaHours: number;
  reason: string;
}

function workflowSlaReminderMessage(to: string, payload: WorkflowSlaReminderPayload, origin: string) {
  const e = escapeEmailHtml;
  const c = emailColorScheme();
  const refs = payload.referenceNos.length
    ? `<p style="font-size:13px;line-height:1.8;margin:10px 0 0">Nomor referensi yang melewati SLA: <strong>${payload.referenceNos.map(e).join(", ")}</strong></p>`
    : "";
  return {
    to,
    subject: `Pengingat SLA ${payload.workflowLabel} — ${payload.organizationName}`,
    html: brandedEmailFrame({
      origin,
      preheader: `Pengingat SLA alur ${payload.workflowLabel}: ${payload.overdueCount} butir melewati batas ${payload.slaHours} jam.`,
      category: "PENGINGAT ALUR KERJA",
      contentHtml: `<h1 style="font-size:26px;line-height:1.3;margin:0 0 18px">Pengingat SLA ${e(payload.workflowLabel)}</h1><p style="font-size:15px;line-height:1.8">Terdapat <strong>${payload.overdueCount} butir</strong> pada alur ${e(payload.workflowLabel)} (${e(payload.organizationName)}) yang melewati batas SLA <strong>${payload.slaHours} jam</strong> sejak pengajuan.</p>${refs}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:${c.panelBg};border-radius:10px"><tr><td style="padding:18px;font-size:13px;line-height:1.8">Alasan pengingat dicatat: ${e(payload.reason)}</td></tr></table><p style="font-size:12px;line-height:1.8;color:${c.muted}">Keputusan tetap diambil pada modul sumber masing-masing. Pengingat ini tidak mengubah status apa pun.</p>`,
      footerHtml: "<p style=\"margin:0\">Pengingat dikirim dari konfigurasi workflow studio. Ubah atau matikan sakelar notifikasi pada halaman Workflow Studio.</p>",
    }),
  };
}

/** SMTP acceptance does not prove inbox delivery. Never log message content or SMTP errors. */
export async function sendWorkflowSlaReminderEmail(
  to: string,
  payload: WorkflowSlaReminderPayload,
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
    const message = workflowSlaReminderMessage(to, payload, config.origin);
    const result = await transport.sendMail({
      ...message,
      from: { name: "Sekretariat Srikandi Buana", address: config.user },
    });
    return result.accepted.some((address) => address.toLowerCase() === to.toLowerCase()) && result.rejected.length === 0;
  } catch {
    console.warn("[workflow-mail] SMTP did not confirm acceptance");
    return false;
  }
}
