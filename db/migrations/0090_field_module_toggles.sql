-- Pengatur Fitur Bidang: sakelar submodul per aplikasi bidang (Dashboard,
-- Rencana, Program, Tugas, Dokumen, Anggaran, dan modul turunan). Setiap
-- perubahan tersimpan dengan pelaku + waktu dan diaudit; modul yang dimatikan
-- hilang dari navigasi dan rutenya tidak tersedia.

CREATE TABLE IF NOT EXISTS v9.field_module_toggles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  section_key text NOT NULL DEFAULT '',
  enabled boolean NOT NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, field_key, section_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  CHECK (char_length(section_key) <= 40)
);

CREATE INDEX IF NOT EXISTS field_module_toggles_scope_idx
  ON v9.field_module_toggles (organization_id, field_key);

GRANT SELECT, INSERT, UPDATE ON v9.field_module_toggles TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0090_field_module_toggles.sql','sha256:v9-field-module-toggles-20261213')
ON CONFLICT (name) DO NOTHING;
