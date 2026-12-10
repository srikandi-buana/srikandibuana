/**
 * /api/pesan/stream — kanal SSE (koneksi persisten) untuk Pesan.
 *
 * Transport: Server-Sent Events di atas HTTP biasa (bukan WebSocket server
 * sendiri — sesuai batasan Vercel). Sumber kebenaran = basis data, sehingga
 * aman lintas instans serverless. Peristiwa dikirim sebagai delta dengan
 * kursor waktu; klien tetap memegang fallback polling bila SSE putus.
 *
 * Peristiwa: `pesan` (pesan baru), `hadir` (kehadiran lawan), `mengetik`,
 * `heartbeat` (tiap 15 dtk), `sambung` (konfirmasi + denyut kehadiran).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { jagaApi } from "@/lib/pesan-api";
import { denyutKehadiran, muatPreferensi } from "@/lib/pesan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INTERVAL_MS = 2500;
const BATAS_KLIEN = 1;

export async function GET(request: Request) {
  const penjaga = await jagaApi(request);
  if (penjaga.gagal) return penjaga.gagal;
  const { identity } = penjaga;

  const url = new URL(request.url);
  const percakapanFokus = url.searchParams.get("percakapan");
  const encoder = new TextEncoder();
  const sql = getV9Sql();

  // Denyut awal kehadiran.
  await denyutKehadiran(identity.userId, percakapanFokus);

  const stream = new ReadableStream({
    async start(controller) {
      let ditutup = false;
      let kursorWaktu = new Date().toISOString();
      let denyutTerakhir = Date.now();
      const kirim = (nama: string, data: unknown) => {
        if (ditutup) return;
        try {
          controller.enqueue(encoder.encode(`event: ${nama}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          ditutup = true;
        }
      };

      kirim("sambung", { waktu: kursorWaktu });

      const timer = setInterval(async () => {
        if (ditutup) return;
        try {
          // Pesan baru pada seluruh percakapan saya sejak kursor.
          const pesanBaru = rowsFromResult<{
            id: string; percakapan_id: string; pengirim_id: string; isi: string;
            jenis: string; dibuat_pada: string;
          }>(await sql`
            SELECT m.id::text, m.percakapan_id::text, m.pengirim_id::text, m.isi, m.jenis, m.dibuat_pada::text
            FROM pesan.pesan AS m
            INNER JOIN pesan.peserta AS p
              ON p.percakapan_id = m.percakapan_id AND p.user_id = ${identity.userId} AND p.keluar_pada IS NULL
            WHERE m.dibuat_pada > ${kursorWaktu}::timestamptz
              AND m.pengirim_id <> ${identity.userId}
              AND m.ditarik_pada IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM pesan.sembunyi AS s WHERE s.pesan_id = m.id AND s.user_id = ${identity.userId}
              )
            ORDER BY m.dibuat_pada ASC
            LIMIT 50
          `);
          for (const row of pesanBaru) {
            kirim("pesan", {
              id: row.id,
              percakapanId: row.percakapan_id,
              pengirimId: row.pengirim_id,
              isi: row.jenis === "sistem" ? row.isi : row.isi.slice(0, 200),
              jenis: row.jenis,
              dibuatPada: row.dibuat_pada,
            });
            kursorWaktu = row.dibuat_pada > kursorWaktu ? row.dibuat_pada : kursorWaktu;
          }

          // Kehadiran & mengetik lawan pada percakapan fokus.
          if (percakapanFokus) {
            const lawan = rowsFromResult<{
              user_id: string; aktif_pada: string | null; mengetik_pada: string | null;
            }>(await sql`
              SELECT p.user_id::text, k.aktif_pada::text, p.mengetik_pada::text
              FROM pesan.peserta AS p
              LEFT JOIN pesan.kehadiran AS k ON k.user_id = p.user_id
              WHERE p.percakapan_id = ${percakapanFokus} AND p.user_id <> ${identity.userId} AND p.keluar_pada IS NULL
            `);
            for (const orang of lawan) {
              const preferensi = await muatPreferensi(orang.user_id);
              const online = Boolean(orang.aktif_pada && Date.now() - Date.parse(orang.aktif_pada) < 45_000);
              kirim("hadir", {
                userId: orang.user_id,
                online: preferensi.tampilkanStatusOnline ? online : false,
                terakhirDilihat:
                  preferensi.tampilkanTerakhirDilihat && !online && orang.aktif_pada
                    ? new Date(orang.aktif_pada).toISOString()
                    : null,
                mengetik: preferensi.indikatorMengetik
                  ? Boolean(orang.mengetik_pada && Date.now() - Date.parse(orang.mengetik_pada) < 8_000)
                  : false,
              });
            }
          }

          // Denyut kehadiran saya setiap ~20 detik.
          if (Date.now() - denyutTerakhir > 20_000) {
            denyutTerakhir = Date.now();
            await denyutKehadiran(identity.userId, percakapanFokus);
          }

          kirim("heartbeat", { waktu: new Date().toISOString() });
        } catch {
          /* kesalahan satu putaran tidak mematikan stream */
        }
      }, INTERVAL_MS);

      request.signal.addEventListener("abort", () => {
        ditutup = true;
        clearInterval(timer);
        try { controller.close(); } catch { /* sudah tertutup */ }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

// Batas klien sengaja dicatat untuk audit kapasitas; Vercel Fluid menopang
// banyak koneksi SSE per instans — tanpa klaim kapasitas pasti.
void BATAS_KLIEN;
