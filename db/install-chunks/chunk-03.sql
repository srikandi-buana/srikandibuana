-- v9chunk:3
-- ==== 0018_native_finance_integrity_hardening.sql ====
-- Additional native finance integrity safeguards.
-- Prevent raw inserts of non-draft journals and prohibit moving lines between journals.

CREATE OR REPLACE FUNCTION v9.prevent_non_draft_finance_journal_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status <> 'draft'
    OR NEW.total_debit <> 0
    OR NEW.total_credit <> 0
    OR NEW.submitted_by IS NOT NULL
    OR NEW.submitted_at IS NOT NULL
    OR NEW.approved_by IS NOT NULL
    OR NEW.approved_at IS NOT NULL
    OR NEW.rejected_by IS NOT NULL
    OR NEW.rejected_at IS NOT NULL
    OR NEW.posted_by IS NOT NULL
    OR NEW.posted_at IS NOT NULL
  THEN
    RAISE EXCEPTION 'New finance journals must begin as empty drafts.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journals_insert_guard ON v9.finance_journals;
CREATE TRIGGER finance_journals_insert_guard
BEFORE INSERT ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.prevent_non_draft_finance_journal_insert();

CREATE OR REPLACE FUNCTION v9.protect_finance_journal_lines()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  journal_status text;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.journal_id IS DISTINCT FROM OLD.journal_id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
  ) THEN
    RAISE EXCEPTION 'A journal line cannot be moved to another journal or organization.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    SELECT status INTO journal_status
    FROM v9.finance_journals
    WHERE id = OLD.journal_id
      AND organization_id = OLD.organization_id
    FOR UPDATE;
  ELSE
    SELECT status INTO journal_status
    FROM v9.finance_journals
    WHERE id = NEW.journal_id
      AND organization_id = NEW.organization_id
    FOR UPDATE;
  END IF;

  IF journal_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Journal lines can only be changed while the journal is a draft.';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION v9.protect_finance_account()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance accounts are not deleted; archive an unused account instead.';
  END IF;

  IF (
    NEW.account_code IS DISTINCT FROM OLD.account_code
    OR NEW.account_type IS DISTINCT FROM OLD.account_type
    OR NEW.normal_balance IS DISTINCT FROM OLD.normal_balance
    OR NEW.is_postable IS DISTINCT FROM OLD.is_postable
  ) AND EXISTS (
    SELECT 1 FROM v9.finance_journal_lines line
    WHERE line.account_id = OLD.id
      AND line.organization_id = OLD.organization_id
  ) THEN
    RAISE EXCEPTION 'Account structure is locked after it has been used by a journal.';
  END IF;

  IF NEW.status = 'archived' AND OLD.status <> 'archived'
     AND EXISTS (
       SELECT 1 FROM v9.finance_journal_lines line
       WHERE line.account_id = OLD.id
         AND line.organization_id = OLD.organization_id
     ) THEN
    RAISE EXCEPTION 'An account referenced by a journal cannot be archived.';
  END IF;

  RETURN NEW;
END;
$$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0018_native_finance_integrity_hardening.sql', 'sha256:initial-v9-native-finance-integrity-hardening')
ON CONFLICT (name) DO NOTHING;
-- ==== 0019_finance_cash_bank_register.sql ====
-- Cash and bank register mapped to the native Finance chart of accounts.
-- Balances are derived only from posted journal lines; no opening balance is stored here.

CREATE TABLE IF NOT EXISTS v9.finance_cash_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  ledger_account_id uuid NOT NULL,
  account_kind text NOT NULL
    CHECK (account_kind IN ('cash','bank','e_wallet')),
  display_name text NOT NULL,
  institution_name text,
  account_holder_label text,
  account_number_last4 char(4),
  currency_code char(3) NOT NULL DEFAULT 'IDR',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','active','inactive')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, ledger_account_id),
  FOREIGN KEY (ledger_account_id, organization_id)
    REFERENCES v9.finance_accounts(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(display_name)) BETWEEN 2 AND 160),
  CHECK (institution_name IS NULL OR length(btrim(institution_name)) <= 160),
  CHECK (account_holder_label IS NULL OR length(btrim(account_holder_label)) <= 160),
  CHECK (account_number_last4 IS NULL OR account_number_last4 ~ '^[0-9]{4}$'),
  CHECK (currency_code ~ '^[A-Z]{3}$'),
  CHECK ((account_kind = 'cash' AND institution_name IS NULL AND account_number_last4 IS NULL)
      OR (account_kind IN ('bank','e_wallet')))
);

CREATE INDEX IF NOT EXISTS finance_cash_accounts_org_status_idx
  ON v9.finance_cash_accounts (organization_id, status, account_kind, display_name);

CREATE OR REPLACE FUNCTION v9.protect_finance_cash_account()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  account_type text;
  normal_balance text;
  account_status text;
  postable boolean;
BEGIN
  SELECT account.account_type, account.normal_balance, account.status, account.is_postable
  INTO account_type, normal_balance, account_status, postable
  FROM v9.finance_accounts AS account
  WHERE account.id = NEW.ledger_account_id
    AND account.organization_id = NEW.organization_id
  FOR UPDATE;

  IF account_type IS DISTINCT FROM 'aset'
    OR normal_balance IS DISTINCT FROM 'debit'
    OR account_status IS DISTINCT FROM 'active'
    OR postable IS DISTINCT FROM true
  THEN
    RAISE EXCEPTION 'Cash/bank register must map to an active, postable, debit-normal asset account.';
  END IF;

  IF NEW.status = 'active' AND TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'New cash/bank mappings must begin in draft status.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_cash_accounts_guard ON v9.finance_cash_accounts;
