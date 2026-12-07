export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "accent";

export const TONE_STYLES: Record<Tone, string> = {
  success: "sb-tone-success",
  warning: "sb-tone-warning",
  danger: "sb-tone-danger",
  info: "sb-tone-info",
  accent: "sb-tone-accent",
  neutral: "sb-tone-neutral",
};

export function toneForStatus(status: string): Tone {
  const s = status.toLowerCase();
  if (/(selesai|disetujui|lunas|diposting|aktif|hadir|lulus|published|terverifikasi|sesuai|masuk)/.test(s)) return "success";
  if (/(menunggu|diajukan|draft|proses|perencanaan|reviu|review|pending|terbatas)/.test(s)) return "warning";
  if (/(ditolak|batal|gagal|dibatalkan|tidak|kurang|telat)/.test(s)) return "danger";
  if (/(berjalan|berlangsung|terjadwal|fix|terkirim)/.test(s)) return "info";
  return "neutral";
}
