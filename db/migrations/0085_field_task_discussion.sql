-- Native task discussion notes and private attachments. Comments are append-only;
-- task visibility, upload ownership, and authorship are enforced by server APIs.
CREATE UNIQUE INDEX IF NOT EXISTS field_tasks_id_org_uq
  ON v9.field_tasks (id, organization_id);

CREATE TABLE IF NOT EXISTS v9.field_task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  task_id uuid NOT NULL,
  author_user_id uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_task_comments_task_org_fk
    FOREIGN KEY (task_id, organization_id)
    REFERENCES v9.field_tasks (id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS field_task_comments_task_created_idx
  ON v9.field_task_comments (organization_id, task_id, created_at, id);

CREATE TABLE IF NOT EXISTS v9.field_task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  task_id uuid NOT NULL,
  file_asset_id uuid NOT NULL REFERENCES v9.file_assets(id) ON DELETE RESTRICT,
  uploaded_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_task_attachments_task_org_fk
    FOREIGN KEY (task_id, organization_id)
    REFERENCES v9.field_tasks (id, organization_id) ON DELETE CASCADE,
  CONSTRAINT field_task_attachments_asset_uq UNIQUE (organization_id, task_id, file_asset_id)
);

CREATE INDEX IF NOT EXISTS field_task_attachments_task_created_idx
  ON v9.field_task_attachments (organization_id, task_id, created_at DESC);

GRANT SELECT, INSERT ON TABLE v9.field_task_comments, v9.field_task_attachments TO v9_app;
REVOKE UPDATE, DELETE ON TABLE v9.field_task_comments, v9.field_task_attachments FROM v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0085_field_task_discussion.sql', 'sha256:field-task-discussion-v1')
ON CONFLICT (name) DO NOTHING;
