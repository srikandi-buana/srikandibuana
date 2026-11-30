-- v9chunk:5
-- ==== 0032_member_community_author_resubmission.sql ====
-- Allow the author to revise and re-submit rejected community content.
-- Re-submissions return to pending and never publish automatically.
CREATE OR REPLACE FUNCTION v9.protect_member_community_topic()
RETURNS trigger
LANGUAGE plpgsql
AS $community_topic_guard$
DECLARE
  membership_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  account_person uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community topics are retained for moderation and audit; withdraw or hide them instead.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending'
      OR NEW.moderated_by IS NOT NULL
      OR NEW.moderated_at IS NOT NULL
      OR NEW.updated_by <> NEW.author_user_id
    THEN
      RAISE EXCEPTION 'New community topics must enter the moderation queue as pending.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO membership_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO account_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.author_user_id
      AND account.status = 'active';

    IF account_person IS NULL
      OR membership_person IS DISTINCT FROM account_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
    THEN
      RAISE EXCEPTION 'Only a currently active member may create a community topic.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
    OR NEW.author_user_id IS DISTINCT FROM OLD.author_user_id
  THEN
    RAISE EXCEPTION 'Community topic ownership and organization cannot be changed.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending'
      AND NEW.status = 'withdrawn'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status = 'rejected'
      AND NEW.status = 'pending'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
      AND NEW.moderation_note IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status IN ('pending','published','hidden')
      AND NEW.status IN ('published','rejected','hidden')
      AND NEW.moderated_by IS NOT NULL
      AND NEW.moderated_by IS DISTINCT FROM OLD.author_user_id
      AND NEW.moderated_at IS NOT NULL
      AND NEW.updated_by = NEW.moderated_by
    THEN
      IF NEW.status IN ('rejected','hidden')
        AND (NEW.moderation_note IS NULL OR length(btrim(NEW.moderation_note)) < 3)
      THEN
        RAISE EXCEPTION 'Rejecting or hiding a community topic requires a moderation reason.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Invalid community topic moderation transition.';
  END IF;

  IF NEW.title IS DISTINCT FROM OLD.title OR NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.status <> 'pending'
      OR NEW.updated_by <> OLD.author_user_id
      OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
      OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
      OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
    THEN
      RAISE EXCEPTION 'Only the author may edit a pending community topic.';
    END IF;
  ELSIF NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
    OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
    OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
  THEN
    RAISE EXCEPTION 'Moderation metadata may only change with a moderation status transition.';
  END IF;

  RETURN NEW;
END;
$community_topic_guard$;

CREATE OR REPLACE FUNCTION v9.protect_member_community_reply()
RETURNS trigger
LANGUAGE plpgsql
AS $community_reply_guard$
DECLARE
  membership_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  account_person uuid;
  topic_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community replies are retained for moderation and audit; withdraw or hide them instead.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending'
      OR NEW.moderated_by IS NOT NULL
      OR NEW.moderated_at IS NOT NULL
      OR NEW.updated_by <> NEW.author_user_id
    THEN
      RAISE EXCEPTION 'New community replies must enter the moderation queue as pending.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO membership_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO account_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.author_user_id
      AND account.status = 'active';

    SELECT topic.status
    INTO topic_status
    FROM v9.member_community_topics AS topic
    WHERE topic.id = NEW.topic_id
      AND topic.organization_id = NEW.organization_id;

    IF account_person IS NULL
      OR membership_person IS DISTINCT FROM account_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
      OR topic_status IS DISTINCT FROM 'published'
    THEN
      RAISE EXCEPTION 'Only an active member may reply to a published community topic.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.topic_id IS DISTINCT FROM OLD.topic_id
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
    OR NEW.author_user_id IS DISTINCT FROM OLD.author_user_id
  THEN
    RAISE EXCEPTION 'Community reply ownership, topic and organization cannot be changed.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending'
      AND NEW.status = 'withdrawn'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status = 'rejected'
      AND NEW.status = 'pending'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
      AND NEW.moderation_note IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status IN ('pending','published','hidden')
      AND NEW.status IN ('published','rejected','hidden')
      AND NEW.moderated_by IS NOT NULL
      AND NEW.moderated_by IS DISTINCT FROM OLD.author_user_id
      AND NEW.moderated_at IS NOT NULL
      AND NEW.updated_by = NEW.moderated_by
    THEN
      IF NEW.status IN ('rejected','hidden')
        AND (NEW.moderation_note IS NULL OR length(btrim(NEW.moderation_note)) < 3)
      THEN
        RAISE EXCEPTION 'Rejecting or hiding a community reply requires a moderation reason.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Invalid community reply moderation transition.';
  END IF;

  IF NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.status <> 'pending'
      OR NEW.updated_by <> OLD.author_user_id
      OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
      OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
      OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
    THEN
      RAISE EXCEPTION 'Only the author may edit a pending community reply.';
    END IF;
  ELSIF NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
    OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
    OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
  THEN
    RAISE EXCEPTION 'Moderation metadata may only change with a moderation status transition.';
  END IF;

  RETURN NEW;