CREATE TRIGGER finance_cash_accounts_guard
BEFORE INSERT OR UPDATE ON v9.finance_cash_accounts
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_cash_account();

CREATE OR REPLACE FUNCTION v9.protect_finance_account()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance accounts are not deleted; archive an unused account instead.';
  END IF;

  IF (
    NEW.account_code IS DISTINCT FROM OLD.account_code
    OR NEW.account_type IS DISTINCT FROM OLD.account_type
    OR NEW.normal_balance IS DISTINCT FROM OLD.normal_balance
    OR NEW.is_postable IS DISTINCT FROM OLD.is_postable
  ) AND EXISTS (
    SELECT 1 FROM v9.finance_journal_lines line
    WHERE line.account_id = OLD.id
      AND line.organization_id = OLD.organization_id
  ) THEN
    RAISE EXCEPTION 'Account structure is locked after it has been used by a journal.';
  END IF;

  IF NEW.status = 'archived' AND OLD.status <> 'archived'
     AND (
       EXISTS (
         SELECT 1 FROM v9.finance_journal_lines line
         WHERE line.account_id = OLD.id
           AND line.organization_id = OLD.organization_id
       )
       OR EXISTS (
         SELECT 1 FROM v9.finance_cash_accounts cash_account
         WHERE cash_account.ledger_account_id = OLD.id
           AND cash_account.organization_id = OLD.organization_id
           AND cash_account.status = 'active'
       )
     ) THEN
    RAISE EXCEPTION 'An account referenced by a journal or active cash/bank register cannot be archived.';
  END IF;

  RETURN NEW;
END;
$$;

GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_cash_accounts TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0019_finance_cash_bank_register.sql', 'sha256:initial-v9-finance-cash-bank-register')
ON CONFLICT (name) DO NOTHING;
-- ==== 0020_legacy_auth_compatibility.sql ====
-- Preserve the legacy credential provenance without marking email as verified.
-- This is an explicit compatibility allowance for accounts imported from public.users.
ALTER TABLE v9.user_accounts
  ADD COLUMN IF NOT EXISTS legacy_auth_eligible boolean NOT NULL DEFAULT false;
ALTER TABLE v9.user_accounts
  ADD COLUMN IF NOT EXISTS legacy_source_user_id text;
ALTER TABLE v9.people
  ADD COLUMN IF NOT EXISTS legacy_source_user_id text;

CREATE UNIQUE INDEX IF NOT EXISTS user_accounts_legacy_source_uq
  ON v9.user_accounts (legacy_source_user_id)
  WHERE legacy_source_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS people_legacy_source_uq
  ON v9.people (legacy_source_user_id)
  WHERE legacy_source_user_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE ON TABLE v9.people TO v9_app;
GRANT SELECT, INSERT, UPDATE ON TABLE v9.user_accounts TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0020_legacy_auth_compatibility.sql', 'sha256:v9-legacy-auth-compatibility-1')
ON CONFLICT (name) DO NOTHING;
-- ==== 0021_import_legacy_accounts.sql ====
-- Idempotently import minimum account identity and role data from the previous app.
-- Member profile/consent records are deliberately not copied by this migration.
-- The source public schema remains intact and is never modified or dropped.
DO $migration$
DECLARE
  email_verified_expression text;
BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT lower(btrim(email))
    FROM public.users
    GROUP BY lower(btrim(email))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Legacy account import stopped: duplicate normalized email addresses exist.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.users AS legacy
    JOIN v9.user_accounts AS current_account
      ON lower(current_account.email) = lower(btrim(legacy.email))
    WHERE current_account.legacy_source_user_id IS DISTINCT FROM legacy.id
  ) THEN
    RAISE EXCEPTION 'Legacy account import stopped: a source email already belongs to a different V9 account.';
  END IF;

  EXECUTE $import_people$
    INSERT INTO v9.people (
      full_name, phone, email, status, legacy_source_user_id
    )
    SELECT
      COALESCE(NULLIF(btrim(legacy.full_name), ''), lower(btrim(legacy.email))),
      NULLIF(btrim(legacy.login_phone), ''),
      lower(btrim(legacy.email)),
      CASE WHEN legacy.enabled THEN 'active' ELSE 'inactive' END,
      legacy.id
    FROM public.users AS legacy
    WHERE legacy.id IS NOT NULL
      AND legacy.email IS NOT NULL
      AND lower(btrim(legacy.email)) ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    ON CONFLICT (legacy_source_user_id)
      WHERE legacy_source_user_id IS NOT NULL DO NOTHING
  $import_people$;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name = 'email_verified_at'
  ) THEN
    email_verified_expression := $verify$
      CASE
        WHEN NULLIF(btrim(legacy.email_verified_at), '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}([ T].*)?$'
          THEN NULLIF(btrim(legacy.email_verified_at), '')::timestamptz
        ELSE NULL
      END
    $verify$;
  ELSE
    email_verified_expression := 'NULL::timestamptz';
  END IF;

  EXECUTE format($import_accounts$
    INSERT INTO v9.user_accounts (
      person_id, email, password_hash, status, email_verified_at,
      must_change_password, legacy_auth_eligible, legacy_source_user_id
    )
    SELECT
      person.id,
      lower(btrim(legacy.email)),
      legacy.password_hash,
      CASE
        WHEN legacy.enabled
          AND lower(btrim(legacy.role)) IN ('admin','ketua','sekretaris','bendahara','anggota','kasir')
          AND legacy.password_hash ~ '^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$'
          THEN 'active'
        WHEN legacy.enabled THEN 'suspended'
        ELSE 'disabled'
      END,
      %s,
      false,
      (
        legacy.enabled
        AND lower(btrim(legacy.role)) IN ('admin','ketua','sekretaris','bendahara','anggota','kasir')
        AND legacy.password_hash ~ '^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$'
      ),
      legacy.id
    FROM public.users AS legacy
    INNER JOIN v9.people AS person
      ON person.legacy_source_user_id = legacy.id
    WHERE legacy.id IS NOT NULL
      AND legacy.email IS NOT NULL
      AND lower(btrim(legacy.email)) ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    ON CONFLICT (legacy_source_user_id)
      WHERE legacy_source_user_id IS NOT NULL DO NOTHING
  $import_accounts$, email_verified_expression);

  EXECUTE $import_roles$
    INSERT INTO v9.role_assignments (
      organization_id,
      user_id,
      role_key,
      scope_kind,
      is_active
    )
    SELECT
      organization.id,
      account.id,
      CASE lower(btrim(legacy.role))
        WHEN 'admin' THEN 'organization_admin'
        WHEN 'ketua' THEN 'chair'
        WHEN 'sekretaris' THEN 'secretary'
        WHEN 'bendahara' THEN 'treasurer'
        WHEN 'anggota' THEN 'member'
        WHEN 'kasir' THEN 'cashier'
      END,
      'organization',
      true
    FROM public.users AS legacy
    INNER JOIN v9.user_accounts AS account
      ON account.legacy_source_user_id = legacy.id
    CROSS JOIN v9.organizations AS organization
    WHERE organization.slug = 'srikandi-buana'
      AND account.status = 'active'
      AND account.legacy_auth_eligible = true
      AND lower(btrim(legacy.role)) IN ('admin','ketua','sekretaris','bendahara','anggota','kasir')
    ON CONFLICT DO NOTHING
  $import_roles$;
END
$migration$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0021_import_legacy_accounts.sql', 'sha256:v9-import-legacy-accounts-1')
ON CONFLICT (name) DO NOTHING;
-- ==== 0022_person_interests.sql ====
-- V9.2 member profile interests.
-- Additive schema change; rehearse on the isolated V9 QA branch before any release.
CREATE TABLE IF NOT EXISTS v9.person_interests (
  organization_id uuid NOT NULL
    REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  person_id uuid NOT NULL
    REFERENCES v9.people(id) ON DELETE RESTRICT,
  interest_key text NOT NULL,
  interest_label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, person_id, interest_key),
  CHECK (interest_key ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  CHECK (length(btrim(interest_label)) BETWEEN 2 AND 80)
);

CREATE INDEX IF NOT EXISTS person_interests_person_idx
  ON v9.person_interests (person_id, organization_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE v9.person_interests TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0022_person_interests.sql', 'sha256:v9-person-interests-1')
ON CONFLICT (name) DO NOTHING;
-- ==== 0023_finance_cash_bank_journal_guard.sql ====
-- Block journal lifecycle transitions when a linked cash/bank register is not active.
-- The rule applies at the database boundary in addition to application action checks.
CREATE OR REPLACE FUNCTION v9.protect_finance_journal_header()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  line_count integer;
  debit_sum numeric(18,2);
  credit_sum numeric(18,2);
  invalid_account_count integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance journals are retained permanently; use a reversal journal for corrections.';
  END IF;

  IF OLD.status = 'posted' THEN
    RAISE EXCEPTION 'Posted journals are immutable; create a reversal journal for corrections.';
  END IF;

  IF OLD.status <> 'draft' AND (
    NEW.journal_date IS DISTINCT FROM OLD.journal_date
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.source_type IS DISTINCT FROM OLD.source_type
    OR NEW.source_reference IS DISTINCT FROM OLD.source_reference
    OR NEW.total_debit IS DISTINCT FROM OLD.total_debit
    OR NEW.total_credit IS DISTINCT FROM OLD.total_credit
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
  ) THEN
    RAISE EXCEPTION 'Only draft journals may change their accounting content.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'draft' AND NEW.status = 'submitted')
      OR (OLD.status = 'submitted' AND NEW.status IN ('approved','rejected'))
      OR (OLD.status = 'rejected' AND NEW.status = 'draft')
      OR (OLD.status = 'approved' AND NEW.status = 'posted')
    ) THEN
      RAISE EXCEPTION 'Invalid finance journal status transition.';
    END IF;
  END IF;

  IF NEW.status IN ('submitted','posted') AND NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT
      count(*)::int,
      COALESCE(sum(line.debit),0)::numeric(18,2),
      COALESCE(sum(line.credit),0)::numeric(18,2),
      count(*) FILTER (WHERE account.status <> 'active' OR account.is_postable = false)::int
    INTO line_count,debit_sum,credit_sum,invalid_account_count
    FROM v9.finance_journal_lines AS line
    INNER JOIN v9.finance_accounts AS account
      ON account.id = line.account_id
      AND account.organization_id = line.organization_id
    WHERE line.journal_id = NEW.id
      AND line.organization_id = NEW.organization_id;

    IF line_count < 2 OR debit_sum <= 0 OR debit_sum <> credit_sum OR invalid_account_count > 0 THEN
      RAISE EXCEPTION 'A journal must have at least two lines, active postable accounts, and equal positive debit and credit totals.';
    END IF;

    IF NEW.total_debit <> debit_sum OR NEW.total_credit <> credit_sum THEN
      RAISE EXCEPTION 'Stored journal totals do not match its journal lines.';
    END IF;
  END IF;

  IF NEW.status = 'approved' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.approved_by = NEW.created_by THEN
      RAISE EXCEPTION 'Approval requires a separate authorized reviewer.';
    END IF;
  END IF;

  IF NEW.status = 'posted' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'approved' OR NEW.posted_by IS NULL OR NEW.posted_at IS NULL THEN
      RAISE EXCEPTION 'Only an approved journal can be posted.';
    END IF;
  END IF;

  IF NEW.status IN ('submitted','approved','posted')
    AND NEW.status IS DISTINCT FROM OLD.status
    AND NEW.source_type <> 'reversal'
    AND EXISTS (
      SELECT 1
      FROM v9.finance_journal_lines AS line
      INNER JOIN v9.finance_cash_accounts AS cash_account
        ON cash_account.organization_id = line.organization_id
        AND cash_account.ledger_account_id = line.account_id
      WHERE line.organization_id = NEW.organization_id
        AND line.journal_id = NEW.id
        AND cash_account.status <> 'active'
    ) THEN
    RAISE EXCEPTION 'Journal cannot advance while a linked cash/bank register is not active.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journals_guard ON v9.finance_journals;
CREATE TRIGGER finance_journals_guard
BEFORE UPDATE OR DELETE ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_journal_header();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0023_finance_cash_bank_journal_guard.sql', 'sha256:v9-finance-cash-bank-journal-guard-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0024_finance_account_cash_register_archive_guard.sql ====
-- Preserve all finance ledger account references held by cash/bank registers.
-- Even inactive mappings remain historical organization records and may be reactivated later.
CREATE OR REPLACE FUNCTION v9.protect_finance_account()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance accounts are not deleted; archive an unused account instead.';
  END IF;

  IF (
    NEW.account_code IS DISTINCT FROM OLD.account_code
    OR NEW.account_type IS DISTINCT FROM OLD.account_type
    OR NEW.normal_balance IS DISTINCT FROM OLD.normal_balance
    OR NEW.is_postable IS DISTINCT FROM OLD.is_postable
  ) AND EXISTS (
    SELECT 1 FROM v9.finance_journal_lines line
    WHERE line.account_id = OLD.id
      AND line.organization_id = OLD.organization_id
  ) THEN
    RAISE EXCEPTION 'Account structure is locked after it has been used by a journal.';
  END IF;

  IF NEW.status = 'archived' AND OLD.status <> 'archived'
     AND (
       EXISTS (
         SELECT 1 FROM v9.finance_journal_lines line
         WHERE line.account_id = OLD.id
           AND line.organization_id = OLD.organization_id
       )
       OR EXISTS (
         SELECT 1 FROM v9.finance_cash_accounts cash_account
         WHERE cash_account.ledger_account_id = OLD.id
           AND cash_account.organization_id = OLD.organization_id

       )
     ) THEN
    RAISE EXCEPTION 'An account referenced by a journal or active cash/bank register cannot be archived.';
  END IF;

  RETURN NEW;
END;
$$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0024_finance_account_cash_register_archive_guard.sql', 'sha256:v9-finance-account-cash-register-archive-guard-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0025_finance_budget_planning_and_journal_link.sql ====
-- Native organization budget planning with explicit journal linkage.
-- Budget actuals are derived only from posted journals linked to an approved budget.

CREATE TABLE IF NOT EXISTS v9.finance_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  budget_code text NOT NULL,
  title text NOT NULL,
  fiscal_year smallint NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  funding_source text,
  responsible_label text,
  notes text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','rejected','closed')),
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  submitted_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  submitted_at timestamptz,
  approved_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  approved_at timestamptz,
  rejected_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  rejected_at timestamptz,
  closed_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  closed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, budget_code),
  CHECK (budget_code ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{2,39}$'),
  CHECK (length(btrim(title)) BETWEEN 3 AND 180),
  CHECK (fiscal_year BETWEEN 2000 AND 2100),
  CHECK (period_start <= period_end),
  CHECK (funding_source IS NULL OR length(btrim(funding_source)) <= 160),
  CHECK (responsible_label IS NULL OR length(btrim(responsible_label)) <= 160),
  CHECK (notes IS NULL OR length(notes) <= 2000),
  CHECK (
    (status IN ('submitted','approved','rejected','closed') AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL)
    OR status = 'draft'
  ),
  CHECK (
    (status IN ('approved','closed') AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
    OR status NOT IN ('approved','closed')
  ),
  CHECK (
    (status = 'rejected' AND rejected_by IS NOT NULL AND rejected_at IS NOT NULL AND review_note IS NOT NULL AND length(btrim(review_note)) >= 3)
    OR status <> 'rejected'
  ),
  CHECK (
    (status = 'closed' AND closed_by IS NOT NULL AND closed_at IS NOT NULL)
    OR status <> 'closed'
  )
);

CREATE INDEX IF NOT EXISTS finance_budgets_org_status_period_idx
  ON v9.finance_budgets (organization_id, status, period_start DESC, period_end);

CREATE TABLE IF NOT EXISTS v9.finance_budget_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  budget_id uuid NOT NULL,
  line_number smallint NOT NULL,
  account_id uuid NOT NULL,
  description text NOT NULL,
  planned_amount numeric(18,2) NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (budget_id, line_number),
  UNIQUE (budget_id, account_id),
  FOREIGN KEY (budget_id, organization_id)
    REFERENCES v9.finance_budgets(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (account_id, organization_id)
    REFERENCES v9.finance_accounts(id, organization_id) ON DELETE RESTRICT,
  CHECK (line_number BETWEEN 1 AND 100),
  CHECK (length(btrim(description)) BETWEEN 2 AND 180),
  CHECK (planned_amount > 0),
  CHECK (note IS NULL OR length(note) <= 500)
);

CREATE INDEX IF NOT EXISTS finance_budget_lines_org_budget_idx
  ON v9.finance_budget_lines (organization_id, budget_id, line_number);

ALTER TABLE v9.finance_journals
  ADD COLUMN IF NOT EXISTS budget_id uuid;

ALTER TABLE v9.finance_journals
  ADD CONSTRAINT finance_journals_budget_id_organization_id_fkey
  FOREIGN KEY (budget_id, organization_id)
  REFERENCES v9.finance_budgets(id, organization_id)
  ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS finance_journals_org_budget_date_status_idx
  ON v9.finance_journals (organization_id, budget_id, journal_date, status)
  WHERE budget_id IS NOT NULL;

CREATE OR REPLACE FUNCTION v9.protect_finance_budget_header()
RETURNS trigger
LANGUAGE plpgsql
AS $finance_budget_header$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance budgets are retained for audit; close a budget instead of deleting it.';
  END IF;

  IF OLD.status <> 'draft' AND (
    NEW.budget_code IS DISTINCT FROM OLD.budget_code
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.fiscal_year IS DISTINCT FROM OLD.fiscal_year
    OR NEW.period_start IS DISTINCT FROM OLD.period_start
    OR NEW.period_end IS DISTINCT FROM OLD.period_end
    OR NEW.funding_source IS DISTINCT FROM OLD.funding_source
    OR NEW.responsible_label IS DISTINCT FROM OLD.responsible_label
    OR NEW.notes IS DISTINCT FROM OLD.notes
  ) THEN
    RAISE EXCEPTION 'Only draft budgets may change planning details.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'draft' AND NEW.status = 'submitted')
      OR (OLD.status = 'submitted' AND NEW.status IN ('approved','rejected'))
      OR (OLD.status = 'rejected' AND NEW.status = 'draft')
      OR (OLD.status = 'approved' AND NEW.status = 'closed')
    ) THEN
      RAISE EXCEPTION 'Invalid budget status transition.';
    END IF;
  END IF;

  IF NEW.status = 'approved' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.approved_by = NEW.created_by THEN
      RAISE EXCEPTION 'Budget approval requires a separate authorized reviewer.';
    END IF;
  END IF;

  IF NEW.status = 'rejected' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.rejected_by IS NULL OR NEW.rejected_at IS NULL OR NEW.rejected_by = NEW.created_by
      OR NEW.review_note IS NULL OR length(btrim(NEW.review_note)) < 3 THEN
      RAISE EXCEPTION 'Budget rejection requires a separate reviewer and a reason.';
    END IF;
  END IF;

  IF NEW.status = 'closed' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.closed_by IS NULL OR NEW.closed_at IS NULL THEN
      RAISE EXCEPTION 'Budget closure requires an authorized actor and timestamp.';
    END IF;
  END IF;

  IF NEW.status = 'submitted' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.submitted_by IS NULL OR NEW.submitted_at IS NULL THEN
      RAISE EXCEPTION 'Budget submission requires an actor and timestamp.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM v9.finance_budget_lines AS line
      WHERE line.budget_id = NEW.id AND line.organization_id = NEW.organization_id
    ) THEN
      RAISE EXCEPTION 'A budget must contain at least one planned expense line before submission.';
    END IF;
  END IF;

  RETURN NEW;
