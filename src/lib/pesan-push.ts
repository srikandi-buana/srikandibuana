/**
 * Web Push (VAPID) — kanal notifikasi push nyata (bukan Telegram).
 * Pengiriman fire-and-forget; langganan mati (404/410) otomatis dibersihkan.
 * Tidak ada klaim "terkirim" bila layanan push menolak — status dicatat jujur.
 */
import { setVapidDetails, sendNotification } from "web-push";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface LanggananPush {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

function vapidTersedia(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export function kunciPublikVapid(): string | null {
  return process.env.VAPID_PUBLIC_KEY ?? null;
}

export async function simpanLangganan(
  userId: string,
  langganan: LanggananPush,
): Promise<{ ok: boolean; pesan?: string }> {
  if (!langganan?.endpoint || !langganan?.keys?.p256dh || !langganan?.keys?.auth) {
    return { ok: false, pesan: "Langganan push tidak lengkap." };
  }
  const sql = getV9Sql();
  await sql`
    WITH updated AS (
      UPDATE v9.messages_push_subscriptions
      SET user_id = ${userId}, p256dh = ${langganan.keys.p256dh}, auth = ${langganan.keys.auth}, failed_at = NULL
      WHERE endpoint = ${langganan.endpoint}
      RETURNING 1
    )
    INSERT INTO v9.messages_push_subscriptions (user_id,endpoint,p256dh,auth)
    SELECT ${userId}::uuid, ${langganan.endpoint}, ${langganan.keys.p256dh}, ${langganan.keys.auth}
    WHERE NOT EXISTS (SELECT 1 FROM v9.messages_push_subscriptions AS existing
      WHERE existing.endpoint = ${langganan.endpoint})
  `;
  return { ok: true };
}

export async function hapusLangganan(userId: string, endpoint: string): Promise<void> {
  const sql = getV9Sql();
  await sql`DELETE FROM v9.messages_push_subscriptions WHERE user_id = ${userId} AND endpoint = ${endpoint}`;
}

/** Kirim push ke semua perangkat pengguna (abaikan bila VAPID belum dikonfigurasi). */
export async function kirimPushKePengguna(
  userId: string,
  judul: string,
  isi: string,
  url: string,
): Promise<number> {
  if (!vapidTersedia()) return 0;
  const sql = getV9Sql();
  const langganan = rowsFromResult<{ id: string; endpoint: string; p256dh: string; auth: string }>(await sql`
    SELECT id, endpoint, p256dh, auth FROM v9.messages_push_subscriptions WHERE user_id = ${userId}
  `);
  if (langganan.length === 0) return 0;

  setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:halo@srikandibuana.vercel.app",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );

  let terkirim = 0;
  for (const perangkat of langganan) {
    try {
      await sendNotification(
        {
          endpoint: perangkat.endpoint,
          keys: { p256dh: perangkat.p256dh, auth: perangkat.auth },
        },
        JSON.stringify({ judul, isi, url }),
        { TTL: 3600, urgency: "normal" },
      );
      terkirim += 1;
    } catch (e) {
      const kode = (e as { statusCode?: number }).statusCode ?? 0;
      if (kode === 404 || kode === 410) {
        // Langganan kedaluwarsa — bersihkan.
        await sql`DELETE FROM v9.messages_push_subscriptions WHERE id = ${perangkat.id}`;
      } else {
        await sql`UPDATE v9.messages_push_subscriptions SET failed_at = now() WHERE id = ${perangkat.id}`;
      }
    }
  }
  return terkirim;
}