END;
$community_reply_guard$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0032_member_community_author_resubmission.sql', 'sha256:v9-member-community-author-resubmission-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0033_business_order_payment_concurrency_guard.sql ====
-- Serialize receipts per order before calculating received totals.
-- This prevents concurrent cashier submissions from both passing an overpayment check.
CREATE OR REPLACE FUNCTION v9.protect_business_order_payment()
RETURNS trigger
LANGUAGE plpgsql
AS $business_payment_guard$
DECLARE
  order_status text;
  order_total numeric(18,2);
  paid_total numeric(18,2);
  cash_status text;
  cash_currency text;
  cash_ledger_account uuid;
  journal_status text;
  journal_source text;
  journal_reference text;
  journal_total_debit numeric(18,2);
  journal_total_credit numeric(18,2);
  linked_cash_debit numeric(18,2);
  linked_cash_credit numeric(18,2);
  all_cash_debit numeric(18,2);
  all_cash_credit numeric(18,2);
  noncash_credit numeric(18,2);
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Business payment receipts are retained for audit and cannot be deleted.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.finance_journal_id IS NOT NULL OR NEW.linked_by IS NOT NULL OR NEW.linked_at IS NOT NULL THEN
      RAISE EXCEPTION 'A new payment receipt cannot be considered posted before a Treasurer links a journal.';
    END IF;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(
        NEW.organization_id::text || ':business-order-payment:' || NEW.order_id::text,
        0
      )
    );

    SELECT order_row.status, order_row.total_amount
    INTO order_status, order_total
    FROM v9.business_orders AS order_row
    WHERE order_row.id = NEW.order_id
      AND order_row.organization_id = NEW.organization_id
      AND order_row.field_key = NEW.field_key
    FOR UPDATE;

    IF order_status IS DISTINCT FROM 'fulfilled' THEN
      RAISE EXCEPTION 'Payment can only be recorded for a fulfilled order.';
    END IF;

    SELECT cash_account.status, cash_account.currency_code, cash_account.ledger_account_id
    INTO cash_status, cash_currency, cash_ledger_account
    FROM v9.finance_cash_accounts AS cash_account
    WHERE cash_account.id = NEW.cash_account_id
      AND cash_account.organization_id = NEW.organization_id;

    IF cash_status IS DISTINCT FROM 'active'
      OR cash_currency IS DISTINCT FROM 'IDR'
      OR cash_ledger_account IS NULL
    THEN
      RAISE EXCEPTION 'Payment must use an active IDR cash, bank or e-wallet register.';
    END IF;

    SELECT COALESCE(sum(payment.amount), 0)::numeric(18,2)
    INTO paid_total
    FROM v9.business_order_payments AS payment
    WHERE payment.organization_id = NEW.organization_id
      AND payment.order_id = NEW.order_id;

    IF paid_total + NEW.amount > order_total THEN
      RAISE EXCEPTION 'Total received payment cannot exceed the order total.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.field_key IS DISTINCT FROM OLD.field_key
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.order_id IS DISTINCT FROM OLD.order_id
    OR NEW.cash_account_id IS DISTINCT FROM OLD.cash_account_id
    OR NEW.payment_date IS DISTINCT FROM OLD.payment_date
    OR NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
    OR NEW.note IS DISTINCT FROM OLD.note
    OR NEW.received_by IS DISTINCT FROM OLD.received_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Payment receipt details are immutable after recording.';
  END IF;

  IF OLD.finance_journal_id IS NOT NULL
    OR NEW.finance_journal_id IS NULL
    OR NEW.linked_by IS NULL
    OR NEW.linked_at IS NULL
  THEN
    RAISE EXCEPTION 'A payment receipt may be linked once to a posted journal and cannot be unlinked.';
  END IF;

  SELECT cash_account.ledger_account_id
  INTO cash_ledger_account
  FROM v9.finance_cash_accounts AS cash_account
  WHERE cash_account.id = NEW.cash_account_id
    AND cash_account.organization_id = NEW.organization_id
    AND cash_account.status IN ('active','inactive')
    AND cash_account.currency_code = 'IDR';

  IF cash_ledger_account IS NULL THEN
    RAISE EXCEPTION 'The payment receipt cash/bank register mapping cannot be found.';
  END IF;

  SELECT
    journal.status,
    journal.source_type,
    journal.source_reference,
    journal.total_debit,
    journal.total_credit,
    COALESCE(sum(line.debit) FILTER (WHERE line.account_id = cash_ledger_account), 0)::numeric(18,2),
    COALESCE(sum(line.credit) FILTER (WHERE line.account_id = cash_ledger_account), 0)::numeric(18,2),
    COALESCE(sum(line.debit) FILTER (WHERE EXISTS (
      SELECT 1 FROM v9.finance_cash_accounts AS any_cash
      WHERE any_cash.organization_id = line.organization_id
        AND any_cash.ledger_account_id = line.account_id
    )), 0)::numeric(18,2),
    COALESCE(sum(line.credit) FILTER (WHERE EXISTS (
      SELECT 1 FROM v9.finance_cash_accounts AS any_cash
      WHERE any_cash.organization_id = line.organization_id
        AND any_cash.ledger_account_id = line.account_id
    )), 0)::numeric(18,2),
    COALESCE(sum(line.credit) FILTER (WHERE NOT EXISTS (
      SELECT 1 FROM v9.finance_cash_accounts AS any_cash
      WHERE any_cash.organization_id = line.organization_id
        AND any_cash.ledger_account_id = line.account_id
    )), 0)::numeric(18,2)
  INTO
    journal_status, journal_source, journal_reference,
    journal_total_debit, journal_total_credit,
    linked_cash_debit, linked_cash_credit,
    all_cash_debit, all_cash_credit, noncash_credit
  FROM v9.finance_journals AS journal
  INNER JOIN v9.finance_journal_lines AS line
    ON line.journal_id = journal.id
    AND line.organization_id = journal.organization_id
  WHERE journal.id = NEW.finance_journal_id
    AND journal.organization_id = NEW.organization_id
  GROUP BY journal.id;

  IF journal_status IS DISTINCT FROM 'posted'
    OR journal_source IS DISTINCT FROM 'sale'
    OR journal_reference IS DISTINCT FROM NEW.reference_no
    OR journal_total_debit IS DISTINCT FROM NEW.amount
    OR journal_total_credit IS DISTINCT FROM NEW.amount
    OR linked_cash_debit IS DISTINCT FROM NEW.amount
    OR linked_cash_credit <> 0
    OR all_cash_debit IS DISTINCT FROM NEW.amount
    OR all_cash_credit <> 0
    OR noncash_credit IS DISTINCT FROM NEW.amount
  THEN
    RAISE EXCEPTION 'Link only a posted sale journal whose exact debit matches this receipt and the selected cash/bank register.';
  END IF;

  RETURN NEW;
