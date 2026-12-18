-- 0105 · Biaya Operasional Kantor — register beban operasional
--
-- Register biaya operasional kantor (listrik/air/internet, ATK, sewa, transport,
-- konsumsi, pemeliharaan, komunikasi, lainnya) yang dapat dibukukan menjadi
-- jurnal beban (debit akun beban / credit akun kas-bank-e-wallet):
--   1. Entri register `v9.finance_office_costs` (referensi BOK-YYYY-NNNNNN),
--      siklus `draft` → (edit/hapus-tak-boleh) → `booked` (jurnal `office_cost`
--      draft dibuat otomatis, entri terkunci) atau `cancelled` (beralasan).
--   2. Jurnal yang dibukukan mengikuti alur jurnal biasa (submit → approve oleh
--      reviewer berbeda → post) — guard persetujuan 0017 tetap berlaku.
--   3. `source_type` jurnal diperluas dengan 'office_cost' (mengikuti pola 0100
--      untuk 'closing'); idempoten lewat UNIQUE (organization_id, source_type,
--      source_reference) yang sudah ada di 0017.
--   4. Immutability: tanpa DELETE, isi tak berubah setelah booked/cancelled,
--      akun wajib beban aktif (dicharge) & aset aktif (sumber pembayaran).

-- 1. Perluas sumber jurnal dengan 'office_cost'
ALTER TABLE v9.finance_journals
  DROP CONSTRAINT IF EXISTS finance_journals_source_type_check;
ALTER TABLE v9.finance_journals
  ADD CONSTRAINT finance_journals_source_type_check
  CHECK (source_type IN ('manual','cash','bank','contribution','grant','purchase','sale','adjustment','reversal','closing','office_cost'));

-- 2. Register biaya operasional kantor
CREATE SEQUENCE IF NOT EXISTS v9.finance_office_cost_reference_seq;

