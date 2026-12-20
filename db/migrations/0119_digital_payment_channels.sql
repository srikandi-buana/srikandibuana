-- 0119 — Kanal pembayaran digital QRIS/VA (langkah 51).
--
-- Organisasi mendaftarkan kanal bayar digitalnya (QRIS / rekening VA) —
-- nomor, pemegang rekening, dan gambar QRIS nyata, tanpa gateway pihak ketiga
-- yang tidak dimiliki. Pelanggan yang membayar lewat kanal tersebut mengajukan
-- klaim beserta bukti transfer; pengurus memverifikasi terhadap mutasi bank/
-- e-wallet NYATA: diterima → pembayaran dicatat ke business_order_payments
-- (alur penerimaan uang yang sudah ada) dan klaim terkaitkan; ditolak → alasan
-- tercatat. Tidak ada "verifikasi otomatis" — manusia yang membandingkan bukti.
--
-- JUJUR: status klaim hanya "menunggu_verifikasi | diterima | ditolak" —
-- klaim bukan pembayaran sebelum diverifikasi dan dicatatkan.

CREATE TABLE IF NOT EXISTS v9.payment_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  kind text NOT NULL CHECK (kind IN ('qris', 'va')),
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 2 AND 80),
  provider text NOT NULL DEFAULT '' CHECK (length(provider) <= 80),
  account_number text NOT NULL DEFAULT '' CHECK (length(account_number) <= 60),
  holder_name text NOT NULL DEFAULT '' CHECK (length(holder_name) <= 120),
  qr_asset_id uuid REFERENCES v9.file_assets (id) ON DELETE SET NULL,
  instructions text NOT NULL DEFAULT '' CHECK (length(instructions) <= 1000),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, label),
  UNIQUE (id, organization_id),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications (field_key, organization_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS v9.payment_channel_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  order_id uuid NOT NULL,
  channel_id uuid NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0 AND amount <= 9999999999999999),
  payer_note text NOT NULL DEFAULT '' CHECK (length(payer_note) <= 300),
  proof_asset_id uuid NOT NULL REFERENCES v9.file_assets (id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'menunggu_verifikasi'
    CHECK (status IN ('menunggu_verifikasi', 'diterima', 'ditolak')),
  reject_reason text CHECK (reject_reason IS NULL OR length(btrim(reject_reason)) BETWEEN 3 AND 500),
  verified_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  verified_at timestamptz,
  payment_id uuid REFERENCES v9.business_order_payments (id) ON DELETE RESTRICT,
  created_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'menunggu_verifikasi' AND verified_by IS NULL AND verified_at IS NULL AND reject_reason IS NULL AND payment_id IS NULL)
    OR (status = 'diterima' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND payment_id IS NOT NULL AND reject_reason IS NULL)
    OR (status = 'ditolak' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND reject_reason IS NOT NULL AND payment_id IS NULL)
  ),
  UNIQUE (id, organization_id),
  FOREIGN KEY (order_id, organization_id, field_key)
    REFERENCES v9.business_orders (id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (channel_id, organization_id)
    REFERENCES v9.payment_channels (id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS payment_channels_org_idx
  ON v9.payment_channels (organization_id, is_active);
CREATE INDEX IF NOT EXISTS payment_channel_claims_queue_idx
  ON v9.payment_channel_claims (organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_channel_claims_order_idx
  ON v9.payment_channel_claims (order_id, organization_id);

GRANT SELECT, INSERT, UPDATE ON v9.payment_channels TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.payment_channel_claims TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0119_digital_payment_channels.sql', 'sha256:digital-payment-channels-20261230')
ON CONFLICT (name) DO NOTHING;
