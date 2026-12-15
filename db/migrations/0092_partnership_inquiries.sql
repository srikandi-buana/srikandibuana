-- Sinkronisasi database dengan kode: tabel pengajuan penjajakan kerja sama
-- kelembagaan (kemitraan). Alur verifikasi email /kemitraan/verifikasi/[token]
-- dan tindakan src/app/actions/partnership-inquiries.ts merujuk tabel ini sejak
-- awal repo, tetapi DDL-nya belum pernah ada sehingga alur tersebut selalu
-- gagal membaca data. Bentuk mengikuti tabel jalur pendaftaran saudaranya
-- (0063): nomor referensi KMI- dari sekuens, token verifikasi sekali pakai
-- 48 jam dengan hash SHA-256, dan persetujuan syarat yang tercatat.

CREATE SEQUENCE IF NOT EXISTS v9.partnership_inquiry_reference_seq;

CREATE TABLE IF NOT EXISTS v9.partnership_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  reference_no text NOT NULL UNIQUE
    DEFAULT ('KMI-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('v9.partnership_inquiry_reference_seq')::text, 6, '0')),
  partner_name text NOT NULL CHECK (length(btrim(partner_name)) BETWEEN 2 AND 240),
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 160),
  email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) <= 254 AND position('@' IN email) > 1),
  phone text,
  purpose text NOT NULL CHECK (length(btrim(purpose)) BETWEEN 10 AND 2000),
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'baru' CHECK (status IN ('baru', 'ditindaklanjuti', 'arsip')),
  email_token_hash text,
  email_token_expires_at timestamptz,
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS partnership_inquiries_org_idx
  ON v9.partnership_inquiries (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS partnership_inquiries_token_idx
  ON v9.partnership_inquiries (email_token_hash)
  WHERE email_token_hash IS NOT NULL;

GRANT SELECT, INSERT, UPDATE ON v9.partnership_inquiries TO v9_app;
GRANT SELECT, UPDATE ON SEQUENCE v9.partnership_inquiry_reference_seq TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0092_partnership_inquiries.sql','sha256:v9-partnership-inquiries-20261130')
ON CONFLICT (name) DO NOTHING;
