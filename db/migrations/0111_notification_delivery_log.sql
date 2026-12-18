-- Langkah 41 — notifikasi push web + mobile yang konsisten. Log pengiriman
-- terpadu: setiap notifikasi yang dijadwalkan mencatat satu baris per kanal
-- (web/mobile) dengan status jujur (sent/skipped/failed/unavailable) —
-- termasuk saat dinonaktifkan lewat preferensi (skipped, bukan hilang diam).
-- Sumber kebenaran preferensi tetap pesan.preferensi.notifikasi_push.

CREATE TABLE IF NOT EXISTS v9.notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (length(btrim(kind)) BETWEEN 1 AND 60),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 500),
  url text NOT NULL DEFAULT '' CHECK (length(url) <= 500),
  channel text NOT NULL CHECK (channel IN ('web', 'mobile')),
  status text NOT NULL CHECK (status IN ('sent', 'skipped', 'failed', 'unavailable')),
  detail text CHECK (detail IS NULL OR length(detail) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_deliveries_user_idx
  ON v9.notification_deliveries (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notification_deliveries_org_idx
  ON v9.notification_deliveries (organization_id, created_at DESC);

GRANT SELECT, INSERT ON v9.notification_deliveries TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0111_notification_delivery_log.sql', 'sha256:notification-delivery-log-20261230')
ON CONFLICT (name) DO NOTHING;