END;
$business_payment_guard$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0033_business_order_payment_concurrency_guard.sql', 'sha256:v9-business-order-payment-concurrency-guard-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0034_finance_period_locking.sql ====
-- Optional finance periods with database-enforced date locks.
-- No fiscal calendar is assumed. Restrictions begin only after the organization
-- explicitly creates its first period.

CREATE TABLE IF NOT EXISTS v9.finance_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  period_code text NOT NULL,
  title text NOT NULL,
  date_start date NOT NULL,
  date_end date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  updated_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  closed_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  closed_at timestamptz,
  close_note text,
  reopened_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  reopened_at timestamptz,
  reopen_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, period_code),
  CHECK (length(btrim(period_code)) BETWEEN 2 AND 40),
  CHECK (length(btrim(title)) BETWEEN 3 AND 160),
  CHECK (date_start <= date_end),
  CHECK (close_note IS NULL OR length(close_note) <= 1000),
  CHECK (reopen_note IS NULL OR length(reopen_note) <= 1000),
  CHECK (
    (status = 'open' AND closed_by IS NULL AND closed_at IS NULL AND close_note IS NULL)
    OR
    (status = 'closed' AND closed_by IS NOT NULL AND closed_at IS NOT NULL
      AND close_note IS NOT NULL AND length(btrim(close_note)) >= 3)
  ),
  CHECK ((reopened_by IS NULL AND reopened_at IS NULL AND reopen_note IS NULL)
    OR (reopened_by IS NOT NULL AND reopened_at IS NOT NULL
      AND reopen_note IS NOT NULL AND length(btrim(reopen_note)) >= 3))
);

CREATE INDEX IF NOT EXISTS finance_periods_org_dates_idx
  ON v9.finance_periods (organization_id, date_start, date_end);

CREATE INDEX IF NOT EXISTS finance_periods_org_status_dates_idx
  ON v9.finance_periods (organization_id, status, date_start, date_end);

