-- 0051 — Approval delegations (Matriks Role & Workflow v1.0, Blueprint 7.4)
--
-- Delegasi penyetuju: tercatat, beralasan, dan dibatasi rentang waktu
-- (mulai–berakhir). Kekuasaan yang boleh didelegasikan dibatasi daftar
-- persetujuan; delegasi tidak pernah menghapus guard "pengaju ≠ penyetuju"
-- (guard tersebut berada di SQL tiap aksi persetujuan).

CREATE TABLE IF NOT EXISTS v9.approval_delegations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  delegator_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  delegate_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  powers text[] NOT NULL,
  reason text NOT NULL,
  valid_from timestamptz NOT NULL,
  valid_until timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CONSTRAINT approval_delegations_window_ok CHECK (valid_until > valid_from),
  CONSTRAINT approval_delegations_distinct_people CHECK (delegate_user_id <> delegator_user_id),
  CONSTRAINT approval_delegations_reason_ok CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
  CONSTRAINT approval_delegations_powers_ok CHECK (
    powers <@ ARRAY[
      'organization:team:approve',
      'finance:journal:approve',
      'finance:accounts:approve',
      'finance:budget:approve'
    ]::text[]
  ),
  CONSTRAINT approval_delegations_powers_not_empty CHECK (COALESCE(array_length(powers, 1), 0) >= 1)
);

CREATE INDEX IF NOT EXISTS approval_delegations_delegate_window_idx
  ON v9.approval_delegations (delegate_user_id, valid_from, valid_until)
  WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS approval_delegations_org_created_idx
  ON v9.approval_delegations (organization_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.approval_delegations TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0051_approval_delegations.sql', 'sha256:approval-delegations-v1')
ON CONFLICT (name) DO NOTHING;