END;
$finance_budget_header$;

CREATE OR REPLACE FUNCTION v9.protect_finance_budget_line()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  budget_status text;
  old_budget_status text;
  account_type text;
  normal_balance text;
  account_status text;
  postable boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT budget.status INTO budget_status
    FROM v9.finance_budgets AS budget
    WHERE budget.id = OLD.budget_id
      AND budget.organization_id = OLD.organization_id
    FOR UPDATE;

    IF budget_status IS DISTINCT FROM 'draft' THEN
      RAISE EXCEPTION 'Budget lines may only be removed while the parent budget is a draft.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.budget_id IS DISTINCT FROM OLD.budget_id THEN
      RAISE EXCEPTION 'Budget line ownership cannot be changed.';
    END IF;

    SELECT budget.status INTO old_budget_status
    FROM v9.finance_budgets AS budget
    WHERE budget.id = OLD.budget_id
      AND budget.organization_id = OLD.organization_id
    FOR UPDATE;

    IF old_budget_status IS DISTINCT FROM 'draft' THEN
      RAISE EXCEPTION 'Budget lines may only be edited while the parent budget is a draft.';
    END IF;
  END IF;

  SELECT budget.status INTO budget_status
  FROM v9.finance_budgets AS budget
  WHERE budget.id = NEW.budget_id
    AND budget.organization_id = NEW.organization_id
  FOR UPDATE;

  IF budget_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Budget lines may only be added while the parent budget is a draft.';
  END IF;

  SELECT account.account_type, account.normal_balance, account.status, account.is_postable
  INTO account_type, normal_balance, account_status, postable
  FROM v9.finance_accounts AS account
  WHERE account.id = NEW.account_id
    AND account.organization_id = NEW.organization_id;

  IF account_type IS DISTINCT FROM 'beban'
    OR normal_balance IS DISTINCT FROM 'debit'
    OR account_status IS DISTINCT FROM 'active'
    OR postable IS DISTINCT FROM true
  THEN
    RAISE EXCEPTION 'Budget lines must map to active, postable, debit-normal expense accounts.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_budgets_guard ON v9.finance_budgets;
