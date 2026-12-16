-- Follow-up records for manually handing over outgoing letters.
-- A log is never proof of sending, delivery, receipt, or acknowledgement.
CREATE TABLE IF NOT EXISTS v9.secretariat_document_handover_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  document_id uuid NOT NULL REFERENCES v9.secretariat_documents(id) ON DELETE RESTRICT,
  actor_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('planned', 'follow_up')),
  status text NOT NULL CHECK (status IN ('planned', 'follow_up')),
  recipient text NOT NULL CHECK (length(btrim(recipient)) BETWEEN 1 AND 300),
  method text NOT NULL CHECK (method IN ('manual', 'courier', 'internal')),
  planned_at timestamptz,
  completed_at timestamptz,
  note text CHECK (note IS NULL OR length(note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((action = 'planned' AND status = 'planned' AND planned_at IS NOT NULL AND completed_at IS NULL)
      OR (action = 'follow_up' AND status = 'follow_up' AND planned_at IS NULL AND completed_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS secretariat_document_handover_logs_document_created_idx
  ON v9.secretariat_document_handover_logs (document_id, created_at DESC);

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0094_secretariat_document_handover_logs.sql', 'sha256:secretariat-handover-logs-v1')
ON CONFLICT (name) DO NOTHING;
