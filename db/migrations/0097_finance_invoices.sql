-- Rincian Faktur (sub-ledger pihak ketiga): faktur piutang/utang per pihak
-- dengan rincian baris, jadwal termin (jatuh tempo + penerimaan cicilan), dan
-- dasar umur tagihan. Sub-ledger ini hanya mencatat tagihan — saldo buku besar
-- tetap dihitung dari jurnal terposting dan pencatatan faktur tidak pernah
-- mengubah saldo buku besar.

CREATE TABLE IF NOT EXISTS v9.finance_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('piutang', 'utang')),
  invoice_no text NOT NULL CHECK (length(btrim(invoice_no)) BETWEEN 1 AND 40),
  counterparty_name text NOT NULL CHECK (length(btrim(counterparty_name)) BETWEEN 1 AND 160),
  invoice_date date NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 500),
  total_amount numeric(18,2) NOT NULL CHECK (total_amount > 0),
  status text NOT NULL DEFAULT 'terbuka'
    CHECK (status IN ('terbuka', 'lunas', 'batal')),
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, invoice_no)
);

CREATE INDEX IF NOT EXISTS finance_invoices_org_status_idx
  ON v9.finance_invoices (organization_id, direction, status, invoice_date);

CREATE INDEX IF NOT EXISTS finance_invoices_org_party_idx
  ON v9.finance_invoices (organization_id, counterparty_name);

CREATE TABLE IF NOT EXISTS v9.finance_invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  invoice_id uuid NOT NULL,
  line_number smallint NOT NULL CHECK (line_number BETWEEN 1 AND 100),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 300),
  qty numeric(18,2) NOT NULL CHECK (qty > 0),
  unit_price numeric(18,2) NOT NULL CHECK (unit_price >= 0),
  amount numeric(18,2) NOT NULL CHECK (amount = round(qty * unit_price, 2) AND amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (invoice_id, line_number),
  FOREIGN KEY (invoice_id, organization_id)
    REFERENCES v9.finance_invoices(id, organization_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS v9.finance_invoice_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  invoice_id uuid NOT NULL,
  term_number smallint NOT NULL CHECK (term_number BETWEEN 1 AND 24),
  due_date date NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  paid_at timestamptz,
  paid_note text CHECK (paid_note IS NULL OR length(btrim(paid_note)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (invoice_id, term_number),
  CHECK (paid_note IS NULL OR paid_at IS NOT NULL),
  FOREIGN KEY (invoice_id, organization_id)
    REFERENCES v9.finance_invoices(id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS finance_invoice_terms_org_due_idx
  ON v9.finance_invoice_terms (organization_id, due_date);

-- Faktur dicatat permanen: tidak ada penghapusan; pembatalan lewat status 'batal'.
-- Isi faktur tidak dapat diubah setelah dicatat (batalkan lalu buat faktur baru).
CREATE OR REPLACE FUNCTION v9.protect_finance_invoice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Invoices are retained permanently; cancel the invoice instead.';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.direction IS DISTINCT FROM OLD.direction
    OR NEW.invoice_no IS DISTINCT FROM OLD.invoice_no
    OR NEW.counterparty_name IS DISTINCT FROM OLD.counterparty_name
    OR NEW.invoice_date IS DISTINCT FROM OLD.invoice_date
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
  THEN
    RAISE EXCEPTION 'Invoice content is immutable after recording; cancel it and create a new invoice.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (OLD.status = 'terbuka' AND NEW.status IN ('lunas', 'batal')) THEN
      RAISE EXCEPTION 'Invalid invoice status transition.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_invoices_guard ON v9.finance_invoices;
CREATE TRIGGER finance_invoices_guard
BEFORE UPDATE OR DELETE ON v9.finance_invoices
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_invoice();

-- Rincian baris faktur permanen setelah dicatat.
CREATE OR REPLACE FUNCTION v9.protect_finance_invoice_line()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Invoice lines cannot be changed after recording.';
END;
$$;

DROP TRIGGER IF EXISTS finance_invoice_lines_guard ON v9.finance_invoice_lines;
CREATE TRIGGER finance_invoice_lines_guard
BEFORE UPDATE OR DELETE ON v9.finance_invoice_lines
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_invoice_line();

-- Termin hanya boleh dibayar sekali, dan hanya untuk faktur berstatus 'terbuka'.
-- Tanggal jatuh tempo dan jumlah termin permanen setelah dicatat.
CREATE OR REPLACE FUNCTION v9.protect_finance_invoice_term()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  invoice_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Invoice terms are retained permanently.';
  END IF;

  IF NEW.term_number IS DISTINCT FROM OLD.term_number
    OR NEW.due_date IS DISTINCT FROM OLD.due_date
    OR NEW.amount IS DISTINCT FROM OLD.amount
  THEN
    RAISE EXCEPTION 'Invoice term schedule is immutable after recording.';
  END IF;

  IF OLD.paid_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invoice term is already paid.';
  END IF;

  IF NEW.paid_at IS NOT NULL THEN
    SELECT status INTO invoice_status
    FROM v9.finance_invoices
    WHERE id = NEW.invoice_id;
    IF invoice_status IS DISTINCT FROM 'terbuka' THEN
      RAISE EXCEPTION 'Term payments are only accepted for open invoices.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_invoice_terms_guard ON v9.finance_invoice_terms;
CREATE TRIGGER finance_invoice_terms_guard
BEFORE UPDATE OR DELETE ON v9.finance_invoice_terms
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_invoice_term();

GRANT SELECT, INSERT, UPDATE ON v9.finance_invoices TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.finance_invoice_lines TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.finance_invoice_terms TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0097_finance_invoices.sql','sha256:finance-invoices-20261216')
ON CONFLICT (name) DO NOTHING;
