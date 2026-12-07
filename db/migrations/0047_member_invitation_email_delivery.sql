-- Old invitations remain explicitly staff-verified manual capabilities.
ALTER TABLE v9.member_portal_invitations
  ADD COLUMN IF NOT EXISTS delivery_method text NOT NULL DEFAULT 'manual'
    CHECK (delivery_method IN ('manual','email')),
  ADD COLUMN IF NOT EXISTS smtp_accepted_at timestamptz;

INSERT INTO v9.schema_migrations(name,checksum)
VALUES ('0047_member_invitation_email_delivery.sql','sha256:v9-member-invitation-smtp-20261129')
ON CONFLICT (name) DO NOTHING;
