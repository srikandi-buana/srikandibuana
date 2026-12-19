-- 0113_analytics_runs.sql — Analitik cerdas (langkah 43).
--
-- Setiap ringkasan AI yang dihasilkan dari analitik (prediksi panen, deteksi
-- anomali keuangan) tercatat apa adanya beserta status yang jujur
-- (sent | unavailable | failed) — teks AI tidak pernah dihasilkan tanpa jejak
-- dan kegagalan layanan tidak pernah disamarkan menjadi ringkasan palsu.
-- Angka analitik sendiri dihitung statistik dari data transaksi nyata
-- (di luar tabel ini); tabel ini adalah akuntabilitas keluaran AI.

CREATE TABLE IF NOT EXISTS v9.analytics_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('panen', 'keuangan', 'gabungan')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 8000),
  status text NOT NULL CHECK (status IN ('sent', 'unavailable', 'failed')),
  detail text CHECK (char_length(detail) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS analytics_runs_org_idx
  ON v9.analytics_runs (organization_id, created_at DESC);

GRANT SELECT, INSERT ON v9.analytics_runs TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0113_analytics_runs.sql', 'sha256:analytics-runs-20261230')
ON CONFLICT (name) DO NOTHING;
