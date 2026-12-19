import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/session";
import { can } from "@/lib/identity";
import { FIELDS_BY_SLUG } from "@/config/fields";
import { muatRingkasanSensor } from "@/lib/sensor-data";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * Polling ringan untuk konsol sensor web (langkah 49): pembacaan terakhir
 * per metrik + peringatan terbuka. Sesi web (cookie) — bukan token perangkat.
 */
export async function GET(request: Request) {
  try {
    const fieldKey = new URL(request.url).searchParams.get("field")?.trim() ?? "";
    if (!FIELDS_BY_SLUG[fieldKey]) {
      return NextResponse.json({ ok: false, pesan: "Bidang tidak dikenal." }, { status: 400, headers: NO_STORE });
    }
    const identity = await getIdentity();
    if (!identity || !can(identity, `field:${fieldKey}:read`)) {
      return NextResponse.json({ ok: false, pesan: "Sesi tidak sah." }, { status: 401, headers: NO_STORE });
    }
    const devices = await muatRingkasanSensor(identity.organizationId, fieldKey);
    return NextResponse.json({ ok: true, devices, serverTime: new Date().toISOString() }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[sensor-readings] GET failed", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json(
      { ok: false, pesan: "Data sensor belum dapat dimuat. Muat ulang untuk mencoba lagi." },
      { status: 503, headers: NO_STORE },
    );
  }
}
