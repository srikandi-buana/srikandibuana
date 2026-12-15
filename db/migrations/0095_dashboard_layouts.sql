-- Tata Letak Beranda & Dashboard Builder: tata letak widget Beranda Aplikasi
-- per dashboard domain (audience) dan per peran, plus widget bebas (kartu
-- tautan kustom). Setiap baris = satu susunan (urutan widget yang tampil,
-- jumlah kolom, daftar widget bebas) untuk pasangan (dashboard domain, peran).
-- role_key kosong ('') = bawaan domain; selain itu = penimpaan per peran.
-- Layout hanya mengatur tampilan — kueri data dan pembatasan akses tetap
-- diperiksa di server per widget.

CREATE TABLE IF NOT EXISTS v9.dashboard_layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  dashboard_key text NOT NULL CHECK (length(btrim(dashboard_key)) BETWEEN 1 AND 40),
  role_key text NOT NULL DEFAULT '' CHECK (length(role_key) <= 40),
  columns smallint NOT NULL DEFAULT 1 CHECK (columns IN (1, 2)),
  widget_order jsonb NOT NULL CHECK (jsonb_typeof(widget_order) = 'array'),
  custom_widgets jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(custom_widgets) = 'array'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 0),
  updated_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, dashboard_key, role_key)
);

CREATE INDEX IF NOT EXISTS dashboard_layouts_org_key_idx
  ON v9.dashboard_layouts (organization_id, dashboard_key);

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.dashboard_layouts TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0095_dashboard_layouts.sql','sha256:dashboard-layouts-20261130')
ON CONFLICT (name) DO NOTHING;
