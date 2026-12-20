-- 0120_organization_subscriptions.sql — Langganan organisasi (Gelombang M, langkah 52).
--
-- Model langganan bertingkat (dasar | pro | lembaga) + paywall modul premium
-- (ai | bank | mobile). SATU catatan langganan per organisasi (status saat ini);
-- riwayat perubahan tercatat permanen di v9.audit_events (action
-- 'subscription.changed'). Penagihan uang dikelola MANUAL di luar platform
-- (tanpa gateway) — kolom di sini mencatat KEPUTUSAN langganan, bukan pembayaran.

CREATE TABLE IF NOT EXISTS v9.organization_subscriptions (
  organization_id uuid PRIMARY KEY
    REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  tier text NOT NULL
    CHECK (tier IN ('dasar', 'pro', 'lembaga')),
  status text NOT NULL DEFAULT 'aktif'
    CHECK (status IN ('aktif', 'masa_tenggang', 'berakhir')),
  valid_from date NOT NULL DEFAULT current_date,
  valid_until date,
  granted_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  grant_reason text NOT NULL
    CHECK (length(btrim(grant_reason)) BETWEEN 3 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_until IS NULL OR valid_until >= valid_from)
);

-- Organisasi pendiri memperoleh paket penuh (tanpa batas waktu) agar tidak ada
-- fitur yang tiba-tiba terkunci saat migrasi ini berjalan di produksi.
INSERT INTO v9.organization_subscriptions (
  organization_id, tier, status, valid_from, valid_until, granted_by, grant_reason
)
SELECT o.id, 'lembaga', 'aktif', current_date, NULL, NULL,
  'Organisasi pendiri — paket Lembaga penuh tanpa batas waktu (keputusan peluncuran platform).'
FROM v9.organizations AS o
WHERE o.slug = 'srikandi-buana'
ON CONFLICT (organization_id) DO NOTHING;

GRANT SELECT, INSERT, UPDATE ON v9.organization_subscriptions TO v9_app;

INSERT INTO v9.schema_migrations(name,checksum)
VALUES('0120_organization_subscriptions.sql','sha256:organization-subscriptions-20261130')
ON CONFLICT(name) DO NOTHING;
