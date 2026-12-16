-- Pengembalian dana, pembalikan penerimaan, dan sengketa transaksi POS.
-- Register pengembalian (RET-) mencatat uang yang kembali kepada pelanggan
-- atau pembalikan kuitansi penerimaan yang belum ditautkan ke jurnal.
-- Register sengketa (SGK-) menandai transaksi yang disengketakan sampai
-- diselesaikan; sengketa terbuka menghalangi penautan kuitansi ke jurnal.
-- Semua catatan permanen untuk audit — pembatalan lewat status, bukan hapus.
-- Seperti kuitansi, catatan ini TIDAK mengubah saldo buku besar; penyesuaian
-- laporan keuangan tetap lewat jurnal (termasuk jurnal pembalik) oleh Bendahara.

CREATE SEQUENCE IF NOT EXISTS v9.business_payment_refund_reference_seq;

CREATE SEQUENCE IF NOT EXISTS v9.business_payment_dispute_reference_seq;

CREATE TABLE IF NOT EXISTS v9.business_order_payment_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'RET-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.business_payment_refund_reference_seq')::text, 6, '0')
  ),
  payment_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('pengembalian_dana', 'pembalikan_penerimaan')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  status text NOT NULL DEFAULT 'tercatat' CHECK (status IN ('tercatat', 'dibatalkan')),
  recorded_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (payment_id, organization_id, field_key)
    REFERENCES v9.business_order_payments(id, organization_id, field_key) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS business_order_payment_refunds_org_payment_idx
  ON v9.business_order_payment_refunds (organization_id, payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.business_order_payment_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'SGK-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.business_payment_dispute_reference_seq')::text, 6, '0')
  ),
  payment_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  status text NOT NULL DEFAULT 'terbuka'
    CHECK (status IN ('terbuka', 'diselesaikan', 'ditolak')),
  resolution_note text
    CHECK (resolution_note IS NULL OR length(btrim(resolution_note)) BETWEEN 3 AND 500),
  opened_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  resolved_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  CHECK (
    (status = 'terbuka' AND resolution_note IS NULL AND resolved_by IS NULL AND resolved_at IS NULL)
    OR
    (status IN ('diselesaikan', 'ditolak') AND resolution_note IS NOT NULL AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL)
  ),
  FOREIGN KEY (payment_id, organization_id, field_key)
    REFERENCES v9.business_order_payments(id, organization_id, field_key) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS business_order_payment_disputes_org_payment_idx
  ON v9.business_order_payment_disputes (organization_id, payment_id, status, created_at DESC);

-- Register pengembalian dana / pembalikan penerimaan:
-- kumulatif pengembalian aktif tidak boleh melebihi nilai kuitansi; pembalikan
-- penerimaan wajib sebesar nilai kuitansi penuh, hanya untuk kuitansi yang belum
-- ditautkan ke jurnal, dan tidak boleh bercampur dengan catatan lain.
CREATE OR REPLACE FUNCTION v9.protect_business_order_payment_refund()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  payment_amount numeric(18,2);
  payment_journal uuid;
  active_total numeric(18,2);
  active_reversal int;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Refund records are retained for audit and cannot be deleted.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT payment.amount, payment.finance_journal_id
    INTO payment_amount, payment_journal
    FROM v9.business_order_payments AS payment
    WHERE payment.id = NEW.payment_id
      AND payment.organization_id = NEW.organization_id
      AND payment.field_key = NEW.field_key
    FOR UPDATE;

    IF payment_amount IS NULL THEN
      RAISE EXCEPTION 'Refund must reference a payment receipt in the same organization.';
    END IF;

    SELECT COALESCE(sum(refund.amount), 0)::numeric(18,2), count(*) FILTER (WHERE refund.kind = 'pembalikan_penerimaan')::int
    INTO active_total, active_reversal
    FROM v9.business_order_payment_refunds AS refund
    WHERE refund.payment_id = NEW.payment_id
      AND refund.organization_id = NEW.organization_id
      AND refund.status = 'tercatat';

    IF NEW.kind = 'pembalikan_penerimaan' THEN
      IF payment_journal IS NOT NULL THEN
        RAISE EXCEPTION 'A receipt already linked to a journal cannot be reversed; record a refund and use a reversal journal instead.';
      END IF;
      IF active_total > 0 THEN
        RAISE EXCEPTION 'A receipt with active refund records cannot be reversed.';
      END IF;
      IF NEW.amount IS DISTINCT FROM payment_amount THEN
        RAISE EXCEPTION 'A receipt reversal must equal the full receipt amount.';
      END IF;
    ELSE
      IF active_reversal > 0 THEN
        RAISE EXCEPTION 'A reversed receipt cannot receive refunds.';
      END IF;
      IF active_total + NEW.amount > payment_amount THEN
        RAISE EXCEPTION 'Total refunds cannot exceed the receipt amount.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.field_key IS DISTINCT FROM OLD.field_key
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
    OR NEW.kind IS DISTINCT FROM OLD.kind
    OR NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.reason IS DISTINCT FROM OLD.reason
    OR NEW.recorded_by IS DISTINCT FROM OLD.recorded_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Refund records are immutable after recording.';
  END IF;

  IF OLD.status <> 'tercatat' OR NEW.status <> 'dibatalkan' THEN
    RAISE EXCEPTION 'A refund record can only move from recorded to voided.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS business_order_payment_refunds_guard
  ON v9.business_order_payment_refunds;
