-- Pendaftaran berjenjang: daftar (setuju S&K) → verifikasi email → otomatis masuk
-- komunitas → dapat memilih mengajukan Keanggotaan Resmi atau Mitra & Pemangku
-- Kepentingan. Informasi pemisahan jalur hanya untuk sistem (administrasi terpisah).
-- Tautan verifikasi komunitas: sekali pakai, 48 jam, hash disimpan.

ALTER TABLE v9.community_interests
  ADD COLUMN IF NOT EXISTS email_token_hash text,
  ADD COLUMN IF NOT EXISTS email_token_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS community_interests_email_token_idx
  ON v9.community_interests (email_token_hash)
  WHERE email_token_hash IS NOT NULL;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0064_community_staged_verification.sql', 'sha256:v9-community-staged-20261206')
ON CONFLICT (name) DO NOTHING;
