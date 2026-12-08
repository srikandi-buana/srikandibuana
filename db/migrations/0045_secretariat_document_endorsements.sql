-- Account-based organizational approval, NOT a certified electronic signature.
-- Receipts are immutable; changing the current document/revision invalidates their current status.
CREATE TABLE IF NOT EXISTS v9.secretariat_document_endorsements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  document_id uuid NOT NULL REFERENCES v9.secretariat_documents(id) ON DELETE RESTRICT,
  generation_id uuid NOT NULL REFERENCES v9.secretariat_document_generations(id) ON DELETE RESTRICT,
  revision_no integer NOT NULL CHECK (revision_no > 0),
  content_sha256 char(64) NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  verification_token text NOT NULL UNIQUE CHECK (verification_token ~ '^[a-f0-9]{64}$'),
  signer_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  signer_name text NOT NULL,
  signer_role text NOT NULL CHECK (signer_role IN ('chair','secretary')),
  letter_kind text NOT NULL CHECK (letter_kind IN ('routine','strategic')),
  signed_at timestamptz NOT NULL,
  document_snapshot jsonb NOT NULL CHECK (jsonb_typeof(document_snapshot) = 'object'),
  CHECK (signer_role = 'chair' OR letter_kind = 'routine')
);
CREATE INDEX IF NOT EXISTS secretariat_endorsements_document_idx
  ON v9.secretariat_document_endorsements (document_id, signed_at DESC);
CREATE OR REPLACE FUNCTION v9.protect_secretariat_endorsement()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Document endorsements are immutable; create a new document revision for approval.';
END;
$$;
DROP TRIGGER IF EXISTS secretariat_endorsement_immutable ON v9.secretariat_document_endorsements;
CREATE TRIGGER secretariat_endorsement_immutable
BEFORE UPDATE OR DELETE ON v9.secretariat_document_endorsements
FOR EACH ROW EXECUTE FUNCTION v9.protect_secretariat_endorsement();
INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0045_secretariat_document_endorsements.sql', 'sha256:v9-secretariat-document-endorsements-20261129')
ON CONFLICT (name) DO NOTHING;
