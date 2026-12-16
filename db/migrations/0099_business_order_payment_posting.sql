-- Posting jurnal penjualan POS otomatis setelah pembayaran disahkan (migrasi 0099).
--
-- Paradigma: kuitansi pembayaran tetap dokumen terpisah dari jurnal penjualan.
-- Setelah pembayaran DISAHKAN oleh pemeriksa kedua (bukan penerima uang —
-- pemisahan tugas dijaga guard 0017 "Approval requires a separate authorized
-- reviewer"), sistem otomatis membuat DAN memposting jurnal penjualan POS ke
-- buku besar dalam satu transaksi: debit register kas/bank kuitansi, kredit
-- akun Pendapatan Penjualan Produk (4-1000), nilai PERSIS sama dengan nilai kuitansi
-- (kontrak penautan 0031), source_type='sale', source_reference=nomor kuitansi.
--
-- Kolom baru pada v9.business_order_payments:
--   approved_by / approved_at — pengesah pembayaran; sekali disahkan, permanen.
-- Fungsi domain v9.post_business_order_payment_sale_journal() menjalankan
-- seluruh siklus jurnal (draft → submitted → approved → posted) plus penautan
-- kuitansi→jurnal dalam SATU transaksi; gagal = tidak ada efek sama sekali.

ALTER TABLE v9.business_order_payments
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

ALTER TABLE v9.business_order_payments
  DROP CONSTRAINT IF EXISTS business_order_payment_approval_pair;
ALTER TABLE v9.business_order_payments
  ADD CONSTRAINT business_order_payment_approval_pair
  CHECK ((approved_by IS NULL) = (approved_at IS NULL));

CREATE OR REPLACE FUNCTION v9.protect_business_order_payment_approval()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF OLD.approved_at IS NOT NULL
    AND (NEW.approved_at IS DISTINCT FROM OLD.approved_at
      OR NEW.approved_by IS DISTINCT FROM OLD.approved_by)
  THEN
    RAISE EXCEPTION 'Payment approval is permanent.';
  END IF;

  IF NEW.approved_at IS NOT NULL
    AND OLD.approved_at IS NULL
    AND (NEW.finance_journal_id IS NULL OR NEW.linked_at IS NULL)
  THEN
    RAISE EXCEPTION 'Payment approval must post and link its sale journal together.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS business_order_payment_approval_guard ON v9.business_order_payments;
CREATE TRIGGER business_order_payment_approval_guard
BEFORE UPDATE ON v9.business_order_payments
FOR EACH ROW EXECUTE FUNCTION v9.protect_business_order_payment_approval();

CREATE OR REPLACE FUNCTION v9.post_business_order_payment_sale_journal(
  p_payment_id uuid,
  p_organization_id uuid,
  p_actor uuid
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_payment record;
  v_revenue_id uuid;
  v_cash_ledger uuid;
  v_journal_id uuid;
  v_journal_ref text;
BEGIN
  SELECT
    payment.id, payment.organization_id, payment.reference_no, payment.amount,
    payment.payment_date, payment.received_by, payment.cash_account_id,
    payment.idempotency_key, payment.finance_journal_id, payment.approved_at
  INTO v_payment
  FROM v9.business_order_payments AS payment
  WHERE payment.id = p_payment_id
    AND payment.organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment receipt not found.';
  END IF;
  IF v_payment.approved_at IS NOT NULL THEN
    RAISE EXCEPTION 'Payment is already approved.';
  END IF;
  IF v_payment.finance_journal_id IS NOT NULL THEN
    RAISE EXCEPTION 'Payment already has a linked journal.';
  END IF;
  IF p_actor = v_payment.received_by THEN
    RAISE EXCEPTION 'Approval requires a second reviewer.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM v9.business_order_payment_disputes AS dispute
    WHERE dispute.payment_id = v_payment.id
      AND dispute.organization_id = v_payment.organization_id
      AND dispute.status = 'terbuka'
  ) THEN
    RAISE EXCEPTION 'A payment with an open dispute cannot be posted.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM v9.business_order_payment_refunds AS refund
    WHERE refund.payment_id = v_payment.id
      AND refund.organization_id = v_payment.organization_id
      AND refund.status = 'tercatat'
      AND refund.kind = 'pembalikan_penerimaan'
  ) THEN
    RAISE EXCEPTION 'A fully reversed receipt cannot be posted.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM v9.finance_journals AS journal
    WHERE journal.organization_id = v_payment.organization_id
      AND journal.source_type = 'sale'
      AND journal.source_reference = v_payment.reference_no
  ) THEN
    RAISE EXCEPTION 'A sale journal for this receipt already exists.';
  END IF;

  SELECT account.id INTO v_revenue_id
  FROM v9.finance_accounts AS account
  WHERE account.organization_id = v_payment.organization_id
    AND account.account_code = '4-1000'
    AND account.account_type = 'pendapatan'
    AND account.status = 'active'
    AND account.is_postable = true;
  IF v_revenue_id IS NULL THEN
    RAISE EXCEPTION 'Revenue account 4-1000 Pendapatan Penjualan Produk is unavailable.';
  END IF;

  SELECT cash_account.ledger_account_id INTO v_cash_ledger
  FROM v9.finance_cash_accounts AS cash_account
  WHERE cash_account.id = v_payment.cash_account_id
    AND cash_account.organization_id = v_payment.organization_id
    AND cash_account.status = 'active'
    AND cash_account.currency_code = 'IDR';
  IF v_cash_ledger IS NULL THEN
    RAISE EXCEPTION 'The payment cash/bank register is unavailable.';
  END IF;

  INSERT INTO v9.finance_journals (
    organization_id, journal_date, description, source_type,
    source_reference, idempotency_key, status, created_by
  ) VALUES (
    v_payment.organization_id,
    v_payment.payment_date,
    'Penjualan POS otomatis — kuitansi ' || v_payment.reference_no,
    'sale',
    v_payment.reference_no,
    v_payment.idempotency_key::text,
    'draft',
    v_payment.received_by
  ) RETURNING id, reference_no INTO v_journal_id, v_journal_ref;

  INSERT INTO v9.finance_journal_lines (
    organization_id, journal_id, account_id, line_number, memo, debit, credit
  ) VALUES
    (v_payment.organization_id, v_journal_id, v_cash_ledger, 1,
      'Penerimaan kuitansi ' || v_payment.reference_no, v_payment.amount, 0),
    (v_payment.organization_id, v_journal_id, v_revenue_id, 2,
      'Penjualan POS kuitansi ' || v_payment.reference_no, 0, v_payment.amount);

  UPDATE v9.finance_journals
  SET total_debit = v_payment.amount,
    total_credit = v_payment.amount,
    updated_at = now()
  WHERE id = v_journal_id
    AND organization_id = v_payment.organization_id;

  UPDATE v9.finance_journals
  SET status = 'submitted', submitted_by = p_actor, submitted_at = now(), updated_at = now()
  WHERE id = v_journal_id
    AND organization_id = v_payment.organization_id
    AND status = 'draft';

  UPDATE v9.finance_journals
  SET status = 'approved', approved_by = p_actor, approved_at = now(), updated_at = now()
  WHERE id = v_journal_id
    AND organization_id = v_payment.organization_id
    AND status = 'submitted';

  UPDATE v9.finance_journals
  SET status = 'posted', posted_by = p_actor, posted_at = now(), updated_at = now()
  WHERE id = v_journal_id
    AND organization_id = v_payment.organization_id
    AND status = 'approved';

  UPDATE v9.business_order_payments
  SET finance_journal_id = v_journal_id,
    linked_by = p_actor,
    linked_at = now(),
    approved_by = p_actor,
    approved_at = now()
  WHERE id = v_payment.id
    AND organization_id = v_payment.organization_id
    AND approved_at IS NULL;

  INSERT INTO v9.audit_events (
    organization_id, actor_user_id, action, entity_type, entity_id, after_state
  ) VALUES
    (v_payment.organization_id, p_actor, 'finance_journal.draft_created', 'finance_journal', v_journal_id::text,
      jsonb_build_object('reference_no', v_journal_ref, 'status', 'draft',
        'total_debit', v_payment.amount, 'total_credit', v_payment.amount)),
    (v_payment.organization_id, p_actor, 'finance_journal.submitted', 'finance_journal', v_journal_id::text,
      jsonb_build_object('reference_no', v_journal_ref, 'status', 'submitted')),
    (v_payment.organization_id, p_actor, 'finance_journal.approved', 'finance_journal', v_journal_id::text,
      jsonb_build_object('reference_no', v_journal_ref, 'status', 'approved', 'approved_by', p_actor)),
    (v_payment.organization_id, p_actor, 'finance_journal.posted', 'finance_journal', v_journal_id::text,
      jsonb_build_object('reference_no', v_journal_ref, 'status', 'posted',
        'total_debit', v_payment.amount, 'total_credit', v_payment.amount)),
    (v_payment.organization_id, p_actor, 'business_order_payment.approved', 'business_order_payment', v_payment.id::text,
      jsonb_build_object('reference_no', v_payment.reference_no, 'amount', v_payment.amount,
        'journal_reference_no', v_journal_ref, 'approved_by', p_actor));

  RETURN jsonb_build_object(
    'journal_id', v_journal_id,
    'journal_reference_no', v_journal_ref,
    'amount', v_payment.amount
  );
END;
$$;

GRANT EXECUTE ON FUNCTION v9.post_business_order_payment_sale_journal(uuid, uuid, uuid) TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0099_business_order_payment_posting.sql','sha256:business-order-payment-posting-20261216')
ON CONFLICT (name) DO NOTHING;
