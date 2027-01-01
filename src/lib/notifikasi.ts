/**
 * Notifikasi push web + mobile yang konsisten — satu pintu pengiriman.
 *
 * Setiap notifikasi melewati `kirimNotifikasi`, yang:
 * 1. menaati sakelar global `v9.messages_preferences.push_notifications` untuk KEDUA
 *    kanal (web dan mobile) — tidak lagi bergantung pada kebiasaan pemanggil;
 * 2. meneruskan muatan yang sama ke Web Push (VAPID) dan mobile (Expo) dengan
 *    pemetaan rute per platform;
 * 3. mencatat satu baris log per kanal ke v9.notification_deliveries dengan
 *    status jujur — sent / skipped / failed / unavailable (tidak pernah
 *    mengklaim "terkirim" bila layanan push menolak atau tidak dikonfigurasi).
 *
 * Pengiriman bersifat fire-and-forget: kegagalan push tidak boleh
 * menggagalkan alur bisnis pemanggil.
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface NotifikasiInput {
  userId: string;
  /** Opsional — bila kosong, diambil dari organisasi aktif bawaan. */
  organizationId?: string;
  /** Jenis notifikasi pendek, mis. 'pesan.chat' atau 'tugas.pembaruan'. */
  kind: string;
  judul: string;
  isi: string;
  /** Rute tujuan di aplikasi web, mis. '/app/pesan/<id>'. */
  url: string;
  /** Rute tujuan di aplikasi mobile (default: sama dengan `url`). */
  routeMobile?: string;
  channelId?: string;
}

export interface NotifikasiHasil {
  web: "sent" | "skipped" | "failed" | "unavailable";
  mobile: "sent" | "skipped" | "failed" | "unavailable";
}

async function organisasiBawaan(): Promise<string | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ id: string }>(await sql`
    SELECT id FROM v9.organizations WHERE slug = 'srikandi-buana' AND status = 'active' LIMIT 1
  `);
  return rows[0]?.id ?? null;
}

async function catat(
  input: NotifikasiInput,
  channel: "web" | "mobile",
  status: NotifikasiHasil["web"],
  detail?: string,
): Promise<void> {
  try {
    const organizationId = input.organizationId || (await organisasiBawaan());
    if (!organizationId) return;
    const sql = getV9Sql();
    await sql`
      INSERT INTO v9.notification_deliveries (
        organization_id, user_id, kind, title, body, url, channel, status, detail
      ) VALUES (
        ${organizationId}, ${input.userId}, ${input.kind},
        ${input.judul.slice(0, 160)}, ${input.isi.slice(0, 500)}, ${input.url.slice(0, 500)},
        ${channel}, ${status}, ${detail ?? null}
      )
    `;
  } catch {
    // Log pengiriman tidak boleh menggagalkan alur bisnis.
  }
}

/**
 * Kirim notifikasi ke semua kanal yang tersedia untuk pengguna, dengan
 * muatan yang sama dan status per kanal yang jujur.
 */
export async function kirimNotifikasi(input: NotifikasiInput): Promise<NotifikasiHasil> {
  const hasil: NotifikasiHasil = { web: "unavailable", mobile: "unavailable" };

  let pushDiizinkan = true;
  try {
    const sql = getV9Sql();
    const pref = rowsFromResult<{ notifikasi_push: boolean }>(await sql`
      SELECT push_notifications AS notifikasi_push FROM v9.messages_preferences WHERE user_id = ${input.userId}
    `);
    pushDiizinkan = pref[0]?.notifikasi_push ?? true;
  } catch {
    // Preferensi belum tersedia — layani seperti default (aktif).
    pushDiizinkan = true;
  }

  if (!pushDiizinkan) {
    hasil.web = "skipped";
    hasil.mobile = "skipped";
    await catat(input, "web", "skipped", "dinonaktifkan pada preferensi");
    await catat(input, "mobile", "skipped", "dinonaktifkan pada preferensi");
    return hasil;
  }

  const [web, mobile] = await Promise.allSettled([
    (async () => {
      const { kirimPushKePengguna } = await import("@/lib/pesan-push");
      return kirimPushKePengguna(input.userId, input.judul, input.isi, input.url);
    })(),
    (async () => {
      const { kirimPushMobileKePengguna } = await import("@/lib/mobile-push");
      return kirimPushMobileKePengguna(input.userId, {
        title: input.judul,
        body: input.isi,
        route: input.routeMobile ?? input.url,
        channelId: input.channelId ?? "default",
      });
    })(),
  ]);

  if (web.status === "fulfilled") {
    hasil.web = web.value > 0 ? "sent" : "unavailable";
    await catat(input, "web", hasil.web, web.value > 0 ? `${web.value} perangkat` : "tidak ada perangkat/langganan aktif");
  } else {
    hasil.web = "failed";
    await catat(input, "web", "failed", "pengiriman web push gagal");
  }

  if (mobile.status === "fulfilled") {
    hasil.mobile = mobile.value > 0 ? "sent" : "unavailable";
    await catat(input, "mobile", hasil.mobile, mobile.value > 0 ? `${mobile.value} perangkat` : "tidak ada perangkat/token aktif");
  } else {
    hasil.mobile = "failed";
    await catat(input, "mobile", "failed", "pengiriman mobile push gagal");
  }

  return hasil;
}