CREATE OR REPLACE FUNCTION v9.protect_finance_period()
RETURNS trigger
LANGUAGE plpgsql
AS $finance_period_guard$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance periods are retained for audit and cannot be deleted.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(
      hashtextextended(NEW.organization_id::text || ':finance-periods', 0)
    );

    IF EXISTS (
      SELECT 1
      FROM v9.finance_periods AS period
      WHERE period.organization_id = NEW.organization_id
        AND daterange(period.date_start, period.date_end, '[]')
          && daterange(NEW.date_start, NEW.date_end, '[]')
    ) THEN
      RAISE EXCEPTION 'Finance period dates cannot overlap an existing period.';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM v9.finance_periods AS period
      WHERE period.organization_id = NEW.organization_id
    ) AND EXISTS (
      SELECT 1
      FROM v9.finance_journals AS journal
      WHERE journal.organization_id = NEW.organization_id
        AND journal.status <> 'posted'
        AND journal.journal_date NOT BETWEEN NEW.date_start AND NEW.date_end
    ) THEN
      RAISE EXCEPTION 'Resolve or include all existing unposted journals before creating the first finance period.';
    END IF;

    IF NEW.status <> 'open'
      OR NEW.closed_by IS NOT NULL
      OR NEW.closed_at IS NOT NULL
      OR NEW.close_note IS NOT NULL
      OR NEW.reopened_by IS DISTINCT FROM OLD.reopened_by
      OR NEW.reopened_at IS DISTINCT FROM OLD.reopened_at
      OR NEW.reopen_note IS DISTINCT FROM OLD.reopen_note
      OR NEW.updated_by <> NEW.created_by
    THEN
      RAISE EXCEPTION 'A new finance period must start open with no closing or reopening metadata.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.period_code IS DISTINCT FROM OLD.period_code
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.date_start IS DISTINCT FROM OLD.date_start
    OR NEW.date_end IS DISTINCT FROM OLD.date_end
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Finance period identity and date boundaries are immutable.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Finance period updates must be an explicit close or reopen transition.';
  END IF;

  IF OLD.status = 'open' AND NEW.status = 'closed' THEN
    PERFORM pg_advisory_xact_lock(
      hashtextextended(NEW.organization_id::text || ':finance-periods', 0)
    );

    IF NEW.closed_by IS NULL
      OR NEW.closed_at IS NULL
      OR NEW.updated_by IS DISTINCT FROM NEW.closed_by
      OR NEW.close_note IS NULL
      OR length(btrim(NEW.close_note)) < 3
      OR NEW.reopened_by IS DISTINCT FROM OLD.reopened_by
      OR NEW.reopened_at IS DISTINCT FROM OLD.reopened_at
      OR NEW.reopen_note IS DISTINCT FROM OLD.reopen_note
    THEN
      RAISE EXCEPTION 'Closing a period requires an authorized actor and a recorded reason.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM v9.finance_journals AS journal
      WHERE journal.organization_id = NEW.organization_id
        AND journal.journal_date BETWEEN NEW.date_start AND NEW.date_end
        AND journal.status <> 'posted'
    ) THEN
      RAISE EXCEPTION 'All journals in the period must be posted before the period can be closed.';
    END IF;

    RETURN NEW;
  END IF;

  IF OLD.status = 'closed' AND NEW.status = 'open' THEN
    IF NEW.reopened_by IS NULL
      OR NEW.reopened_at IS NULL
      OR NEW.updated_by IS DISTINCT FROM NEW.reopened_by
      OR NEW.reopen_note IS NULL
      OR length(btrim(NEW.reopen_note)) < 3
      OR NEW.closed_by IS NOT NULL
      OR NEW.closed_at IS NOT NULL
      OR NEW.close_note IS NOT NULL
    THEN
      RAISE EXCEPTION 'Reopening a period requires an authorized actor and a recorded reason.';
    END IF;

    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid finance period status transition.';
END;
$finance_period_guard$;

DROP TRIGGER IF EXISTS finance_periods_guard ON v9.finance_periods;
CREATE TRIGGER finance_periods_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_periods
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_period();

CREATE OR REPLACE FUNCTION v9.enforce_finance_journal_period()
RETURNS trigger
LANGUAGE plpgsql
AS $finance_journal_period_guard$
DECLARE
  target_organization uuid;
  target_date date;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_organization := OLD.organization_id;
    target_date := OLD.journal_date;
  ELSE
    target_organization := NEW.organization_id;
    target_date := NEW.journal_date;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(target_organization::text || ':finance-periods', 0)
  );

  IF NOT EXISTS (
    SELECT 1 FROM v9.finance_periods AS period
    WHERE period.organization_id = target_organization
  ) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM v9.finance_periods AS period
    WHERE period.organization_id = target_organization
      AND period.status = 'open'
      AND target_date BETWEEN period.date_start AND period.date_end
  ) THEN
    RAISE EXCEPTION 'Journal date must fall inside an open finance period.';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$finance_journal_period_guard$;

DROP TRIGGER IF EXISTS finance_journals_period_guard ON v9.finance_journals;
CREATE TRIGGER finance_journals_period_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.enforce_finance_journal_period();

CREATE OR REPLACE FUNCTION v9.enforce_finance_journal_line_period()
RETURNS trigger
LANGUAGE plpgsql
AS $finance_journal_line_period_guard$
DECLARE
  target_journal uuid;
  target_organization uuid;
  target_date date;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_journal := OLD.journal_id;
    target_organization := OLD.organization_id;
  ELSE
    target_journal := NEW.journal_id;
    target_organization := NEW.organization_id;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(target_organization::text || ':finance-periods', 0)
  );

  SELECT journal.organization_id, journal.journal_date
  INTO target_organization, target_date
  FROM v9.finance_journals AS journal
  WHERE journal.id = target_journal
    AND journal.organization_id = target_organization;

  IF target_date IS NULL THEN
    RAISE EXCEPTION 'Journal parent must exist before changing journal lines.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM v9.finance_periods AS period
    WHERE period.organization_id = target_organization
  ) AND NOT EXISTS (
    SELECT 1
    FROM v9.finance_periods AS period
    WHERE period.organization_id = target_organization
      AND period.status = 'open'
      AND target_date BETWEEN period.date_start AND period.date_end
  ) THEN
    RAISE EXCEPTION 'Journal lines can only change inside an open finance period.';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$finance_journal_line_period_guard$;

DROP TRIGGER IF EXISTS finance_journal_lines_period_guard ON v9.finance_journal_lines;
CREATE TRIGGER finance_journal_lines_period_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_journal_lines
FOR EACH ROW EXECUTE FUNCTION v9.enforce_finance_journal_line_period();

GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_periods TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0034_finance_period_locking.sql', 'sha256:v9-finance-period-locking-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0035_field_program_lifecycle_guard.sql ====
-- Harden the program register lifecycle.
-- Program records are corrected only while draft/planned, then advanced through
-- an explicit state machine. Cancellation replaces hard deletion.