CREATE TRIGGER finance_budgets_guard
BEFORE UPDATE OR DELETE ON v9.finance_budgets
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_budget_header();

DROP TRIGGER IF EXISTS finance_budget_lines_guard ON v9.finance_budget_lines;
CREATE TRIGGER finance_budget_lines_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_budget_lines
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_budget_line();

CREATE OR REPLACE FUNCTION v9.protect_finance_journal_header()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  line_count integer;
  debit_sum numeric(18,2);
  credit_sum numeric(18,2);
  invalid_account_count integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance journals are retained permanently; use a reversal journal for corrections.';
  END IF;

  IF OLD.status = 'posted' THEN
    RAISE EXCEPTION 'Posted journals are immutable; create a reversal journal for corrections.';
  END IF;

  IF OLD.status <> 'draft' AND (
    NEW.journal_date IS DISTINCT FROM OLD.journal_date
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.source_type IS DISTINCT FROM OLD.source_type
    OR NEW.source_reference IS DISTINCT FROM OLD.source_reference
    OR NEW.budget_id IS DISTINCT FROM OLD.budget_id
    OR NEW.total_debit IS DISTINCT FROM OLD.total_debit
    OR NEW.total_credit IS DISTINCT FROM OLD.total_credit
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
  ) THEN
    RAISE EXCEPTION 'Only draft journals may change their accounting content.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'draft' AND NEW.status = 'submitted')
      OR (OLD.status = 'submitted' AND NEW.status IN ('approved','rejected'))
      OR (OLD.status = 'rejected' AND NEW.status = 'draft')
      OR (OLD.status = 'approved' AND NEW.status = 'posted')
    ) THEN
      RAISE EXCEPTION 'Invalid finance journal status transition.';
    END IF;
  END IF;

  IF NEW.status IN ('submitted','posted') AND NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT
      count(*)::int,
      COALESCE(sum(line.debit),0)::numeric(18,2),
      COALESCE(sum(line.credit),0)::numeric(18,2),
      count(*) FILTER (WHERE account.status <> 'active' OR account.is_postable = false)::int
    INTO line_count,debit_sum,credit_sum,invalid_account_count
    FROM v9.finance_journal_lines AS line
    INNER JOIN v9.finance_accounts AS account
      ON account.id = line.account_id
      AND account.organization_id = line.organization_id
    WHERE line.journal_id = NEW.id
      AND line.organization_id = NEW.organization_id;

    IF line_count < 2 OR debit_sum <= 0 OR debit_sum <> credit_sum OR invalid_account_count > 0 THEN
      RAISE EXCEPTION 'A journal must have at least two lines, active postable accounts, and equal positive debit and credit totals.';
    END IF;

    IF NEW.total_debit <> debit_sum OR NEW.total_credit <> credit_sum THEN
      RAISE EXCEPTION 'Stored journal totals do not match its journal lines.';
    END IF;
  END IF;

  IF NEW.status = 'approved' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.approved_by = NEW.created_by THEN
      RAISE EXCEPTION 'Approval requires a separate authorized reviewer.';
    END IF;
  END IF;

  IF NEW.status = 'posted' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'approved' OR NEW.posted_by IS NULL OR NEW.posted_at IS NULL THEN
      RAISE EXCEPTION 'Only an approved journal can be posted.';
    END IF;
  END IF;

  IF NEW.status IN ('submitted','approved','posted')
    AND NEW.status IS DISTINCT FROM OLD.status
    AND NEW.source_type <> 'reversal'
    AND EXISTS (
      SELECT 1
      FROM v9.finance_journal_lines AS line
      INNER JOIN v9.finance_cash_accounts AS cash_account
        ON cash_account.organization_id = line.organization_id
        AND cash_account.ledger_account_id = line.account_id
      WHERE line.organization_id = NEW.organization_id
        AND line.journal_id = NEW.id
        AND cash_account.status <> 'active'
    ) THEN
    RAISE EXCEPTION 'Journal cannot advance while a linked cash/bank register is not active.';
  END IF;

  IF NEW.budget_id IS NOT NULL
    AND NEW.status IN ('submitted','approved','posted')
    AND NEW.status IS DISTINCT FROM OLD.status
    AND NEW.source_type <> 'reversal'
  THEN
    IF NOT EXISTS (
      SELECT 1
      FROM v9.finance_budgets AS budget
      WHERE budget.id = NEW.budget_id
        AND budget.organization_id = NEW.organization_id
        AND budget.status = 'approved'
        AND NEW.journal_date BETWEEN budget.period_start AND budget.period_end
    ) THEN
      RAISE EXCEPTION 'A linked budget must be approved and cover the journal date before the journal can advance.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM v9.finance_journal_lines AS line
      INNER JOIN v9.finance_accounts AS account
        ON account.id = line.account_id
        AND account.organization_id = line.organization_id
      WHERE line.organization_id = NEW.organization_id
        AND line.journal_id = NEW.id
        AND account.account_type = 'beban'
        AND NOT EXISTS (
          SELECT 1
          FROM v9.finance_budget_lines AS budget_line
          WHERE budget_line.organization_id = NEW.organization_id
            AND budget_line.budget_id = NEW.budget_id
            AND budget_line.account_id = line.account_id
        )
    ) THEN
      RAISE EXCEPTION 'Every expense account in a budget-linked journal must exist in the approved budget lines.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journals_guard ON v9.finance_journals;
