-- Anggaran yang disahkan, komitmen belanja, dan dimensi program/sumber dana
-- pada jurnal (migrasi 0101). Melengkapi 0025/0026 (perencanaan anggaran +
-- persetujuan formal) dan 0086 (pemetaan baris anggaran ke program bidang).
--
-- Bagian:
--   1. Dimensi pada jurnal: finance_journals.program_id → v9.field_programs
--      dan finance_journals.funding_source (teks, pola sama dengan
--      finance_budgets.funding_source) — tagging program & sumber dana.
--   2. Guard tautan anggaran: jurnal hanya boleh menautkan anggaran yang
--      sudah disahkan (status 'approved').
--   3. Komitmen belanja: v9.finance_budget_commitments — pengikatan dana
--      per baris anggaran (open → settled/released). Ketersediaan baris
--      = rencana − realisasi (jurnal terposting) − komitmen terbuka,
--      dijaga trigger saat komitmen dibuat.
--   4. Riwayat perubahan anggaran: v9.finance_budget_revisions — snapshot
--      append-only (header + baris) setiap perubahan, sebagai riwayat revisi.
--   5. Perpanjangan guard tutup anggaran (0026): anggaran dengan komitmen
--      terbuka tidak dapat ditutup.

-- ------------------------------------------------------------------
-- 1. Dimensi program & sumber dana pada jurnal
-- ------------------------------------------------------------------

ALTER TABLE v9.field_programs
  ADD CONSTRAINT field_programs_id_organization_id_key UNIQUE (id, organization_id);

ALTER TABLE v9.finance_journals
  ADD COLUMN IF NOT EXISTS program_id uuid;

ALTER TABLE v9.finance_journals
  ADD COLUMN IF NOT EXISTS funding_source text;

ALTER TABLE v9.finance_journals
  ADD CONSTRAINT finance_journals_program_id_organization_id_fkey
  FOREIGN KEY (program_id, organization_id)
  REFERENCES v9.field_programs (id, organization_id);

ALTER TABLE v9.finance_journals
  ADD CONSTRAINT finance_journals_funding_source_check
  CHECK (funding_source IS NULL OR length(btrim(funding_source)) <= 160);

-- ------------------------------------------------------------------
-- 2. Jurnal hanya boleh menautkan anggaran yang disahkan
-- ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION v9.validate_finance_journal_budget_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.budget_id IS NOT NULL
    AND (TG_OP = 'INSERT' OR NEW.budget_id IS DISTINCT FROM OLD.budget_id)
  THEN
    IF NOT EXISTS (
      SELECT 1
      FROM v9.finance_budgets AS budget
      WHERE budget.id = NEW.budget_id
        AND budget.organization_id = NEW.organization_id
        AND budget.status = 'approved'
    ) THEN
      RAISE EXCEPTION 'Journals may only link to an approved finance budget.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journal_budget_link_guard ON v9.finance_journals;
CREATE TRIGGER finance_journal_budget_link_guard
BEFORE INSERT OR UPDATE ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.validate_finance_journal_budget_link();

-- ------------------------------------------------------------------
-- 3. Komitmen belanja per baris anggaran
-- ------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS v9.finance_budget_commitment_reference_seq;

