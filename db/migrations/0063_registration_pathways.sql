-- Jalur pendaftaran terpisah: komunitas & partisipasi + mitra & pemangku kepentingan.
-- Prinsip: satu mekanisme pendaftaran tidak dipaksakan untuk semua pihak.
--   1. Keanggotaan resmi tetap pada alur membership_interests (verifikasi identitas,
--      persetujuan, dan status keanggotaan mengikuti proses pengesahan yang berlaku).
--   2. Komunitas & partisipasi dicatat ringan di sini (tanpa pengesahan; TIDAK
--      menjadikan pendaftar anggota resmi).
--   3. Mitra & pemangku kepentingan dicatat terpisah di sini (kelembagaan:
--      bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen).

CREATE SEQUENCE IF NOT EXISTS v9.community_interest_reference_seq;

CREATE TABLE IF NOT EXISTS v9.community_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  reference_no text NOT NULL UNIQUE
    DEFAULT ('KMT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('v9.community_interest_reference_seq')::text, 6, '0')),
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 2 AND 160),
  email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) <= 254 AND position('@' IN email) > 1),
  phone text,
  participation_area text NOT NULL CHECK (participation_area IN ('kegiatan', 'belajar', 'kontribusi', 'relawan', 'komunitas', 'lainnya')),
  message text CHECK (message IS NULL OR length(message) <= 1000),
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'baru' CHECK (status IN ('baru', 'ditindaklanjuti', 'arsip')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_interests_org_idx
  ON v9.community_interests (organization_id, created_at DESC);

CREATE SEQUENCE IF NOT EXISTS v9.stakeholder_interest_reference_seq;

CREATE TABLE IF NOT EXISTS v9.stakeholder_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  reference_no text NOT NULL UNIQUE
    DEFAULT ('MIT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('v9.stakeholder_interest_reference_seq')::text, 6, '0')),
  institution_name text NOT NULL CHECK (length(btrim(institution_name)) BETWEEN 2 AND 240),
  institution_type text NOT NULL CHECK (institution_type IN ('ngo', 'yayasan-internasional', 'perusahaan', 'kementerian', 'pemerintah-daerah', 'lembaga', 'pendukung')),
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 160),
  contact_role text,
  email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) <= 254 AND position('@' IN email) > 1),
  phone text,
  involvement_form text NOT NULL CHECK (length(btrim(involvement_form)) BETWEEN 2 AND 500),
  working_area text NOT NULL CHECK (working_area IN ('nasional', 'daerah', 'internasional')),
  authority_notes text,
  commitment_notes text,
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'baru' CHECK (status IN ('baru', 'ditindaklanjuti', 'arsip')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stakeholder_interests_org_idx
  ON v9.stakeholder_interests (organization_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON v9.community_interests TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.stakeholder_interests TO v9_app;
GRANT SELECT, UPDATE ON SEQUENCE v9.community_interest_reference_seq TO v9_app;
GRANT SELECT, UPDATE ON SEQUENCE v9.stakeholder_interest_reference_seq TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0063_registration_pathways.sql', 'sha256:v9-registration-pathways-20261205')
ON CONFLICT (name) DO NOTHING;
