-- Pembuat Formulir generik + versi skema (seksi "Formulir & Pendataan" bidang).
-- Formulir dimiliki bidang (organisasi + field_key), skemanya ber-Versi:
-- setiap perubahan skema tercatat sebagai versi tersendiri, versi yang sudah
-- terbit TIDAK dapat diubah (penjaga pemicu), dan setiap jawaban dirujuk ke
-- versi skema yang berlaku saat diisi sehingga jawaban lama tetap terbaca.

CREATE TABLE IF NOT EXISTS v9.field_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'closed')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (char_length(title) BETWEEN 3 AND 160),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS field_forms_scope_idx
  ON v9.field_forms (organization_id, field_key);

CREATE TABLE IF NOT EXISTS v9.field_form_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES v9.field_forms(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  version_no integer NOT NULL CHECK (version_no >= 1),
  schema_fields jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  UNIQUE (form_id, version_no),
  CHECK (jsonb_typeof(schema_fields) = 'array')
);

CREATE INDEX IF NOT EXISTS field_form_versions_form_idx
  ON v9.field_form_versions (form_id, version_no DESC);

CREATE TABLE IF NOT EXISTS v9.field_form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  form_id uuid NOT NULL REFERENCES v9.field_forms(id) ON DELETE RESTRICT,
  version_id uuid NOT NULL REFERENCES v9.field_form_versions(id) ON DELETE RESTRICT,
  answers jsonb NOT NULL,
  respondent_name text,
  submitted_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(answers) = 'object')
);

CREATE INDEX IF NOT EXISTS field_form_submissions_form_idx
  ON v9.field_form_submissions (form_id, created_at DESC);

-- Versi skema yang sudah terbit bersifat tetap: skema tidak dapat diubah
-- dan versi tidak dapat dikembalikan menjadi draf.
CREATE OR REPLACE FUNCTION v9.protect_published_form_version()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'published'
    AND (NEW.schema_fields IS DISTINCT FROM OLD.schema_fields OR NEW.status <> 'published') THEN
    RAISE EXCEPTION 'Versi skema yang sudah terbit tidak dapat diubah';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_form_version_published_guard ON v9.field_form_versions;
CREATE TRIGGER field_form_version_published_guard
BEFORE UPDATE
ON v9.field_form_versions
FOR EACH ROW
EXECUTE FUNCTION v9.protect_published_form_version();

GRANT SELECT, INSERT, UPDATE ON v9.field_forms TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.field_form_versions TO v9_app;
GRANT SELECT, INSERT ON v9.field_form_submissions TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0088_field_form_builder.sql','sha256:v9-field-form-builder-20261213')
ON CONFLICT (name) DO NOTHING;