CREATE OR REPLACE FUNCTION v9.protect_field_program()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Field programs cannot be deleted; use the cancelled status for retained audit history.';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.field_key IS DISTINCT FROM OLD.field_key
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Field program identity and reference fields are immutable.';
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
    (OLD.status = 'draft' AND NEW.status IN ('planned','cancelled'))
    OR (OLD.status = 'planned' AND NEW.status IN ('active','paused','cancelled'))
    OR (OLD.status = 'active' AND NEW.status IN ('paused','completed','cancelled'))
    OR (OLD.status = 'paused' AND NEW.status IN ('active','cancelled'))
  ) THEN
    RAISE EXCEPTION 'Invalid field program status transition: % to %.', OLD.status, NEW.status;
  END IF;

  IF (
    OLD.status NOT IN ('draft','planned')
    OR NEW.status NOT IN ('draft','planned')
  ) AND (
    NEW.workplan_id IS DISTINCT FROM OLD.workplan_id
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.objective IS DISTINCT FROM OLD.objective
    OR NEW.period_start IS DISTINCT FROM OLD.period_start
    OR NEW.period_end IS DISTINCT FROM OLD.period_end
    OR NEW.budget_request IS DISTINCT FROM OLD.budget_request
  ) THEN
    RAISE EXCEPTION 'Program details can only be edited while the program is draft or planned.';
  END IF;

  IF NEW.status = 'completed' AND (
    EXISTS (
      SELECT 1
      FROM v9.field_tasks AS task
      WHERE task.organization_id = OLD.organization_id
        AND task.field_key = OLD.field_key
        AND task.program_id = OLD.id
        AND task.status IN ('belum','proses')
    )
    OR EXISTS (
      SELECT 1
      FROM v9.field_activities AS activity
      WHERE activity.organization_id = OLD.organization_id
        AND activity.field_key = OLD.field_key
        AND activity.program_id = OLD.id
        AND activity.status IN ('scheduled','in_progress')
    )
  ) THEN
    RAISE EXCEPTION 'A program cannot be completed while tasks or activities remain open.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_programs_guard ON v9.field_programs;
CREATE TRIGGER field_programs_guard
BEFORE UPDATE OR DELETE ON v9.field_programs
FOR EACH ROW
EXECUTE FUNCTION v9.protect_field_program();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0035_field_program_lifecycle_guard.sql', 'sha256:v9-field-program-lifecycle-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0036_field_program_child_link_guard.sql ====
-- Serialize program completion against new operational work.
-- A completed or cancelled program cannot receive newly linked tasks or activities.

CREATE OR REPLACE FUNCTION v9.protect_field_program_child_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_status text;
BEGIN
  IF NEW.program_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT program.status
  INTO parent_status
  FROM v9.field_programs AS program
  WHERE program.id = NEW.program_id
    AND program.organization_id = NEW.organization_id
    AND program.field_key = NEW.field_key
  FOR UPDATE;

  -- A missing or cross-scope parent is rejected by the composite foreign key.
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF parent_status IN ('completed','cancelled') THEN
    RAISE EXCEPTION 'A task or activity cannot be linked to a completed or cancelled program.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_activities_program_status_guard ON v9.field_activities;
CREATE TRIGGER field_activities_program_status_guard
BEFORE INSERT OR UPDATE OF program_id, organization_id, field_key
ON v9.field_activities
FOR EACH ROW
EXECUTE FUNCTION v9.protect_field_program_child_link();

DROP TRIGGER IF EXISTS field_tasks_program_status_guard ON v9.field_tasks;
CREATE TRIGGER field_tasks_program_status_guard
BEFORE INSERT OR UPDATE OF program_id, organization_id, field_key
ON v9.field_tasks
FOR EACH ROW
EXECUTE FUNCTION v9.protect_field_program_child_link();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0036_field_program_child_link_guard.sql', 'sha256:v9-field-program-child-link-guard-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0037_field_program_closed_child_guard.sql ====
-- Also protect child status changes: closed programs cannot have tasks or activities reopened.

CREATE OR REPLACE FUNCTION v9.protect_field_program_child_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_status text;
BEGIN
  IF NEW.program_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT program.status
  INTO parent_status
  FROM v9.field_programs AS program
  WHERE program.id = NEW.program_id
    AND program.organization_id = NEW.organization_id
    AND program.field_key = NEW.field_key
  FOR UPDATE;

  -- Composite foreign keys remain responsible for missing or cross-scope parents.
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF parent_status IN ('completed','cancelled') THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'A task or activity cannot be linked to a completed or cancelled program.';
    END IF;

    IF NEW.program_id IS DISTINCT FROM OLD.program_id
      OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.field_key IS DISTINCT FROM OLD.field_key
      OR (TG_TABLE_NAME = 'field_tasks' AND NEW.status IN ('belum','proses'))
      OR (TG_TABLE_NAME = 'field_activities' AND NEW.status IN ('scheduled','in_progress'))
    THEN
      RAISE EXCEPTION 'A closed program cannot receive new links or reopen tasks and activities.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_activities_program_status_guard ON v9.field_activities;
CREATE TRIGGER field_activities_program_status_guard
BEFORE INSERT OR UPDATE OF program_id, organization_id, field_key, status
ON v9.field_activities
FOR EACH ROW
EXECUTE FUNCTION v9.protect_field_program_child_link();

