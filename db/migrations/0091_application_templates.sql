-- Template & Duplikasi (Application Studio): template aplikasi — salinan
-- konfigurasi sebuah instance (nama, mandat, susunan menu, dan status modul
-- turunan) — beserta penggandaan template, pembuatan instance dari rute rilis
-- kode, dan susunan menu per instance. Semuanya tersimpan sebagai operasi
-- nyata dengan pelaku, waktu, dan audit; daftar rute aplikasi inti tetap
-- dikelola melalui rilis kode.

CREATE TABLE IF NOT EXISTS v9.application_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  template_key text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  source_field_key text NOT NULL DEFAULT '',
  config jsonb NOT NULL,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, template_key),
  CHECK (template_key ~ '^[a-z][a-z0-9_-]{1,39}$'),
  CHECK (char_length(name) BETWEEN 3 AND 120),
  CHECK (char_length(description) <= 500),
  CHECK (jsonb_typeof(config) = 'object')
);

CREATE INDEX IF NOT EXISTS application_templates_org_idx
  ON v9.application_templates (organization_id, template_key);

-- Susunan menu per instance: urutan seksi navigasi bidang yang tersimpan.
-- Urutan hanya mengatur tampilan; daftar rute tetap dari rilis kode.
CREATE TABLE IF NOT EXISTS v9.application_menu_layouts (
  organization_id uuid NOT NULL,
  field_key text NOT NULL,
  section_keys jsonb NOT NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  CHECK (jsonb_typeof(section_keys) = 'array')
);

GRANT SELECT, INSERT ON v9.application_templates TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.application_menu_layouts TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0091_application_templates.sql','sha256:v9-application-templates-20261130')
ON CONFLICT (name) DO NOTHING;
