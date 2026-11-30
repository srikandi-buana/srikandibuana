-- v9chunk:6
-- ==== 0043_shared_cloudinary_file_service.sql ====
-- Centralized, tenant-scoped file service backed by private Cloudinary assets.
CREATE TABLE IF NOT EXISTS v9.file_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  uploaded_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  category text NOT NULL DEFAULT 'general',
  scope_kind text NOT NULL DEFAULT 'self' CHECK (scope_kind IN ('organization', 'field', 'self')),
  scope_ref text,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 3145728),
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  cloudinary_asset_id text NOT NULL UNIQUE,
  cloudinary_public_id text NOT NULL UNIQUE,
  cloudinary_resource_type text NOT NULL CHECK (cloudinary_resource_type IN ('image', 'video', 'raw')),
  cloudinary_delivery_type text NOT NULL DEFAULT 'authenticated' CHECK (cloudinary_delivery_type = 'authenticated'),
  cloudinary_version bigint NOT NULL,
  cloudinary_format text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CHECK (length(btrim(file_name)) BETWEEN 1 AND 180),
  CHECK ((scope_kind = 'field' AND scope_ref IS NOT NULL) OR (scope_kind <> 'field' AND scope_ref IS NULL))
);

CREATE INDEX IF NOT EXISTS file_assets_org_created_idx
  ON v9.file_assets (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS file_assets_owner_created_idx
  ON v9.file_assets (uploaded_by, created_at DESC);
CREATE INDEX IF NOT EXISTS file_assets_scope_idx
  ON v9.file_assets (organization_id, scope_kind, scope_ref, status);

CREATE TABLE IF NOT EXISTS v9.file_share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_asset_id uuid NOT NULL REFERENCES v9.file_assets(id) ON DELETE RESTRICT,
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  token_hash char(64) NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  max_downloads integer CHECK (max_downloads IS NULL OR max_downloads BETWEEN 1 AND 1000),
  download_count integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS file_share_links_active_idx
  ON v9.file_share_links (file_asset_id, expires_at DESC)
  WHERE revoked_at IS NULL;

ALTER TABLE v9.secretariat_document_files
  ADD COLUMN IF NOT EXISTS asset_id uuid REFERENCES v9.file_assets(id) ON DELETE RESTRICT;
ALTER TABLE v9.secretariat_document_files
  ALTER COLUMN file_data DROP NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'secretariat_document_files_storage_check'
      AND conrelid = 'v9.secretariat_document_files'::regclass
  ) THEN
    ALTER TABLE v9.secretariat_document_files
      ADD CONSTRAINT secretariat_document_files_storage_check
      CHECK (file_data IS NOT NULL OR asset_id IS NOT NULL);
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS secretariat_document_files_asset_uq
  ON v9.secretariat_document_files(asset_id) WHERE asset_id IS NOT NULL;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0043_shared_cloudinary_file_service.sql', 'sha256:shared-cloudinary-file-service-v1')
ON CONFLICT (name) DO NOTHING;
-- ==== 0044_task_notification_reads.sql ====
-- Task inbox receipts are personal; source tasks remain authoritative.
-- Apply in isolated Preview first. No deployment-time automatic migration.
CREATE TABLE IF NOT EXISTS v9.task_notification_reads (
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES v9.field_tasks(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, task_id)
);
-- The runtime can only list and insert receipts; no bulk update/delete access.
GRANT SELECT, INSERT ON TABLE v9.task_notification_reads TO v9_app;
INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0044_task_notification_reads.sql', 'sha256:task-notification-reads-v1')
ON CONFLICT (name) DO NOTHING;
-- ==== 0045_secretariat_document_endorsements.sql ====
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
-- ==== 0046_member_portal_invitations.sql ====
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
-- ==== 0047_member_invitation_email_delivery.sql ====
-- Old invitations remain explicitly staff-verified manual capabilities.
ALTER TABLE v9.member_portal_invitations
  ADD COLUMN IF NOT EXISTS delivery_method text NOT NULL DEFAULT 'manual'
    CHECK (delivery_method IN ('manual','email')),
  ADD COLUMN IF NOT EXISTS smtp_accepted_at timestamptz;

