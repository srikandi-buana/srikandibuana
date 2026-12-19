import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { kirimNotifikasi } from "@/lib/notifikasi";
import {
  METRIK,
  TOKEN_PERANGKAT,
  evaluasiAmbang,
  validasiPembacaan,
  type PetaAmbang,
} from "@/lib/sensor";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/**
 * Ingest pembacaan sensor IoT (langkah 49).
 *
 * Autentikasi perangkat: `Authorization: Bearer sens_...` — token diberikan
 * sekali saat pendaftaran; yang disimpan hanya hash-nya. Pembacaan yang sah
 * dicatat apa adanya; yang tidak sah DITOLAK dengan alasan (bukan
 * "dibersihkan"). Pelanggaran ambang batas membuka peringatan (transisi
 * aman → melanggar saja yang berbunyi) dan menutup saat kondisi kembali aman.
 */
export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(sens_[A-Za-z0-9_-]{48})$/i.exec(authorization);
  if (!bearer || !TOKEN_PERANGKAT.test(bearer[1])) {
    return fail(401, "Token perangkat tidak valid.");
  }
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "Permintaan tidak dapat dibaca.");
  }
  const mentah = Array.isArray(body.readings) ? (body.readings as unknown[]) : null;
  if (!mentah || mentah.length < 1 || mentah.length > 20) {
    return fail(400, "Kirim 1–20 pembacaan per permintaan.");
  }

  const sekarang = new Date();
  const pembacaan: Array<{ metric: string; value: number; unit: string; recordedAt: string }> = [];
  const ditolak: Array<{ index: number; reason: string }> = [];
  mentah.forEach((item, index) => {
    const isi = (item ?? {}) as Record<string, unknown>;
    const metrik = String(isi.metric ?? "").trim();
    const nilai = Number(isi.value);
    const waktu = String(isi.recordedAt ?? "").trim();
    const validasi = validasiPembacaan(
      { metric: metrik, value: nilai, unit: String(isi.unit ?? ""), recordedAt: waktu },
      sekarang,
    );
    if (!validasi.valid) {
      ditolak.push({ index, reason: validasi.alasan ?? "Pembacaan tidak sah." });
      return;
    }
    pembacaan.push({
      metric: metrik,
      value: nilai,
      unit: String(isi.unit ?? METRIK[metrik].satuan),
      recordedAt: waktu,
    });
  });
  if (pembacaan.length === 0) {
    return NextResponse.json({ ok: false, pesan: "Tidak ada pembacaan yang sah.", rejected: ditolak }, { status: 400, headers: NO_STORE });
  }

  try {
    const sql = getV9Sql();
    const [perangkat] = rowsFromResult<{
      id: string; organization_id: string; field_key: string; name: string;
      created_by: string | null; thresholds: PetaAmbang;
    }>(await sql`
      SELECT id::text AS id, organization_id::text AS organization_id, field_key, name,
        created_by::text AS created_by, thresholds
      FROM v9.sensor_devices
      WHERE secret_hash = ${tokenHash} AND status = 'active'
      LIMIT 1
    `);
    if (!perangkat) return fail(401, "Token perangkat tidak terdaftar atau perangkat tidak aktif.");

    const diterima: Array<{ id: string; metric: string; value: number }> = [];
    for (const item of pembacaan) {
      const [baris] = rowsFromResult<{ id: string; metric: string; value: number }>(await sql`
        INSERT INTO v9.sensor_readings (organization_id, device_id, metric, value, unit, recorded_at)
        VALUES (${perangkat.organization_id}, ${perangkat.id}::uuid, ${item.metric}, ${item.value}, ${item.unit}, ${item.recordedAt}::timestamptz)
        RETURNING id::text AS id, metric, value
      `);
      if (baris) diterima.push(baris);
    }

    await sql`
      UPDATE v9.sensor_devices SET last_seen_at = now(), updated_at = now()
      WHERE id = ${perangkat.id}::uuid
    `;

    // Evaluasi ambang + transisi peringatan (yang berbunyi hanya pembukaan).
    const peringatanBaru: Array<{ metric: string; kind: string; value: number }> = [];
    for (const baris of diterima) {
      const hasil = evaluasiAmbang(perangkat.thresholds ?? {}, baris.metric, baris.value);
      const ambang = (perangkat.thresholds ?? {})[baris.metric];
      if (hasil === "di_batas_atas" || hasil === "di_batas_bawah") {
        const [terbuka] = rowsFromResult<{ n: number }>(await sql`
          SELECT count(*)::int AS n FROM v9.sensor_alerts
          WHERE device_id = ${perangkat.id}::uuid AND metric = ${baris.metric} AND kind = ${hasil} AND closed_at IS NULL
        `);
        if ((terbuka?.n ?? 0) === 0) {
          await sql`
            INSERT INTO v9.sensor_alerts (organization_id, device_id, metric, kind, value, min_value, max_value)
            VALUES (${perangkat.organization_id}, ${perangkat.id}::uuid, ${baris.metric}, ${hasil}, ${baris.value},
              ${ambang?.min ?? null}::float8, ${ambang?.max ?? null}::float8)
          `;
          peringatanBaru.push({ metric: baris.metric, kind: hasil, value: baris.value });
        }
      } else {
        await sql`
          UPDATE v9.sensor_alerts SET closed_at = now()
          WHERE device_id = ${perangkat.id}::uuid AND metric = ${baris.metric} AND closed_at IS NULL
        `;
      }
    }

    for (const peringatan of peringatanBaru) {
      if (!perangkat.created_by) break; // tanpa penerima yang tercatat, jangan kirim ke siapa pun
      try {
        const definisi = METRIK[peringatan.metric];
        await kirimNotifikasi({
          userId: perangkat.created_by ?? "",
          organizationId: perangkat.organization_id,
          kind: "sensor.peringatan",
          judul: "Peringatan sensor · Srikandi Buana",
          isi: `${perangkat.name}: ${definisi.label} ${peringatan.value} ${definisi.satuan} ${
            peringatan.kind === "di_batas_atas" ? "melewati ambang atas" : "di bawah ambang bawah"
          }`.slice(0, 180),
          url: `/app/bidang/${perangkat.field_key}/sensor`,
          routeMobile: "/notifications",
        });
      } catch { /* push tidak pernah menggagalkan ingest */ }
    }

    return NextResponse.json({
      ok: true,
      accepted: diterima.length,
      rejected: ditolak,
      alerts: peringatanBaru,
    }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[iot-readings] Ingest failed", error instanceof Error ? error.name : "UnknownError");
    return fail(503, "Pembacaan belum dapat disimpan. Coba kirim ulang beberapa saat lagi.");
  }
}
