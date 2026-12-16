-- Import mutasi bank & Rekonsiliasi bank (Kas & Bank): baris mutasi rekening
-- koran per register kas/bank (impor CSV lokal — tanpa layanan API berbayar),
-- beserta status pencocokan ke baris jurnal terposting pada akun buku besar
-- terkait. Rekonsiliasi hanya mencocokkan catatan: saldo tetap dihitung dari
-- jurnal terposting dan pencocokan tidak pernah mengubah saldo buku besar.

CREATE TABLE IF NOT EXISTS v9.bank_statement_mutations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  cash_account_id uuid NOT NULL REFERENCES v9.finance_cash_accounts(id) ON DELETE RESTRICT,
  statement_line_hash text NOT NULL CHECK (length(statement_line_hash) BETWEEN 8 AND 64),
  mutation_date date NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 300),
  reference_no text CHECK (reference_no IS NULL OR length(btrim(reference_no)) <= 100),
  direction text NOT NULL CHECK (direction IN ('masuk', 'keluar')),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'terbuka'
    CHECK (status IN ('terbuka', 'cocok', 'dilewati')),
  skip_reason text CHECK (skip_reason IS NULL OR length(btrim(skip_reason)) BETWEEN 3 AND 300),
  matched_journal_line_id uuid REFERENCES v9.finance_journal_lines(id) ON DELETE RESTRICT,
  matched_at timestamptz,
  matched_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cash_account_id, statement_line_hash),
  CHECK (
    (status = 'cocok' AND matched_journal_line_id IS NOT NULL AND matched_at IS NOT NULL AND matched_by IS NOT NULL)
    OR (status <> 'cocok' AND matched_journal_line_id IS NULL AND matched_at IS NULL AND matched_by IS NULL)
  ),
  CHECK ((status = 'dilewati' AND skip_reason IS NOT NULL) OR (status <> 'dilewati' AND skip_reason IS NULL))
);

CREATE INDEX IF NOT EXISTS bank_statement_mutations_account_idx
  ON v9.bank_statement_mutations (cash_account_id, mutation_date, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS bank_statement_mutations_line_match_idx
  ON v9.bank_statement_mutations (matched_journal_line_id)
  WHERE matched_journal_line_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE ON v9.bank_statement_mutations TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0096_bank_statement_mutations.sql','sha256:bank-statement-mutations-20261215')
ON CONFLICT (name) DO NOTHING;
