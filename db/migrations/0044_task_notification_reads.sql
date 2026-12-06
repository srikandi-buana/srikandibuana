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
