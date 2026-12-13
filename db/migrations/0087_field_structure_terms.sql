-- Editor struktur & masa jabatan bidang: nomor/tanggal SK (dasar keputusan),
-- catatan, koordinator definitif, dan masa jabatan kini menjadi kolom data
-- aplikasi bidang. Sebelumnya ketiganya hanya placeholder konfigurasi
-- "Belum tercatat" pada src/config/fields.ts dan tidak dapat dicatat.
-- Prinsip tetap: nilai yang belum dicatat organisasi tidak pernah dikarang.

ALTER TABLE v9.field_applications
  ADD COLUMN IF NOT EXISTS decision_number text,
  ADD COLUMN IF NOT EXISTS decision_date date,
  ADD COLUMN IF NOT EXISTS decision_note text,
  ADD COLUMN IF NOT EXISTS coordinator_name text,
  ADD COLUMN IF NOT EXISTS coordinator_note text,
  ADD COLUMN IF NOT EXISTS period_start date,
  ADD COLUMN IF NOT EXISTS period_end date;

ALTER TABLE v9.field_applications
  ADD CONSTRAINT field_applications_period_order_check
    CHECK (period_start IS NULL OR period_end IS NULL OR period_end >= period_start);

GRANT SELECT, UPDATE ON v9.field_applications TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0087_field_structure_terms.sql','sha256:v9-field-structure-terms-20261213')
ON CONFLICT (name) DO NOTHING;
