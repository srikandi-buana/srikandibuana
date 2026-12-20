-- 0118 — Drone & citra lahan (langkah 50).
--
-- Satu "capture" = satu foto lahan (biasanya drone) yang tercatat waktu
-- pengambilannya, ditambatkan ke aset berkas yang sudah diunggah. Anotasi
-- menandai area pada gambar (poligon ternormalisasi 0..1) beserta statistik
-- warna nyata hasil pengukuran piksel di peramban: rata-rata merah/hijau/biru
-- dan indeks kehijauan kasar (2G - R - B) / (2 * 255).
--
-- JUJUR: statistik warna adalah angka warna — BUKAN diagnosis kesehatan
-- tanaman. Perubahan indeks antar waktu hanyalah perubahan warna yang
-- terukur, ditampilkan apa adanya tanpa kesimpulan agronomis.

CREATE TABLE IF NOT EXISTS v9.field_imagery_captures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  asset_id uuid NOT NULL REFERENCES v9.file_assets (id) ON DELETE RESTRICT,
  plot_id uuid,
  captured_at timestamptz NOT NULL,
  altitude_m double precision CHECK (altitude_m IS NULL OR (altitude_m >= 0 AND altitude_m <= 10000)),
  source text NOT NULL DEFAULT 'drone' CHECK (source IN ('drone', 'manual', 'lainnya')),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
  created_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications (field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (plot_id, organization_id, field_key)
    REFERENCES v9.agriculture_plots (id, organization_id, field_key) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS field_imagery_captures_org_idx
  ON v9.field_imagery_captures (organization_id, field_key, captured_at DESC);

CREATE TABLE IF NOT EXISTS v9.field_imagery_annotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE RESTRICT,
  capture_id uuid NOT NULL REFERENCES v9.field_imagery_captures (id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 2 AND 80),
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 300),
  points jsonb NOT NULL CHECK (jsonb_typeof(points) = 'array'),
  mean_r double precision NOT NULL CHECK (mean_r >= 0 AND mean_r <= 255),
  mean_g double precision NOT NULL CHECK (mean_g >= 0 AND mean_g <= 255),
  mean_b double precision NOT NULL CHECK (mean_b >= 0 AND mean_b <= 255),
  greenness double precision NOT NULL CHECK (greenness >= -1 AND greenness <= 1),
  pixel_count integer NOT NULL CHECK (pixel_count >= 1),
  created_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS field_imagery_annotations_capture_idx
  ON v9.field_imagery_annotations (capture_id, created_at);

GRANT SELECT, INSERT, DELETE ON v9.field_imagery_captures TO v9_app;
GRANT SELECT, INSERT, DELETE ON v9.field_imagery_annotations TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0118_field_imagery.sql', 'sha256:field-imagery-20261230')
ON CONFLICT (name) DO NOTHING;