CREATE TRIGGER finance_journals_guard
BEFORE UPDATE OR DELETE ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_journal_header();

GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_budgets TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE v9.finance_budget_lines TO v9_app;
GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_journals TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0025_finance_budget_planning_and_journal_link.sql', 'sha256:v9-finance-budget-planning-journal-link-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0026_finance_budget_pending_journal_close_guard.sql ====
-- Enforce safe closure after budget and journal linkage is available.
-- This is a separate additive migration; 0025 remains a schema-only migration.
CREATE OR REPLACE FUNCTION v9.protect_finance_budget_header()
RETURNS trigger
LANGUAGE plpgsql
AS $finance_budget_header$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance budgets are retained for audit; close a budget instead of deleting it.';
  END IF;

  IF OLD.status <> 'draft' AND (
    NEW.budget_code IS DISTINCT FROM OLD.budget_code
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.fiscal_year IS DISTINCT FROM OLD.fiscal_year
    OR NEW.period_start IS DISTINCT FROM OLD.period_start
    OR NEW.period_end IS DISTINCT FROM OLD.period_end
    OR NEW.funding_source IS DISTINCT FROM OLD.funding_source
    OR NEW.responsible_label IS DISTINCT FROM OLD.responsible_label
    OR NEW.notes IS DISTINCT FROM OLD.notes
  ) THEN
    RAISE EXCEPTION 'Only draft budgets may change planning details.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'draft' AND NEW.status = 'submitted')
      OR (OLD.status = 'submitted' AND NEW.status IN ('approved','rejected'))
      OR (OLD.status = 'rejected' AND NEW.status = 'draft')
      OR (OLD.status = 'approved' AND NEW.status = 'closed')
    ) THEN
      RAISE EXCEPTION 'Invalid budget status transition.';
    END IF;
  END IF;

  IF NEW.status = 'approved' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.approved_by = NEW.created_by THEN
      RAISE EXCEPTION 'Budget approval requires a separate authorized reviewer.';
    END IF;
  END IF;

  IF NEW.status = 'rejected' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.rejected_by IS NULL OR NEW.rejected_at IS NULL OR NEW.rejected_by = NEW.created_by
      OR NEW.review_note IS NULL OR length(btrim(NEW.review_note)) < 3 THEN
      RAISE EXCEPTION 'Budget rejection requires a separate reviewer and a reason.';
    END IF;
  END IF;

  IF NEW.status = 'closed' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.closed_by IS NULL OR NEW.closed_at IS NULL THEN
      RAISE EXCEPTION 'Budget closure requires an authorized actor and timestamp.';
    END IF;
  END IF;

  IF NEW.status = 'submitted' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.submitted_by IS NULL OR NEW.submitted_at IS NULL THEN
      RAISE EXCEPTION 'Budget submission requires an actor and timestamp.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM v9.finance_budget_lines AS line
      WHERE line.budget_id = NEW.id AND line.organization_id = NEW.organization_id
    ) THEN
      RAISE EXCEPTION 'A budget must contain at least one planned expense line before submission.';
    END IF;
  END IF;

  IF NEW.status = 'closed' AND NEW.status IS DISTINCT FROM OLD.status
    AND EXISTS (
      SELECT 1
      FROM v9.finance_journals AS journal
      WHERE journal.organization_id = NEW.organization_id
        AND journal.budget_id = NEW.id
        AND journal.status <> 'posted'
    ) THEN
    RAISE EXCEPTION 'A budget with unposted linked journals cannot be closed.';
  END IF;

  RETURN NEW;
