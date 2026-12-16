-- Short-lived, single-use grants for opening a generated document's print view
-- in the device browser without transferring the mobile bearer token.
CREATE TABLE IF NOT EXISTS v9.secretariat_document_print_grants (
  token_hash char(64) PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  document_id uuid NOT NULL REFERENCES v9.secretariat_documents(id) ON DELETE RESTRICT,
  generation_id uuid NOT NULL REFERENCES v9.secretariat_document_generations(id) ON DELETE RESTRICT,
  file_revision integer,
  file_sha256 char(64) CHECK (file_sha256 IS NULL OR file_sha256 ~ '^[a-f0-9]{64}$'),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at),
  CHECK ((file_revision IS NULL AND file_sha256 IS NULL) OR (file_revision > 0 AND file_sha256 IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS secretariat_document_print_grants_expiry_idx
  ON v9.secretariat_document_print_grants (expires_at)
  WHERE consumed_at IS NULL;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0093_secretariat_document_mobile_print_grants.sql', 'sha256:mobile-document-print-grants-v1')
ON CONFLICT (name) DO NOTHING;
