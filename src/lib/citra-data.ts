/**
 * Pembaca data citra lahan dari basis (langkah 50) — dipakai seksi web.
 * Hanya SELECT: capture + anotasi + statistik warna terukur.
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";

export type AnotasiCitra = {
  id: string;
  label: string;
  note: string;
  points: Array<{ x: number; y: number }>;
  meanR: number;
  meanG: number;
  meanB: number;
  greenness: number;
  pixelCount: number;
  createdAt: string;
};

export type CaptureCitra = {
  id: string;
  assetId: string;
  fileName: string;
  plotId: string | null;
  plotCode: string | null;
  capturedAt: string;
  altitudeM: number | null;
  source: string;
  note: string;
  annotations: AnotasiCitra[];
};

/** Semua capture citra satu bidang (urut waktu pengambilan terbaru) + anotasi. */
export async function muatCitraLahan(organizationId: string, fieldKey: string): Promise<CaptureCitra[]> {
  const sql = getV9Sql();
  return rowsFromResult<CaptureCitra>(await sql`
    SELECT
      c.id::text AS "id",
      c.asset_id::text AS "assetId",
      a.file_name AS "fileName",
      c.plot_id::text AS "plotId",
      p.plot_code AS "plotCode",
      c.captured_at AS "capturedAt",
      c.altitude_m AS "altitudeM",
      c.source, c.note,
      COALESCE(an.annotations, '[]'::json) AS annotations
    FROM v9.field_imagery_captures AS c
    INNER JOIN v9.file_assets AS a ON a.id = c.asset_id
    LEFT JOIN v9.agriculture_plots AS p ON p.id = c.plot_id
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object(
        'id', x.id, 'label', x.label, 'note', x.note, 'points', x.points,
        'meanR', x.mean_r, 'meanG', x.mean_g, 'meanB', x.mean_b,
        'greenness', x.greenness, 'pixelCount', x.pixel_count, 'createdAt', x.created_at
      ) ORDER BY x.created_at) AS annotations
      FROM (
        SELECT id::text AS id, label, note, points, mean_r, mean_g, mean_b, greenness, pixel_count, created_at
        FROM v9.field_imagery_annotations
        WHERE capture_id = c.id
      ) AS x
    ) AS an ON true
    WHERE c.organization_id = ${organizationId}
      AND c.field_key = ${fieldKey}
    ORDER BY c.captured_at DESC
  `);
}

/** Daftar petak (kode + id) untuk pilihan capture. */
export async function muatPilihanPetak(
  organizationId: string,
  fieldKey: string,
): Promise<Array<{ id: string; plotCode: string }>> {
  const sql = getV9Sql();
  return rowsFromResult<{ id: string; plotCode: string }>(await sql`
    SELECT id::text AS id, plot_code AS "plotCode"
    FROM v9.agriculture_plots
    WHERE organization_id = ${organizationId}
      AND field_key = ${fieldKey}
      AND status <> 'archived'
    ORDER BY plot_code
  `);
}
