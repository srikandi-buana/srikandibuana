-- 0056 — CMS halaman situs publik + riwayat revisi (Website Studio).
-- Setiap penyimpanan halaman menciptakan satu baris revisi (snapshot penuh).
-- Pemulihan revisi lama menambahkan revisi baru dengan restored_from, sehingga
-- riwayat tidak pernah dihapus. Halaman berstatus 'draft' tidak tampil publik.

CREATE TABLE IF NOT EXISTS v9.website_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  slug text NOT NULL
    CHECK (slug = lower(btrim(slug)) AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 2 AND 80),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 160),
  summary text CHECK (summary IS NULL OR char_length(summary) <= 300),
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 50000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, slug)
);

CREATE TABLE IF NOT EXISTS v9.website_page_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES v9.website_pages(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  revision integer NOT NULL CHECK (revision >= 1),
  title text NOT NULL,
  summary text,
  content text NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'published')),
  change_note text CHECK (change_note IS NULL OR char_length(change_note) <= 200),
  restored_from integer,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, revision)
);

CREATE INDEX IF NOT EXISTS website_pages_org_status_idx
  ON v9.website_pages(organization_id, status, slug);

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.website_pages TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON v9.website_page_revisions TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0056_website_page_cms.sql', 'sha256:v9-website-page-cms-20261202')
ON CONFLICT (name) DO NOTHING;