DROP TRIGGER IF EXISTS field_tasks_program_status_guard ON v9.field_tasks;
CREATE TRIGGER field_tasks_program_status_guard
BEFORE INSERT OR UPDATE OF program_id, organization_id, field_key, status
ON v9.field_tasks
FOR EACH ROW
EXECUTE FUNCTION v9.protect_field_program_child_link();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0037_field_program_closed_child_guard.sql', 'sha256:v9-field-program-closed-child-guard-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0038_field_workplan_lifecycle_approval.sql ====
-- Govern workplan submission, independent approval and closure.
-- Related programs must be closed before a workplan can be completed or cancelled.

CREATE OR REPLACE FUNCTION v9.protect_field_workplan()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Field workplans cannot be deleted; retain the record and use its status.';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.field_key IS DISTINCT FROM OLD.field_key
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Field workplan identity and reference fields are immutable.';
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
    (OLD.status = 'draft' AND NEW.status IN ('submitted','cancelled'))
    OR (OLD.status = 'submitted' AND NEW.status IN ('approved','cancelled'))
    OR (OLD.status = 'approved' AND NEW.status IN ('active','cancelled'))
    OR (OLD.status = 'active' AND NEW.status IN ('completed','cancelled'))
  ) THEN
    RAISE EXCEPTION 'Invalid field workplan status transition: % to %.', OLD.status, NEW.status;
  END IF;

  IF (OLD.status <> 'draft' OR NEW.status <> 'draft') AND (
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.objective IS DISTINCT FROM OLD.objective
    OR NEW.period_start IS DISTINCT FROM OLD.period_start
    OR NEW.period_end IS DISTINCT FROM OLD.period_end
  ) THEN
    RAISE EXCEPTION 'Workplan details can only be edited while the workplan is a draft.';
  END IF;

  IF NEW.status IN ('submitted','approved','active','completed') AND NEW.submitted_at IS NULL THEN
    RAISE EXCEPTION 'A submitted workplan must retain its submission timestamp.';
  END IF;

  IF OLD.submitted_at IS NOT NULL AND NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
    RAISE EXCEPTION 'A workplan submission timestamp is immutable.';
  END IF;

  IF NEW.status IN ('approved','active','completed') AND (
    NEW.approved_at IS NULL
    OR NEW.approved_by IS NULL
    OR NEW.approved_by IS NOT DISTINCT FROM NEW.created_by
  ) THEN
    RAISE EXCEPTION 'A workplan must be approved by a different user than its creator.';
  END IF;

  IF OLD.approved_at IS NOT NULL AND (
    NEW.approved_at IS DISTINCT FROM OLD.approved_at
    OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
  ) THEN
    RAISE EXCEPTION 'Workplan approval metadata is immutable.';
  END IF;

  IF NEW.status IN ('completed','cancelled') AND EXISTS (
    SELECT 1
    FROM v9.field_programs AS program
    WHERE program.organization_id = OLD.organization_id
      AND program.field_key = OLD.field_key
      AND program.workplan_id = OLD.id
      AND program.status NOT IN ('completed','cancelled')
  ) THEN
    RAISE EXCEPTION 'A workplan cannot be closed while linked programs remain open.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_workplans_guard ON v9.field_workplans;
CREATE TRIGGER field_workplans_guard
BEFORE UPDATE OR DELETE ON v9.field_workplans
FOR EACH ROW
EXECUTE FUNCTION v9.protect_field_workplan();

CREATE OR REPLACE FUNCTION v9.protect_field_program_workplan_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_status text;
BEGIN
  IF NEW.workplan_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT workplan.status
  INTO parent_status
  FROM v9.field_workplans AS workplan
  WHERE workplan.id = NEW.workplan_id
    AND workplan.organization_id = NEW.organization_id
    AND workplan.field_key = NEW.field_key
  FOR UPDATE;

  -- The composite foreign key handles missing or cross-scope workplans.
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF parent_status IN ('completed','cancelled') THEN
    RAISE EXCEPTION 'A program cannot be linked to a completed or cancelled workplan.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_programs_workplan_status_guard ON v9.field_programs;
CREATE TRIGGER field_programs_workplan_status_guard
BEFORE INSERT OR UPDATE OF workplan_id, organization_id, field_key
ON v9.field_programs
FOR EACH ROW
EXECUTE FUNCTION v9.protect_field_program_workplan_link();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0038_field_workplan_lifecycle_approval.sql', 'sha256:v9-field-workplan-lifecycle-approval-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0039_field_workplan_revision_cycle.sql ====
-- Add a controlled revision loop to workplan review.
-- Rejected submissions keep their reviewer note; authors revise the rejected
-- draft and explicitly resubmit it. Review decisions remain in audit_events.

ALTER TABLE v9.field_workplans
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS review_note text;

ALTER TABLE v9.field_workplans
  DROP CONSTRAINT IF EXISTS field_workplans_status_check;

ALTER TABLE v9.field_workplans
  ADD CONSTRAINT field_workplans_status_check
  CHECK (status IN ('draft','submitted','rejected','approved','active','completed','cancelled'));

ALTER TABLE v9.field_workplans
  DROP CONSTRAINT IF EXISTS field_workplans_check1;

