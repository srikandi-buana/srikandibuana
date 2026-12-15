-- Persetujuan & Pengembalian Perubahan (Release Studio): register persetujuan
-- rilis yang dikelola Studio — pengajuan dengan daftar periksa gerbang rilis
-- (pemeriksaan kode, preview, uji fungsional, uji perangkat, persetujuan
-- production), keputusan oleh pihak lain selain pengaju, dan pembatalan oleh
-- pengaju. Catatan ini mengelola persetujuan; riwayat commit dan deployment
-- tetap diperiksa pada GitHub dan Vercel.

CREATE SEQUENCE IF NOT EXISTS v9.release_approval_reference_seq;

CREATE TABLE IF NOT EXISTS v9.release_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  reference_no text NOT NULL UNIQUE
    DEFAULT ('RILIS-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('v9.release_approval_reference_seq')::text, 6, '0')),
  commit_ref text NOT NULL CHECK (length(btrim(commit_ref)) BETWEEN 3 AND 100),
  notes text NOT NULL CHECK (length(btrim(notes)) BETWEEN 10 AND 1000),
  gates jsonb NOT NULL CHECK (jsonb_typeof(gates) = 'object'),
  status text NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'disetujui', 'ditolak', 'dibatalkan')),
  requested_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  decided_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  decision_reason text CHECK (decision_reason IS NULL OR length(btrim(decision_reason)) BETWEEN 3 AND 1000),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status IN ('disetujui', 'ditolak') AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND decision_reason IS NOT NULL)
    OR (status IN ('menunggu', 'dibatalkan') AND decided_by IS NULL AND decided_at IS NULL)
  ),
  CHECK (status <> 'dibatalkan' OR decision_reason IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS release_approvals_org_created_idx
  ON v9.release_approvals (organization_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON v9.release_approvals TO v9_app;
GRANT SELECT, UPDATE ON SEQUENCE v9.release_approval_reference_seq TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0094_release_approvals.sql','sha256:release-approvals-20261130')
ON CONFLICT (name) DO NOTHING;
