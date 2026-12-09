-- Alur pendaftaran anggota: email pendaftar + verifikasi tautan sekali pakai.
-- Tahap ini menambah verifikasi email SEBELUM peninjauan; keputusan, aktivasi
-- keanggotaan, dan pembuatan akun tetap pada proses resmi yang berlaku.
ALTER TABLE v9.membership_interests
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_token_hash char(64),
  ADD COLUMN IF NOT EXISTS email_token_expires_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'membership_interests_email_norm') THEN
    ALTER TABLE v9.membership_interests ADD CONSTRAINT membership_interests_email_norm
      CHECK (email IS NULL OR (email = lower(btrim(email)) AND length(email) <= 254 AND position('@' IN email) > 1));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS membership_interest_email_token_uq
  ON v9.membership_interests (email_token_hash) WHERE email_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS membership_interest_email_idx
  ON v9.membership_interests (email) WHERE email IS NOT NULL;

GRANT SELECT, INSERT, UPDATE ON v9.membership_interests TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0052_membership_interest_email.sql','sha256:v9-membership-interest-email-20261201')
ON CONFLICT (name) DO NOTHING;