ALTER TABLE v9.field_workplans
  ADD CONSTRAINT field_workplans_check1
  CHECK (
    (
      status IN ('approved','active','completed')
      AND approved_at IS NOT NULL
      AND approved_by IS NOT NULL
    )
    OR (
      status IN ('draft','submitted','rejected')
      AND approved_at IS NULL
      AND approved_by IS NULL
    )
    OR (
      status = 'cancelled'
      AND (
        (approved_at IS NULL AND approved_by IS NULL)
        OR (approved_at IS NOT NULL AND approved_by IS NOT NULL)
      )
    )
  );

ALTER TABLE v9.field_workplans
  ADD CONSTRAINT field_workplans_review_state_check
  CHECK (
    (
      status = 'rejected'
      AND reviewed_at IS NOT NULL
      AND reviewed_by IS NOT NULL
      AND review_note IS NOT NULL
      AND length(btrim(review_note)) BETWEEN 3 AND 1000
    )
    OR (
      status <> 'rejected'
      AND reviewed_at IS NULL
      AND reviewed_by IS NULL
      AND review_note IS NULL
    )
  );

CREATE OR REPLACE FUNCTION v9.protect_field_workplan()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Field workplans cannot be deleted; retain the record and use its status.';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.field_key IS DISTINCT FROM OLD.field_key
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Field workplan identity and reference fields are immutable.';
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
    (OLD.status = 'draft' AND NEW.status IN ('submitted','cancelled'))
    OR (OLD.status = 'submitted' AND NEW.status IN ('approved','rejected','cancelled'))
    OR (OLD.status = 'rejected' AND NEW.status IN ('submitted','cancelled'))
    OR (OLD.status = 'approved' AND NEW.status IN ('active','cancelled'))
    OR (OLD.status = 'active' AND NEW.status IN ('completed','cancelled'))
  ) THEN
    RAISE EXCEPTION 'Invalid field workplan status transition: % to %.', OLD.status, NEW.status;
  END IF;

  IF NOT (OLD.status IN ('draft','rejected') AND NEW.status IN ('draft','rejected')) AND (
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.objective IS DISTINCT FROM OLD.objective
    OR NEW.period_start IS DISTINCT FROM OLD.period_start
    OR NEW.period_end IS DISTINCT FROM OLD.period_end
  ) THEN
    RAISE EXCEPTION 'Workplan details can only be edited while the workplan is a draft or rejected for revision.';
  END IF;

  IF NEW.status IN ('submitted','rejected','approved','active','completed') AND NEW.submitted_at IS NULL THEN
    RAISE EXCEPTION 'A submitted workplan must retain its submission timestamp.';
  END IF;

  IF OLD.submitted_at IS NOT NULL
    AND NEW.submitted_at IS DISTINCT FROM OLD.submitted_at
    AND NOT (
      OLD.status = 'rejected'
      AND NEW.status = 'submitted'
      AND NEW.submitted_at > OLD.submitted_at
    )
  THEN
    RAISE EXCEPTION 'A submission timestamp can only advance when a rejected workplan is resubmitted.';
  END IF;

  IF NEW.status = 'rejected' AND (
    NEW.reviewed_at IS NULL
    OR NEW.reviewed_by IS NULL
    OR NEW.reviewed_by IS NOT DISTINCT FROM NEW.created_by
    OR NEW.review_note IS NULL
    OR length(btrim(NEW.review_note)) NOT BETWEEN 3 AND 1000
  ) THEN
    RAISE EXCEPTION 'A workplan rejection requires a reviewer different from its creator and a reason of 3 to 1000 characters.';
  END IF;

  IF NEW.status <> 'rejected' AND (
    NEW.reviewed_at IS NOT NULL
    OR NEW.reviewed_by IS NOT NULL
    OR NEW.review_note IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Review rejection metadata must be cleared when a workplan is not rejected.';
  END IF;

  IF OLD.status = 'rejected' AND NEW.status = 'rejected' AND (
    NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
    OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
    OR NEW.review_note IS DISTINCT FROM OLD.review_note
  ) THEN
    RAISE EXCEPTION 'A rejection decision is immutable; submit a revised workplan for a new review.';
  END IF;

  IF NEW.status IN ('approved','active','completed') AND (
    NEW.approved_at IS NULL
    OR NEW.approved_by IS NULL
    OR NEW.approved_by IS NOT DISTINCT FROM NEW.created_by
  ) THEN
    RAISE EXCEPTION 'A workplan must be approved by a different user than its creator.';
  END IF;

  IF OLD.approved_at IS NOT NULL AND (
    NEW.approved_at IS DISTINCT FROM OLD.approved_at
    OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
  ) THEN
    RAISE EXCEPTION 'Workplan approval metadata is immutable.';
  END IF;

  IF NEW.status IN ('completed','cancelled') AND EXISTS (
    SELECT 1
    FROM v9.field_programs AS program
    WHERE program.organization_id = OLD.organization_id
      AND program.field_key = OLD.field_key
      AND program.workplan_id = OLD.id
      AND program.status NOT IN ('completed','cancelled')
  ) THEN
    RAISE EXCEPTION 'A workplan cannot be closed while linked programs remain open.';
  END IF;

  RETURN NEW;
END;
$$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0039_field_workplan_revision_cycle.sql', 'sha256:v9-field-workplan-revision-cycle-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0040_secretariat_document_generator.sql ====
-- Immutable generated document contents, versioned under the existing Secretariat document register.
-- The register remains the authoritative record for access, status, numbering and audit.

CREATE TABLE IF NOT EXISTS v9.secretariat_document_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES v9.secretariat_documents(id) ON DELETE RESTRICT,
  revision_no integer NOT NULL CHECK (revision_no > 0),
  template_code text NOT NULL
    CHECK (template_code IN ('TPL-SK','TPL-UND','TPL-KEL','TPL-NOT','TPL-LAP','TPL-SPR')),
  content_json jsonb NOT NULL
    CHECK (jsonb_typeof(content_json) = 'object')
    CHECK (jsonb_typeof(content_json->'groups') = 'array')
    CHECK (octet_length(content_json::text) <= 100000),
  content_sha256 char(64) NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, revision_no),
  CHECK (content_json->>'templateCode' = template_code)
);

