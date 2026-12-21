-- 0082 — Mobile native push token registry (Android/iOS).
-- Stores device push tokens for the Srikandi Buana mobile app (Expo/FCM/APNs).
-- This is the registration foundation only; actual push delivery depends on
-- provider credentials being configured (FCM/APNs). Web Push remains separate
-- in pesan.langganan_push.
-- Additive / non-destructive.

CREATE TABLE IF NOT EXISTS v9.mobile_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE CASCADE,
  token text NOT NULL,
  provider text NOT NULL DEFAULT 'expo' CHECK (provider IN ('expo', 'fcm', 'apns')),
  platform text NOT NULL CHECK (platform IN ('android', 'ios')),
  device_name text,
  app_version text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  failure_count integer NOT NULL DEFAULT 0,
  last_failure_at timestamptz,
  CONSTRAINT mobile_push_tokens_token_unique UNIQUE (token)
);

CREATE INDEX IF NOT EXISTS mobile_push_tokens_user_idx
  ON v9.mobile_push_tokens (user_id, organization_id);

CREATE INDEX IF NOT EXISTS mobile_push_tokens_active_idx
  ON v9.mobile_push_tokens (user_id)
  WHERE revoked_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.mobile_push_tokens TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0082_mobile_push_tokens.sql', 'sha256:mobile-push-tokens-20261211')
ON CONFLICT (name) DO NOTHING;
