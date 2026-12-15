-- Portal Eksternal: registry grant dataset — pendaftaran izin berbagi data
-- organisasi kepada penerima eksternal (pemerintah, NGO, mitra) beserta
-- tujuan penggunaan, masa berlaku, dan pencabutan. Dataset yang boleh
-- dibagikan terbatas pada kunci yang diizinkan; batas akses penerima dibuktikan
-- lewat kueri yang hanya menyentuh dataset yang di-grant dan masih berlaku.

CREATE TABLE IF NOT EXISTS v9.portal_dataset_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  dataset text NOT NULL
    CHECK (dataset IN ('program', 'statistik', 'katalog')),
  audience text NOT NULL
    CHECK (audience IN ('government_viewer', 'ngo_viewer', 'partner_viewer')),
  purpose text NOT NULL,
  valid_from date NOT NULL DEFAULT CURRENT_DATE,
  valid_until date,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked')),
  granted_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  revoked_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (char_length(purpose) BETWEEN 3 AND 300),
  CHECK (valid_until IS NULL OR valid_until >= valid_from)
);

CREATE INDEX IF NOT EXISTS portal_dataset_grants_scope_idx
  ON v9.portal_dataset_grants (organization_id, audience, status);

GRANT SELECT, INSERT, UPDATE ON v9.portal_dataset_grants TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0089_portal_dataset_grants.sql','sha256:v9-portal-dataset-grants-20261213')
ON CONFLICT (name) DO NOTHING;