INSERT INTO v9.schema_migrations(name,checksum)
VALUES ('0047_member_invitation_email_delivery.sql','sha256:v9-member-invitation-smtp-20261129')
ON CONFLICT (name) DO NOTHING;
-- ==== 0048_activity_email_outbox.sql ====
-- Transactional events, no email addresses or message bodies stored in queue.
CREATE TABLE IF NOT EXISTS v9.activity_email_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES v9.organizations(id),
 user_id uuid NOT NULL REFERENCES v9.user_accounts(id), source_type text NOT NULL CHECK(source_type IN ('task','meeting')),
 source_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('assigned','status','reminder','agenda')),
 dedupe_key text NOT NULL UNIQUE, state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','accepted','skipped','failed')),
 attempts int NOT NULL DEFAULT 0, available_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz,
 accepted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_email_pending ON v9.activity_email_outbox(state,available_at);
CREATE TABLE IF NOT EXISTS v9.meeting_email_recipients (
 organization_id uuid NOT NULL REFERENCES v9.organizations(id), meeting_id uuid NOT NULL REFERENCES v9.secretariat_meetings(id),
 user_id uuid NOT NULL REFERENCES v9.user_accounts(id), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(meeting_id,user_id)
);
CREATE TABLE IF NOT EXISTS v9.activity_email_preferences (
 organization_id uuid NOT NULL REFERENCES v9.organizations(id), user_id uuid NOT NULL REFERENCES v9.user_accounts(id),
 enabled boolean NOT NULL DEFAULT true, PRIMARY KEY(organization_id,user_id)
);
GRANT SELECT,INSERT,UPDATE ON v9.activity_email_outbox,v9.activity_email_preferences TO v9_app;
GRANT SELECT,INSERT,DELETE ON v9.meeting_email_recipients TO v9_app;
CREATE OR REPLACE FUNCTION v9.queue_task_email() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.assigned_to_user_id IS NOT NULL THEN
  IF TG_OP='INSERT' OR NEW.assigned_to_user_id IS DISTINCT FROM OLD.assigned_to_user_id THEN
   INSERT INTO v9.activity_email_outbox(organization_id,user_id,source_type,source_id,kind,dedupe_key)
   VALUES(NEW.organization_id,NEW.assigned_to_user_id,'task',NEW.id,'assigned',gen_random_uuid()::text);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
   INSERT INTO v9.activity_email_outbox(organization_id,user_id,source_type,source_id,kind,dedupe_key)
   VALUES(NEW.organization_id,NEW.assigned_to_user_id,'task',NEW.id,'status',gen_random_uuid()::text);
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS task_email_event ON v9.field_tasks;
CREATE TRIGGER task_email_event AFTER INSERT OR UPDATE ON v9.field_tasks FOR EACH ROW EXECUTE FUNCTION v9.queue_task_email();
CREATE OR REPLACE FUNCTION v9.queue_meeting_email() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='meeting_email_recipients' THEN
  INSERT INTO v9.activity_email_outbox(organization_id,user_id,source_type,source_id,kind,dedupe_key)
  VALUES(NEW.organization_id,NEW.user_id,'meeting',NEW.meeting_id,'agenda',gen_random_uuid()::text);
 ELSE
  IF ROW(NEW.status,NEW.meeting_date,NEW.time_label,NEW.location,NEW.title) IS DISTINCT FROM ROW(OLD.status,OLD.meeting_date,OLD.time_label,OLD.location,OLD.title) THEN
   INSERT INTO v9.activity_email_outbox(organization_id,user_id,source_type,source_id,kind,dedupe_key)
   SELECT NEW.organization_id,r.user_id,'meeting',NEW.id,'status',gen_random_uuid()::text
   FROM v9.meeting_email_recipients r WHERE r.meeting_id=NEW.id AND r.organization_id=NEW.organization_id;
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS meeting_email_event ON v9.secretariat_meetings;
CREATE TRIGGER meeting_email_event AFTER UPDATE ON v9.secretariat_meetings FOR EACH ROW EXECUTE FUNCTION v9.queue_meeting_email();
DROP TRIGGER IF EXISTS meeting_recipient_email_event ON v9.meeting_email_recipients;
CREATE TRIGGER meeting_recipient_email_event AFTER INSERT ON v9.meeting_email_recipients FOR EACH ROW EXECUTE FUNCTION v9.queue_meeting_email();
INSERT INTO v9.schema_migrations(name,checksum) VALUES('0048_activity_email_outbox.sql','sha256:activity-email-outbox-v1') ON CONFLICT DO NOTHING;
-- ==== 0049_activity_email_controls.sql ====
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