CREATE TABLE IF NOT EXISTS v9.finance_budget_commitments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  budget_id uuid NOT NULL,
  budget_line_id uuid NOT NULL,
  account_id uuid NOT NULL,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'KMT-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.finance_budget_commitment_reference_seq')::text, 6, '0')
  ),
  description text NOT NULL,
  amount numeric(18,2) NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','settled','released')),
  settled_journal_id uuid,
  settled_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  settled_at timestamptz,
  released_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  released_at timestamptz,
  release_note text,
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (budget_id, organization_id)
    REFERENCES v9.finance_budgets(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (budget_line_id, organization_id)
    REFERENCES v9.finance_budget_lines(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (account_id, organization_id)
    REFERENCES v9.finance_accounts(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (settled_journal_id, organization_id)
    REFERENCES v9.finance_journals(id, organization_id) ON DELETE RESTRICT,
  CHECK (reference_no ~ '^KMT-[0-9]{4}-[0-9]{6}$'),
  CHECK (length(btrim(description)) BETWEEN 3 AND 180),
  CHECK (amount > 0),
  CHECK (release_note IS NULL OR length(btrim(release_note)) >= 3),
  CHECK (
    (status = 'settled' AND settled_journal_id IS NOT NULL AND settled_by IS NOT NULL AND settled_at IS NOT NULL
      AND released_by IS NULL AND released_at IS NULL AND release_note IS NULL)
    OR status <> 'settled'
  ),
  CHECK (
    (status = 'released' AND released_by IS NOT NULL AND released_at IS NOT NULL
      AND length(btrim(release_note)) >= 3
      AND settled_journal_id IS NULL AND settled_by IS NULL AND settled_at IS NULL)
    OR status <> 'released'
  ),
  CHECK (
    (status = 'open' AND settled_journal_id IS NULL AND settled_by IS NULL AND settled_at IS NULL
      AND released_by IS NULL AND released_at IS NULL AND release_note IS NULL)
    OR status <> 'open'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS finance_budget_commitments_org_ref_key
  ON v9.finance_budget_commitments (organization_id, reference_no);

CREATE INDEX IF NOT EXISTS finance_budget_commitments_budget_line_idx
  ON v9.finance_budget_commitments (organization_id, budget_line_id, status);

CREATE INDEX IF NOT EXISTS finance_budget_commitments_org_status_idx
  ON v9.finance_budget_commitments (organization_id, status, created_at DESC);

CREATE OR REPLACE FUNCTION v9.protect_finance_budget_commitment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_journal_budget uuid;
  v_journal_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Budget commitments are retained for audit; release a commitment instead of deleting it.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.budget_id IS DISTINCT FROM OLD.budget_id
      OR NEW.budget_line_id IS DISTINCT FROM OLD.budget_line_id
      OR NEW.account_id IS DISTINCT FROM OLD.account_id
      OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.amount IS DISTINCT FROM OLD.amount
      OR NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Commitment content is immutable; release the commitment and create a new one.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF OLD.status = 'open' AND NEW.status = 'settled' THEN
        IF NEW.settled_journal_id IS NULL OR NEW.settled_by IS NULL OR NEW.settled_at IS NULL THEN
          RAISE EXCEPTION 'Settling a commitment requires the posted journal, an actor, and a timestamp.';
        END IF;
        SELECT journal.budget_id, journal.status
          INTO v_journal_budget, v_journal_status
        FROM v9.finance_journals AS journal
        WHERE journal.id = NEW.settled_journal_id
          AND journal.organization_id = NEW.organization_id;
        IF v_journal_budget IS DISTINCT FROM NEW.budget_id THEN
          RAISE EXCEPTION 'The settling journal must be linked to the same budget.';
        END IF;
        IF v_journal_status IS DISTINCT FROM 'posted' THEN
          RAISE EXCEPTION 'Only a posted journal may settle a commitment.';
        END IF;
      ELSIF OLD.status = 'open' AND NEW.status = 'released' THEN
        IF NEW.released_by IS NULL OR NEW.released_at IS NULL
          OR NEW.release_note IS NULL OR length(btrim(NEW.release_note)) < 3
        THEN
          RAISE EXCEPTION 'Releasing a commitment requires an actor and a recorded reason.';
        END IF;
      ELSE
        RAISE EXCEPTION 'Invalid commitment status transition.';
      END IF;
    ELSIF NEW.status = 'open'
      AND (NEW.settled_journal_id IS NOT NULL OR NEW.settled_by IS NOT NULL OR NEW.settled_at IS NOT NULL
        OR NEW.released_by IS NOT NULL OR NEW.released_at IS NOT NULL OR NEW.release_note IS NOT NULL)
    THEN
      RAISE EXCEPTION 'An open commitment cannot carry settlement or release metadata.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_budget_commitment_guard ON v9.finance_budget_commitments;
CREATE TRIGGER finance_budget_commitment_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_budget_commitments
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_budget_commitment();

-- Ketersediaan baris: rencana − realisasi terposting − komitmen terbuka.
CREATE OR REPLACE FUNCTION v9.check_finance_budget_commitment_availability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_planned numeric(18,2);
  v_actual numeric(18,2);
  v_committed numeric(18,2);
BEGIN
  IF NEW.status <> 'open' THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM v9.finance_budgets AS budget
    WHERE budget.id = NEW.budget_id
      AND budget.organization_id = NEW.organization_id
      AND budget.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'Budget commitments require an approved finance budget.';
  END IF;

  SELECT line.planned_amount INTO v_planned
  FROM v9.finance_budget_lines AS line
  WHERE line.id = NEW.budget_line_id
    AND line.organization_id = NEW.organization_id
    AND line.budget_id = NEW.budget_id
    AND line.account_id = NEW.account_id;
  IF v_planned IS NULL THEN
    RAISE EXCEPTION 'A commitment must reference a planned line of its own budget and account.';
  END IF;

  SELECT COALESCE(sum(line.debit - line.credit), 0) INTO v_actual
  FROM v9.finance_journal_lines AS line
  INNER JOIN v9.finance_journals AS journal
    ON journal.id = line.journal_id
    AND journal.organization_id = line.organization_id
  WHERE journal.budget_id = NEW.budget_id
    AND journal.organization_id = NEW.organization_id
    AND journal.status = 'posted'
    AND line.account_id = NEW.account_id;

  SELECT COALESCE(sum(commitment.amount), 0) INTO v_committed
  FROM v9.finance_budget_commitments AS commitment
  WHERE commitment.budget_line_id = NEW.budget_line_id
    AND commitment.organization_id = NEW.organization_id
    AND commitment.status = 'open'
    AND commitment.id IS DISTINCT FROM NEW.id;

  IF v_planned < v_actual + v_committed + NEW.amount THEN
    RAISE EXCEPTION 'Commitment exceeds the available amount of the budget line.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_budget_commitment_availability ON v9.finance_budget_commitments;
CREATE TRIGGER finance_budget_commitment_availability
BEFORE INSERT OR UPDATE ON v9.finance_budget_commitments
FOR EACH ROW EXECUTE FUNCTION v9.check_finance_budget_commitment_availability();

-- ------------------------------------------------------------------
-- 4. Riwayat perubahan anggaran (append-only)
-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS v9.finance_budget_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  budget_id uuid NOT NULL,
  revision_no integer NOT NULL,
  change_kind text NOT NULL
    CHECK (change_kind IN ('created','updated','lines_changed','submitted','approved','rejected','closed')),
  snapshot jsonb NOT NULL,
  changed_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (budget_id, revision_no),
  FOREIGN KEY (budget_id, organization_id)
    REFERENCES v9.finance_budgets(id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS finance_budget_revisions_budget_idx
  ON v9.finance_budget_revisions (budget_id, revision_no DESC);

CREATE OR REPLACE FUNCTION v9.record_finance_budget_revision()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_budget uuid;
  v_org uuid;
  v_kind text;
  v_actor uuid;
  v_snapshot jsonb;
  v_next integer;
BEGIN
  IF TG_TABLE_NAME = 'finance_budgets' THEN
    v_budget := NEW.id;
    v_org := NEW.organization_id;
    v_actor := COALESCE(NEW.approved_by, NEW.rejected_by, NEW.closed_by, NEW.submitted_by, NEW.created_by);
    IF TG_OP = 'INSERT' THEN
      v_kind := 'created';
    ELSIF NEW.status IS DISTINCT FROM OLD.status
      AND NEW.status IN ('submitted','approved','rejected','closed')
    THEN
      v_kind := NEW.status;
    ELSE
      v_kind := 'updated';
    END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN
      v_budget := OLD.budget_id;
      v_org := OLD.organization_id;
    ELSE
      v_budget := NEW.budget_id;
      v_org := NEW.organization_id;
    END IF;
    v_kind := 'lines_changed';
    SELECT header.created_by INTO v_actor
    FROM v9.finance_budgets AS header
    WHERE header.id = v_budget;
  END IF;

  v_snapshot := jsonb_build_object(
    'budget', (
      SELECT to_jsonb(header)
      FROM v9.finance_budgets AS header
      WHERE header.id = v_budget
    ),
    'lines', (
      SELECT COALESCE(jsonb_agg(to_jsonb(line) ORDER BY line.line_number), '[]'::jsonb)
      FROM v9.finance_budget_lines AS line
      WHERE line.budget_id = v_budget
    )
  );

  SELECT COALESCE(max(revision.revision_no), 0) + 1 INTO v_next
  FROM v9.finance_budget_revisions AS revision
  WHERE revision.budget_id = v_budget;

  INSERT INTO v9.finance_budget_revisions (
    organization_id, budget_id, revision_no, change_kind, snapshot, changed_by
  ) VALUES (v_org, v_budget, v_next, v_kind, v_snapshot, v_actor);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_budget_revision_header ON v9.finance_budgets;
CREATE TRIGGER finance_budget_revision_header
AFTER INSERT OR UPDATE ON v9.finance_budgets
FOR EACH ROW EXECUTE FUNCTION v9.record_finance_budget_revision();

DROP TRIGGER IF EXISTS finance_budget_revision_lines ON v9.finance_budget_lines;
CREATE TRIGGER finance_budget_revision_lines
AFTER INSERT OR UPDATE OR DELETE ON v9.finance_budget_lines
FOR EACH ROW EXECUTE FUNCTION v9.record_finance_budget_revision();

CREATE OR REPLACE FUNCTION v9.protect_finance_budget_revision()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Budget revisions are append-only history and cannot be changed.';
END;
$$;

DROP TRIGGER IF EXISTS finance_budget_revision_guard ON v9.finance_budget_revisions;
CREATE TRIGGER finance_budget_revision_guard
BEFORE UPDATE OR DELETE ON v9.finance_budget_revisions
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_budget_revision();

-- ------------------------------------------------------------------
-- 5. Tutup anggaran: tolak bila masih ada komitmen terbuka (perpanjangan 0026)
-- ------------------------------------------------------------------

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

  IF NEW.status = 'closed' AND NEW.status IS DISTINCT FROM OLD.status
    AND EXISTS (
      SELECT 1
      FROM v9.finance_budget_commitments AS commitment
      WHERE commitment.organization_id = NEW.organization_id
        AND commitment.budget_id = NEW.id
        AND commitment.status = 'open'
    ) THEN
    RAISE EXCEPTION 'A budget with open spending commitments cannot be closed.';
  END IF;

  RETURN NEW;
END;
$finance_budget_header$;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0101_finance_budget_commitments_dimensions.sql','sha256:finance-budget-commitments-dimensions-20261230')
ON CONFLICT (name) DO NOTHING;
