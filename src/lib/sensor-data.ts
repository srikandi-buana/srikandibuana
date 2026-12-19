/**
 * Pembaca data sensor dari basis (langkah 49) — dipakai seksi web dan
 * endpoint polling ringan. Hanya SELECT: tidak ada penulisan di sini.
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import type { PetaAmbang } from "@/lib/sensor";

export type PembacaanTerakhir = { metric: string; value: number; unit: string; recordedAt: string };
export type PeringatanTerbuka = { metric: string; kind: string; value: number; openedAt: string };
export type PerangkatSensor = {
  id: string;
  deviceCode: string;
  name: string;
  targetKind: string;
  targetLabel: string;
  locationNote: string;
  status: string;
  lastSeenAt: string | null;
  thresholds: PetaAmbang;
  readings: PembacaanTerakhir[];
  alerts: PeringatanTerbuka[];
};

/** Ringkasan perangkat + pembacaan terakhir per metrik + peringatan terbuka. */
export async function muatRingkasanSensor(
  organizationId: string,
  fieldKey: string,
  { includeRetired = false }: { includeRetired?: boolean } = {},
): Promise<PerangkatSensor[]> {
  const sql = getV9Sql();
  return rowsFromResult<PerangkatSensor>(await sql`
    SELECT
      d.id::text AS "id",
      d.device_code AS "deviceCode", d.name,
      d.target_kind AS "targetKind", d.target_label AS "targetLabel",
      d.location_note AS "locationNote", d.status,
      d.last_seen_at AS "lastSeenAt", d.thresholds,
      COALESCE(r.readings, '[]'::json) AS readings,
      COALESCE(a.alerts, '[]'::json) AS alerts
    FROM v9.sensor_devices AS d
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object(
        'metric', x.metric, 'value', x.value, 'unit', x.unit, 'recordedAt', x.recorded_at
      ) ORDER BY x.metric) AS readings
      FROM (
        SELECT DISTINCT ON (metric) metric, value, unit, recorded_at
        FROM v9.sensor_readings
        WHERE device_id = d.id
        ORDER BY metric, recorded_at DESC
      ) AS x
    ) AS r ON true
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object(
        'metric', x.metric, 'kind', x.kind, 'value', x.value, 'openedAt', x.opened_at
      ) ORDER BY x.opened_at) AS alerts
      FROM v9.sensor_alerts AS x
      WHERE x.device_id = d.id AND x.closed_at IS NULL
    ) AS a ON true
    WHERE d.organization_id = ${organizationId}
      AND d.field_key = ${fieldKey}
      AND (${includeRetired ? "TRUE" : "FALSE"} OR d.status <> 'retired')
    ORDER BY d.device_code
  `);
}
