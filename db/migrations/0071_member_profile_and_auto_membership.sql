-- Profil anggota lengkap (CV terstruktur) + foto profil/banner hero +
-- keanggotaan otomatis dengan No ID (KWT-YYYY-NNNN) saat verifikasi email.
--
-- Kebijakan (keputusan pengguna 2026-11-30): pendaftar yang email-nya
-- terverifikasi LANGSUNG menjadi anggota dan memperoleh No ID otomatis.
-- Individu tidak lagi memerlukan pengajuan/pengesahan; pengajuan hanya untuk
-- institusi/mitra (NGO, pemerintah, yayasan, dsb.).

-- ------------------------------------------------------------------
-- 1. Ringkasan diri + referensi foto profil & banner hero
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS v9.person_profiles (
  person_id uuid PRIMARY KEY REFERENCES v9.people(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  summary text NOT NULL DEFAULT '',
  avatar_asset_id uuid REFERENCES v9.file_assets(id),
  banner_asset_id uuid REFERENCES v9.file_assets(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS person_profiles_org_idx
  ON v9.person_profiles (organization_id);

-- ------------------------------------------------------------------
-- 2. Pendidikan
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS v9.person_educations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES v9.people(id) ON DELETE CASCADE,
  institution text NOT NULL,
  level text NOT NULL DEFAULT '',
  field_of_study text NOT NULL DEFAULT '',
  start_year integer,
  end_year integer,
  notes text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS person_educations_person_idx
  ON v9.person_educations (person_id, sort_order);

-- ------------------------------------------------------------------
-- 3. Pengalaman kerja & organisasi
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS v9.person_experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES v9.people(id) ON DELETE CASCADE,
  organization_name text NOT NULL,
  role_title text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'lainnya'
    CHECK (kind IN ('pekerjaan', 'organisasi', 'relawan', 'lainnya')),
  description text NOT NULL DEFAULT '',
  start_year integer,
  end_year integer,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS person_experiences_person_idx
  ON v9.person_experiences (person_id, sort_order);

-- ------------------------------------------------------------------
-- 4. Keterampilan
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS v9.person_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES v9.people(id) ON DELETE CASCADE,
  skill_label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (person_id, organization_id, skill_label)
);

CREATE INDEX IF NOT EXISTS person_skills_person_idx
  ON v9.person_skills (person_id, sort_order);

-- ------------------------------------------------------------------
-- 5. Hak akses aplikasi
-- ------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON v9.person_profiles TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON v9.person_educations TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON v9.person_experiences TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON v9.person_skills TO v9_app;

-- ------------------------------------------------------------------
-- 6. Backfill keanggotaan otomatis: setiap orang dengan pencatatan komunitas
--    yang email-nya sudah terverifikasi menjadi anggota aktif dengan No ID
--    otomatis (KWT-YYYY-NNNN, berlanjut dari nomor tertinggi tahun berjalan).
-- ------------------------------------------------------------------
DO $backfill$
DECLARE
  v_org uuid;
  v_year text := to_char(now(), 'YYYY');
  v_seq integer;
BEGIN
  SELECT id INTO v_org
  FROM v9.organizations
  WHERE slug = 'srikandi-buana' AND status = 'active'
  LIMIT 1;
  IF v_org IS NULL THEN
    RETURN;
  END IF;

  SELECT COALESCE(
      MAX((regexp_match(member_number, '^KWT-' || v_year || '-([0-9]+)$'))[1]::integer),
      0
    ) + 1
  INTO v_seq
  FROM v9.memberships
  WHERE organization_id = v_org
    AND member_number LIKE 'KWT-' || v_year || '-%';

  INSERT INTO v9.memberships (organization_id, person_id, member_number, status, valid_from)
  SELECT
    v_org,
    person.id,
    'KWT-' || v_year || '-' ||
      lpad((v_seq + row_number() OVER (ORDER BY person.created_at, person.id))::text, 4, '0'),
    'active',
    current_date
  FROM v9.people AS person
  WHERE person.status = 'active'
    AND EXISTS (
      SELECT 1 FROM v9.community_interests AS ci
      WHERE lower(ci.email) = lower(person.email)
        AND ci.email_verified_at IS NOT NULL
    )
    AND NOT EXISTS (
      SELECT 1 FROM v9.memberships AS existing
      WHERE existing.organization_id = v_org
        AND existing.person_id = person.id
        AND existing.status IN ('pending', 'active')
    );
END $backfill$;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0071_member_profile_and_auto_membership.sql', 'sha256:v9-member-profile-auto-id-20261130')
ON CONFLICT (name) DO NOTHING;