CREATE TABLE IF NOT EXISTS v9.finance_office_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'BOK-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.finance_office_cost_reference_seq')::text, 6, '0')
  ),
  cost_date date NOT NULL,
  category text NOT NULL
    CHECK (category IN ('utilitas','atk','sewa','transport','konsumsi','pemeliharaan','komunikasi','lainnya')),
  description text NOT NULL
    CHECK (length(btrim(description)) BETWEEN 3 AND 180),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  account_id uuid NOT NULL,
  paid_from_account_id uuid NOT NULL,
  vendor_name text CHECK (vendor_name IS NULL OR length(btrim(vendor_name)) <= 160),
  note text CHECK (note IS NULL OR length(btrim(note)) <= 500),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','booked','cancelled')),
  journal_id uuid,
  cancel_note text CHECK (cancel_note IS NULL OR length(btrim(cancel_note)) BETWEEN 3 AND 500),
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  updated_at timestamptz,
  booked_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  booked_at timestamptz,
  cancelled_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  cancelled_at timestamptz,
  UNIQUE (id, organization_id),
  FOREIGN KEY (account_id, organization_id)
    REFERENCES v9.finance_accounts(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (paid_from_account_id, organization_id)
    REFERENCES v9.finance_accounts(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (journal_id, organization_id)
    REFERENCES v9.finance_journals(id, organization_id) ON DELETE RESTRICT,
  CHECK (account_id IS DISTINCT FROM paid_from_account_id),
  CHECK (
    (status = 'booked' AND journal_id IS NOT NULL AND booked_by IS NOT NULL AND booked_at IS NOT NULL
      AND cancel_note IS NULL AND cancelled_by IS NULL AND cancelled_at IS NULL)
    OR status <> 'booked'
  ),
  CHECK (
    (status = 'cancelled' AND cancel_note IS NOT NULL AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL
      AND journal_id IS NULL AND booked_by IS NULL AND booked_at IS NULL)
    OR status <> 'cancelled'
  ),
  CHECK (
    (status = 'draft' AND journal_id IS NULL AND booked_by IS NULL AND booked_at IS NULL
      AND cancel_note IS NULL AND cancelled_by IS NULL AND cancelled_at IS NULL)
    OR status <> 'draft'
  )
);

CREATE INDEX IF NOT EXISTS finance_office_costs_org_date_idx
  ON v9.finance_office_costs (organization_id, cost_date DESC);
CREATE INDEX IF NOT EXISTS finance_office_costs_org_status_idx
  ON v9.finance_office_costs (organization_id, status);
CREATE INDEX IF NOT EXISTS finance_office_costs_org_journal_idx
  ON v9.finance_office_costs (organization_id, journal_id);

GRANT SELECT, INSERT, UPDATE ON v9.finance_office_costs TO v9_app;

-- 3. Validasi akun: yang dicharge akun beban aktif, sumber bayar akun aset aktif
CREATE OR REPLACE FUNCTION v9.validate_finance_office_cost_accounts()
RETURNS trigger
LANGUAGE plpgsql
AS $validate_office_cost$
DECLARE
  akun_beban RECORD;
  akun_dana RECORD;
BEGIN
  SELECT account_type, status, is_postable INTO akun_beban
  FROM v9.finance_accounts WHERE id = NEW.account_id AND organization_id = NEW.organization_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Office cost accounts must belong to the same organization.';
  END IF;

  SELECT account_type, status, is_postable INTO akun_dana
  FROM v9.finance_accounts WHERE id = NEW.paid_from_account_id AND organization_id = NEW.organization_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Office cost accounts must belong to the same organization.';
  END IF;
  IF akun_beban.account_type <> 'beban' OR akun_beban.status <> 'active' OR akun_beban.is_postable <> true THEN
    RAISE EXCEPTION 'Office cost must charge an active postable expense account.';
  END IF;
  IF akun_dana.account_type IS NULL OR akun_dana.account_type <> 'aset'
    OR akun_dana.status <> 'active' OR akun_dana.is_postable <> true THEN
    RAISE EXCEPTION 'Office cost must be paid from an active postable asset account.';
  END IF;
  RETURN NEW;
END;
$validate_office_cost$;

DROP TRIGGER IF EXISTS validate_finance_office_cost_accounts ON v9.finance_office_costs;
CREATE TRIGGER validate_finance_office_cost_accounts
  BEFORE INSERT OR UPDATE OF account_id, paid_from_account_id, organization_id
  ON v9.finance_office_costs
  FOR EACH ROW
  EXECUTE FUNCTION v9.validate_finance_office_cost_accounts();

-- 4. Immutability: tanpa DELETE; isi tak berubah setelah booked/cancelled
CREATE OR REPLACE FUNCTION v9.protect_finance_office_cost()
RETURNS trigger
LANGUAGE plpgsql
AS $protect_office_cost$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance office costs are retained permanently; cancel an entry instead.';
  END IF;

  IF OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'A booked or cancelled office cost is immutable.';
  END IF;

  IF NEW.status = 'booked' THEN
    IF NEW.journal_id IS NULL OR NEW.booked_by IS NULL OR NEW.booked_at IS NULL
      OR NEW.cancel_note IS NOT NULL OR NEW.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'Booking must link the created journal exactly.';
    END IF;
    IF NEW.cost_date IS DISTINCT FROM OLD.cost_date
      OR NEW.category IS DISTINCT FROM OLD.category
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.amount IS DISTINCT FROM OLD.amount
      OR NEW.account_id IS DISTINCT FROM OLD.account_id
      OR NEW.paid_from_account_id IS DISTINCT FROM OLD.paid_from_account_id THEN
      RAISE EXCEPTION 'Booking may only link the journal; edit the draft first.';
    END IF;
  ELSIF NEW.status = 'cancelled' THEN
    IF NEW.journal_id IS NOT NULL OR NEW.booked_at IS NOT NULL
      OR NEW.cancel_note IS NULL OR length(btrim(NEW.cancel_note)) < 3
      OR NEW.cancelled_by IS NULL OR NEW.cancelled_at IS NULL THEN
      RAISE EXCEPTION 'Cancelling requires a recorded reason and no journal.';
    END IF;
  ELSIF NEW.status = 'draft' THEN
    IF NEW.journal_id IS NOT NULL OR NEW.booked_at IS NOT NULL OR NEW.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'A draft office cost cannot carry journal or closing markers.';
    END IF;
  END IF;

  RETURN NEW;
END;
$protect_office_cost$;

DROP TRIGGER IF EXISTS protect_finance_office_cost ON v9.finance_office_costs;
CREATE TRIGGER protect_finance_office_cost
  BEFORE UPDATE OR DELETE ON v9.finance_office_costs
  FOR EACH ROW
  EXECUTE FUNCTION v9.protect_finance_office_cost();

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0105_finance_office_operational_costs.sql','sha256:finance-office-operational-costs-20261230')
ON CONFLICT (name) DO NOTHING;
