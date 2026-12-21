-- 0121_organization_applications.sql — Onboarding mandiri organisasi baru (langkah 53).
--
-- (1) Multi-tenant v9.field_applications: kunci unik global (field_key PRIMARY KEY,
--     route UNIQUE) menjadi unik PER ORGANISASI — organisasi kedua dst. berhak atas
--     registri aplikasi bidang yang sama seperti organisasi pendiri. Semua query
--     runtime sudah membatasi per organization_id (diaudit), jadi perubahan kunci
--     ini tidak mengubah perilaku baca yang ada.
-- (2) v9.organization_applications: pengajuan organisasi baru dari publik
--     (self-serve) — menunggu keputusan super admin platform; saat disetujui,
--     sistem memprovision organisasi lengkap + administrator pertama. Kata sandi
--     disimpan TER-HASH hanya selama status menunggu; ikut terhapus saat keputusan.

-- (1) Kunci unik multi-tenant.
ALTER TABLE v9.field_applications
  DROP CONSTRAINT IF EXISTS field_applications_pkey;
ALTER TABLE v9.field_applications
  ADD PRIMARY KEY (organization_id, field_key);
ALTER TABLE v9.field_applications
  DROP CONSTRAINT IF EXISTS field_applications_route_key;
ALTER TABLE v9.field_applications
  ADD CONSTRAINT field_applications_org_route_uq UNIQUE (organization_id, route);

-- (2) Pengajuan organisasi baru.
CREATE SEQUENCE IF NOT EXISTS v9.organization_application_reference_seq;

CREATE TABLE IF NOT EXISTS v9.organization_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_no text NOT NULL UNIQUE
    DEFAULT ('ORG-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('v9.organization_application_reference_seq')::text, 6, '0')),
  -- Organisasi yang diajukan.
  legal_name text NOT NULL CHECK (length(btrim(legal_name)) BETWEEN 3 AND 200),
  short_name text NOT NULL CHECK (length(btrim(short_name)) BETWEEN 2 AND 80),
  requested_slug text NOT NULL
    CHECK (requested_slug = lower(btrim(requested_slug))
      AND requested_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      AND length(requested_slug) BETWEEN 3 AND 60),
  address text CHECK (address IS NULL OR length(btrim(address)) <= 300),
  -- Calon administrator organisasi.
  admin_full_name text NOT NULL CHECK (length(btrim(admin_full_name)) BETWEEN 3 AND 160),
  admin_email text NOT NULL
    CHECK (admin_email = lower(btrim(admin_email)) AND length(admin_email) <= 254 AND position('@' IN admin_email) > 1),
  admin_phone text CHECK (admin_phone IS NULL OR length(btrim(admin_phone)) BETWEEN 8 AND 32),
  admin_password_hash text,
  -- Persetujuan pemrosesan data.
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL,
  -- Keputusan pengelola platform.
  status text NOT NULL DEFAULT 'menunggu'
    CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
  reviewed_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text CHECK (review_note IS NULL OR length(btrim(review_note)) BETWEEN 3 AND 500),
  -- Hasil provisioning (terisi saat disetujui).
  organization_id uuid REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  admin_account_id uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Hash kata sandi hanya ada selama menunggu; ikut terhapus saat keputusan.
  CHECK ((status = 'menunggu') = (admin_password_hash IS NOT NULL)),
  CHECK (status = 'menunggu' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
  CHECK (status <> 'ditolak' OR review_note IS NOT NULL),
  CHECK (status <> 'disetujui' OR (organization_id IS NOT NULL AND admin_account_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS organization_applications_pending_email_uq
  ON v9.organization_applications (admin_email) WHERE status = 'menunggu';
CREATE UNIQUE INDEX IF NOT EXISTS organization_applications_pending_slug_uq
  ON v9.organization_applications (requested_slug) WHERE status = 'menunggu';
CREATE INDEX IF NOT EXISTS organization_applications_status_idx
  ON v9.organization_applications (status, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON v9.organization_applications TO v9_app;
GRANT SELECT, UPDATE ON SEQUENCE v9.organization_application_reference_seq TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0121_organization_applications.sql', 'sha256:organization-applications-20261130')
ON CONFLICT (name) DO NOTHING;