END;
$finance_budget_header$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0026_finance_budget_pending_journal_close_guard.sql', 'sha256:v9-finance-budget-pending-journal-close-guard-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0027_finance_member_contribution_allocations.sql ====
-- Member-level allocation of already-posted voluntary contribution journals.
-- This does not create dues, invoices, tariffs or payment obligations.

CREATE TABLE IF NOT EXISTS v9.finance_contribution_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  journal_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  allocation_amount numeric(18,2) NOT NULL,
  note text,
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  updated_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, journal_id, membership_id),
  FOREIGN KEY (journal_id, organization_id)
    REFERENCES v9.finance_journals(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (membership_id, organization_id)
    REFERENCES v9.memberships(id, organization_id) ON DELETE RESTRICT,
  CHECK (allocation_amount > 0),
  CHECK (note IS NULL OR length(note) <= 1000)
);

CREATE INDEX IF NOT EXISTS finance_contribution_allocations_org_member_idx
  ON v9.finance_contribution_allocations (organization_id, membership_id, created_at DESC);

CREATE INDEX IF NOT EXISTS finance_contribution_allocations_org_journal_idx
  ON v9.finance_contribution_allocations (organization_id, journal_id);

CREATE OR REPLACE FUNCTION v9.protect_finance_contribution_allocation()
RETURNS trigger
LANGUAGE plpgsql
AS $contribution_guard$
DECLARE
  journal_status text;
  journal_source text;
  journal_date date;
  contribution_total numeric(18,2);
  allocated_total numeric(18,2);
  membership_status text;
  member_valid_from date;
  member_valid_until date;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Contribution allocations are retained for audit; correct an allocation with an audited update.';
  END IF;

  IF TG_OP = 'UPDATE' AND (
    NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.journal_id IS DISTINCT FROM OLD.journal_id
  ) THEN
    RAISE EXCEPTION 'Contribution allocation journal ownership cannot be changed.';
  END IF;

  SELECT journal.status, journal.source_type, journal.journal_date
  INTO journal_status, journal_source, journal_date
  FROM v9.finance_journals AS journal
  WHERE journal.id = NEW.journal_id
    AND journal.organization_id = NEW.organization_id
  FOR UPDATE;

  IF journal_status IS DISTINCT FROM 'posted'
    OR journal_source IS DISTINCT FROM 'contribution'
    OR journal_date IS NULL
  THEN
    RAISE EXCEPTION 'Only an already-posted contribution journal can be allocated to a member.';
  END IF;

  SELECT membership.status, membership.valid_from, membership.valid_until
  INTO membership_status, member_valid_from, member_valid_until
  FROM v9.memberships AS membership
  WHERE membership.id = NEW.membership_id
    AND membership.organization_id = NEW.organization_id;

  IF membership_status IS NULL
    OR membership_status IN ('pending','archived')
    OR (member_valid_from IS NOT NULL AND member_valid_from > journal_date)
    OR (member_valid_until IS NOT NULL AND member_valid_until < journal_date)
  THEN
    RAISE EXCEPTION 'The selected membership was not valid on the contribution journal date.';
  END IF;

  SELECT COALESCE(sum(line.credit - line.debit), 0)::numeric(18,2)
  INTO contribution_total
  FROM v9.finance_journal_lines AS line
  INNER JOIN v9.finance_accounts AS account
    ON account.id = line.account_id
    AND account.organization_id = line.organization_id
  WHERE line.organization_id = NEW.organization_id
    AND line.journal_id = NEW.journal_id
    AND account.account_type = 'pendapatan';

  IF contribution_total <= 0 THEN
    RAISE EXCEPTION 'The posted contribution journal has no positive revenue credit to allocate.';
  END IF;

  SELECT COALESCE(sum(allocation.allocation_amount), 0)::numeric(18,2)
  INTO allocated_total
  FROM v9.finance_contribution_allocations AS allocation
  WHERE allocation.organization_id = NEW.organization_id
    AND allocation.journal_id = NEW.journal_id
    AND (TG_OP <> 'UPDATE' OR allocation.id <> OLD.id);

  IF allocated_total + NEW.allocation_amount > contribution_total THEN
    RAISE EXCEPTION 'Member allocations cannot exceed the posted contribution revenue in the journal.';
  END IF;

  RETURN NEW;