CREATE INDEX IF NOT EXISTS secretariat_document_generations_latest_idx
  ON v9.secretariat_document_generations (document_id, revision_no DESC);

CREATE OR REPLACE FUNCTION v9.protect_secretariat_document_generation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  document_status text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Generated document revisions are immutable and cannot be updated or deleted.';
  END IF;

  SELECT document.status
  INTO document_status
  FROM v9.secretariat_documents AS document
  WHERE document.id = NEW.document_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Generated document register entry was not found.';
  END IF;

  IF document_status = 'arsip' THEN
    RAISE EXCEPTION 'An archived document cannot receive a generated revision.';
  END IF;

  IF document_status = 'final' THEN
    UPDATE v9.secretariat_documents
    SET status = 'draft',
        finalized_by = NULL,
        finalized_at = NULL,
        updated_at = now()
    WHERE id = NEW.document_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS secretariat_document_generations_guard
  ON v9.secretariat_document_generations;

CREATE TRIGGER secretariat_document_generations_guard
BEFORE INSERT OR UPDATE OR DELETE
ON v9.secretariat_document_generations
FOR EACH ROW
EXECUTE FUNCTION v9.protect_secretariat_document_generation();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0040_secretariat_document_generator.sql', 'sha256:v9-secretariat-document-generator-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0041_secretariat_document_source_links.sql ====
-- Link generated Secretariat documents to their canonical operational source.
ALTER TABLE v9.secretariat_documents
  ADD COLUMN IF NOT EXISTS source_meeting_id uuid NULL
    REFERENCES v9.secretariat_meetings(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS source_minutes_id uuid NULL
    REFERENCES v9.secretariat_minutes(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS source_letter_id uuid NULL
    REFERENCES v9.secretariat_letters(id) ON DELETE RESTRICT;

ALTER TABLE v9.secretariat_documents
  ADD CONSTRAINT secretariat_documents_single_source_check
  CHECK (num_nonnulls(source_meeting_id, source_minutes_id, source_letter_id) <= 1);

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_documents_active_source_meeting_uq
  ON v9.secretariat_documents(source_meeting_id)
  WHERE source_meeting_id IS NOT NULL AND status <> 'arsip';

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_documents_active_source_minutes_uq
  ON v9.secretariat_documents(source_minutes_id)
  WHERE source_minutes_id IS NOT NULL AND status <> 'arsip';

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_documents_active_source_letter_uq
  ON v9.secretariat_documents(source_letter_id)
  WHERE source_letter_id IS NOT NULL AND status <> 'arsip';
-- ==== 0042_secretariat_field_report_sources.sql ====
-- Connect generated activity reports to their canonical field operation records.
ALTER TABLE v9.secretariat_documents
  ADD COLUMN IF NOT EXISTS source_field_activity_id uuid NULL,
  ADD COLUMN IF NOT EXISTS source_field_program_id uuid NULL,
  ADD COLUMN IF NOT EXISTS source_field_key text NULL;

ALTER TABLE v9.secretariat_documents
  DROP CONSTRAINT IF EXISTS secretariat_documents_single_source_check;

ALTER TABLE v9.secretariat_documents
  ADD CONSTRAINT secretariat_documents_single_source_check
  CHECK (
    num_nonnulls(
      source_meeting_id,
      source_minutes_id,
      source_letter_id,
      source_field_activity_id,
      source_field_program_id
    ) <= 1
    AND (
      (source_field_activity_id IS NOT NULL OR source_field_program_id IS NOT NULL)
      = (source_field_key IS NOT NULL)
    )
  );

ALTER TABLE v9.secretariat_documents
  ADD CONSTRAINT secretariat_documents_source_field_activity_fkey
  FOREIGN KEY (source_field_activity_id, organization_id, source_field_key)
  REFERENCES v9.field_activities(id, organization_id, field_key)
  ON DELETE RESTRICT;

ALTER TABLE v9.secretariat_documents
  ADD CONSTRAINT secretariat_documents_source_field_program_fkey
  FOREIGN KEY (source_field_program_id, organization_id, source_field_key)
  REFERENCES v9.field_programs(id, organization_id, field_key)
  ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_documents_active_source_field_activity_uq
  ON v9.secretariat_documents(source_field_activity_id)
  WHERE source_field_activity_id IS NOT NULL AND status <> 'arsip';

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_documents_active_source_field_program_uq
  ON v9.secretariat_documents(source_field_program_id)
  WHERE source_field_program_id IS NOT NULL AND status <> 'arsip';
