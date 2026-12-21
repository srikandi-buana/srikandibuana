-- 0066 — Token pengaturan ulang kata sandi (alur "Lupa sandi").
--
-- Satu baris per permintaan reset. DB menyimpan SHA-256(token mentah);
-- token mentah hanya dikirim ke email pemilik akun. Berlaku 2 jam,
-- sekali pakai (used_at menandai konsumsi).

CREATE TABLE v9.password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX password_reset_tokens_token_hash_key
  ON v9.password_reset_tokens (token_hash);
CREATE INDEX password_reset_tokens_account_idx
  ON v9.password_reset_tokens (account_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE v9.password_reset_tokens TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0066_password_reset_tokens.sql', 'sha256:v9-password-reset-tokens-20261207')
ON CONFLICT (name) DO NOTHING;
