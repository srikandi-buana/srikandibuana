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