END;
$contribution_guard$;

DROP TRIGGER IF EXISTS finance_contribution_allocations_guard
  ON v9.finance_contribution_allocations;

CREATE TRIGGER finance_contribution_allocations_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_contribution_allocations
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_contribution_allocation();

GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_contribution_allocations TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0027_finance_member_contribution_allocations.sql', 'sha256:v9-finance-member-contribution-allocations-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0028_finance_contribution_allocation_update_guard.sql ====
-- Make the contribution-allocation update exclusion explicit for INSERT and UPDATE.
CREATE OR REPLACE FUNCTION v9.protect_finance_contribution_allocation()
RETURNS trigger
LANGUAGE plpgsql
AS $contribution_guard$
DECLARE
  journal_status text;
  journal_source text;
  journal_date date;
  contribution_total numeric(18,2);
  allocated_total numeric(18,2);
  membership_status text;
  member_valid_from date;
  member_valid_until date;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Contribution allocations are retained for audit; correct an allocation with an audited update.';
  END IF;

  IF TG_OP = 'UPDATE' AND (
    NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.journal_id IS DISTINCT FROM OLD.journal_id
  ) THEN
    RAISE EXCEPTION 'Contribution allocation journal ownership cannot be changed.';
  END IF;

  SELECT journal.status, journal.source_type, journal.journal_date
  INTO journal_status, journal_source, journal_date
  FROM v9.finance_journals AS journal
  WHERE journal.id = NEW.journal_id
    AND journal.organization_id = NEW.organization_id
  FOR UPDATE;

  IF journal_status IS DISTINCT FROM 'posted'
    OR journal_source IS DISTINCT FROM 'contribution'
    OR journal_date IS NULL
  THEN
    RAISE EXCEPTION 'Only an already-posted contribution journal can be allocated to a member.';
  END IF;

  SELECT membership.status, membership.valid_from, membership.valid_until
  INTO membership_status, member_valid_from, member_valid_until
  FROM v9.memberships AS membership
  WHERE membership.id = NEW.membership_id
    AND membership.organization_id = NEW.organization_id;

  IF membership_status IS NULL
    OR membership_status IN ('pending','archived')
    OR (member_valid_from IS NOT NULL AND member_valid_from > journal_date)
    OR (member_valid_until IS NOT NULL AND member_valid_until < journal_date)
  THEN
    RAISE EXCEPTION 'The selected membership was not valid on the contribution journal date.';
  END IF;

  SELECT COALESCE(sum(line.credit - line.debit), 0)::numeric(18,2)
  INTO contribution_total
  FROM v9.finance_journal_lines AS line
  INNER JOIN v9.finance_accounts AS account
    ON account.id = line.account_id
    AND account.organization_id = line.organization_id
  WHERE line.organization_id = NEW.organization_id
    AND line.journal_id = NEW.journal_id
    AND account.account_type = 'pendapatan';

  IF contribution_total <= 0 THEN
    RAISE EXCEPTION 'The posted contribution journal has no positive revenue credit to allocate.';
  END IF;

  SELECT COALESCE(sum(allocation.allocation_amount), 0)::numeric(18,2)
  INTO allocated_total
  FROM v9.finance_contribution_allocations AS allocation
  WHERE allocation.organization_id = NEW.organization_id
    AND allocation.journal_id = NEW.journal_id
    AND allocation.id IS DISTINCT FROM CASE WHEN TG_OP = 'UPDATE' THEN OLD.id ELSE NULL::uuid END;

  IF allocated_total + NEW.allocation_amount > contribution_total THEN
    RAISE EXCEPTION 'Member allocations cannot exceed the posted contribution revenue in the journal.';
  END IF;

  RETURN NEW;
END;
$contribution_guard$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0028_finance_contribution_allocation_update_guard.sql', 'sha256:v9-finance-contribution-allocation-update-guard-20261125')
ON CONFLICT (name) DO NOTHING;
