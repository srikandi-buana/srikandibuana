CREATE TABLE IF NOT EXISTS v9.activity_email_settings (
 organization_id uuid PRIMARY KEY REFERENCES v9.organizations(id),
 settings jsonb NOT NULL CHECK(jsonb_typeof(settings)='object'),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_by uuid REFERENCES v9.user_accounts(id), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS v9.activity_email_tests (
 organization_id uuid NOT NULL REFERENCES v9.organizations(id), user_id uuid NOT NULL REFERENCES v9.user_accounts(id),
 requested_at timestamptz NOT NULL DEFAULT now(), state text NOT NULL DEFAULT 'sending' CHECK(state IN ('sending','accepted','failed')),
 PRIMARY KEY(organization_id,user_id)
);
ALTER TABLE v9.activity_email_preferences
 ADD COLUMN IF NOT EXISTS assigned boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS status boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS agenda boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS reminder boolean NOT NULL DEFAULT true;
GRANT SELECT,INSERT,UPDATE ON v9.activity_email_settings,v9.activity_email_tests TO v9_app;
INSERT INTO v9.schema_migrations(name,checksum) VALUES('0049_activity_email_controls.sql','sha256:activity-email-controls-v1') ON CONFLICT DO NOTHING;
