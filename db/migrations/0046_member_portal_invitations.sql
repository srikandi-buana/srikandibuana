-- Staff-mediated onboarding; never creates privileged roles or sends mail automatically.
CREATE TABLE IF NOT EXISTS v9.member_portal_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  membership_id uuid NOT NULL REFERENCES v9.memberships(id) ON DELETE RESTRICT,
  email text NOT NULL CHECK (email = lower(btrim(email))),
  token_hash char(64) NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '48 hours'),
  consumed_at timestamptz,
  revoked_at timestamptz,
  CHECK (expires_at > created_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS member_portal_invitation_open_uq
  ON v9.member_portal_invitations(membership_id) WHERE consumed_at IS NULL AND revoked_at IS NULL;
INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0046_member_portal_invitations.sql','sha256:v9-member-portal-invitations-20261129')
ON CONFLICT (name) DO NOTHING;
