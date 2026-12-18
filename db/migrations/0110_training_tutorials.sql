-- Langkah 40 — tutorial & video pembelajaran. Konten belajar terkelola
-- (artikel langkah + tautan video YouTube/Vimeo) yang tayang publik setelah
-- diterbitkan pengelola konten (gate cms:publish). Jejak perubahan dicatat
-- lewat v9.audit_events oleh aksi, bukan trigger.

CREATE TABLE IF NOT EXISTS v9.training_tutorials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  slug text NOT NULL,
  title text NOT NULL,
  summary text,
  body text NOT NULL,
  video_url text,
  duration_label text,
  category_label text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, slug),
  CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(slug) BETWEEN 2 AND 80),
  CHECK (length(btrim(title)) BETWEEN 3 AND 160),
  CHECK (summary IS NULL OR length(summary) <= 300),
  CHECK (length(btrim(body)) BETWEEN 1 AND 50000),
  CHECK (video_url IS NULL OR length(video_url) BETWEEN 8 AND 500),
  CHECK (duration_label IS NULL OR length(btrim(duration_label)) <= 40),
  CHECK (category_label IS NULL OR length(btrim(category_label)) <= 120)
);

CREATE INDEX IF NOT EXISTS training_tutorials_tayang_idx
  ON v9.training_tutorials (organization_id, created_at DESC)
  WHERE status = 'published';

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0110_training_tutorials.sql', 'sha256:training-tutorials-20261230')
ON CONFLICT (name) DO NOTHING;