CREATE TRIGGER business_order_payment_refunds_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.business_order_payment_refunds
FOR EACH ROW EXECUTE FUNCTION v9.protect_business_order_payment_refund();

-- Sengketa transaksi POS: satu sengketa terbuka per kuitansi; penyelesaian
-- sekali jalan dengan catatan penyelesaian; catatan permanen setelah selesai.
CREATE OR REPLACE FUNCTION v9.protect_business_order_payment_dispute()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Dispute records are retained for audit and cannot be deleted.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM v9.business_order_payments AS payment
      WHERE payment.id = NEW.payment_id
        AND payment.organization_id = NEW.organization_id
        AND payment.field_key = NEW.field_key
    ) THEN
      RAISE EXCEPTION 'Dispute must reference a payment receipt in the same organization.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM v9.business_order_payment_disputes AS dispute
      WHERE dispute.payment_id = NEW.payment_id
        AND dispute.organization_id = NEW.organization_id
        AND dispute.status = 'terbuka'
    ) THEN
      RAISE EXCEPTION 'This payment already has an open dispute.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.field_key IS DISTINCT FROM OLD.field_key
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
    OR NEW.reason IS DISTINCT FROM OLD.reason
    OR NEW.opened_by IS DISTINCT FROM OLD.opened_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Dispute records are immutable after recording.';
  END IF;

  IF OLD.status <> 'terbuka' THEN
    RAISE EXCEPTION 'A dispute can only be resolved once.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS business_order_payment_disputes_guard
  ON v9.business_order_payment_disputes;
CREATE TRIGGER business_order_payment_disputes_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.business_order_payment_disputes
FOR EACH ROW EXECUTE FUNCTION v9.protect_business_order_payment_dispute();

-- Kuitansi dengan sengketa terbuka tidak boleh ditautkan ke jurnal.
CREATE OR REPLACE FUNCTION v9.protect_business_order_payment_dispute_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.finance_journal_id IS NULL AND NEW.finance_journal_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM v9.business_order_payment_disputes AS dispute
      WHERE dispute.payment_id = NEW.id
        AND dispute.organization_id = NEW.organization_id
        AND dispute.status = 'terbuka'
    ) THEN
      RAISE EXCEPTION 'A payment with an open dispute cannot be linked to a journal.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS business_order_payment_dispute_link_guard
  ON v9.business_order_payments;
CREATE TRIGGER business_order_payment_dispute_link_guard
BEFORE UPDATE ON v9.business_order_payments
FOR EACH ROW EXECUTE FUNCTION v9.protect_business_order_payment_dispute_link();

GRANT SELECT, INSERT, UPDATE ON v9.business_order_payment_refunds TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.business_order_payment_disputes TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0098_business_order_payment_returns.sql', 'sha256:business-order-payment-returns-20261216')
ON CONFLICT (name) DO NOTHING;
