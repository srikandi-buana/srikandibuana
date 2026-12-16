-- Tutup buku per periode yang dilaporkan + laporan dikunci (migrasi 0104).
--
-- Alur pelaporan formal (langkah 23): setelah laporan (LPJ) untuk suatu
-- rentang tanggal disahkan (seluruh kursi menandatangani, 0102), bendahara
-- (izin finance:period:close) menutup buku periode tersebut. Penutupan:
--   1. Berjangkar pada laporan yang DISAHKAN dengan rentang tanggal PERSIS
--      sama ("periode yang dilaporkan" — konsisten dengan keputusan Bab 28:
--      rentang tanggal, bukan finance_periods).
--   2. Mengunci laporan: tidak ada LPJ baru yang boleh dibuat/diubah menjadi
--      Sah untuk rentang yang bukunya sudah ditutup.
--   3. Membekukan jurnal pada rentang tersebut (sudah semua terposting saat
--      penutupan; setelah itu tidak ada perubahan jurnal sama sekali).
--   4. Dapat dibuka kembali dengan alasan (riwayat tetap tersimpan), dan
--      penutupan ulang mencatat baris baru.
--
-- Referensi penutupan: TB-YYYY-NNNNNN (Tutup Buku).

CREATE SEQUENCE IF NOT EXISTS v9.finance_book_closing_reference_seq;

CREATE TABLE IF NOT EXISTS v9.finance_book_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'TB-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.finance_book_closing_reference_seq')::text, 6, '0')
  ),
  ratification_id uuid NOT NULL,
  date_start date NOT NULL,
  date_end date NOT NULL,
  status text NOT NULL DEFAULT 'closed' CHECK (status IN ('closed','reopened')),
  close_note text NOT NULL,
  closed_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  closed_at timestamptz NOT NULL DEFAULT now(),
  reopened_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  reopened_at timestamptz,
  reopen_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (ratification_id, organization_id)
    REFERENCES v9.finance_report_ratifications(id, organization_id) ON DELETE RESTRICT,
  CHECK (reference_no ~ '^TB-[0-9]{4}-[0-9]{6}$'),
  CHECK (date_start <= date_end),
  CHECK (length(btrim(close_note)) BETWEEN 3 AND 1000),
  CHECK (
    (status = 'closed' AND reopened_by IS NULL AND reopened_at IS NULL AND reopen_note IS NULL)
    OR
    (status = 'reopened' AND reopened_by IS NOT NULL AND reopened_at IS NOT NULL
      AND reopen_note IS NOT NULL AND length(btrim(reopen_note)) BETWEEN 3 AND 1000)
  )
);

CREATE INDEX IF NOT EXISTS finance_book_closings_org_dates_idx
  ON v9.finance_book_closings (organization_id, status, date_start, date_end);

CREATE INDEX IF NOT EXISTS finance_book_closings_ratification_idx
  ON v9.finance_book_closings (ratification_id, created_at DESC);

-- Guard penutupan buku: jangkar laporan sah, jurnal lengkap, tanpa tumpang
-- tindih, konten immutable, transisi hanya closed → reopened beralasan.
CREATE OR REPLACE FUNCTION v9.protect_finance_book_closing()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_status text;
  v_start date;
  v_end date;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Book closings are retained for audit; reopen one instead of deleting it.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(
      hashtextextended(NEW.organization_id::text || ':finance-book-closings', 0)
    );

    SELECT ratification.status, ratification.date_start, ratification.date_end
    INTO v_status, v_start, v_end
    FROM v9.finance_report_ratifications AS ratification
    WHERE ratification.id = NEW.ratification_id
      AND ratification.organization_id = NEW.organization_id;
    IF v_status IS NULL THEN
      RAISE EXCEPTION 'A book closing must reference a report of the same organization.';
    END IF;
    IF v_status <> 'ratified' OR v_start <> NEW.date_start OR v_end <> NEW.date_end THEN
      RAISE EXCEPTION 'Closing the books requires a ratified report covering exactly the same period.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM v9.finance_journals AS journal
      WHERE journal.organization_id = NEW.organization_id
        AND journal.journal_date BETWEEN NEW.date_start AND NEW.date_end
        AND journal.status <> 'posted'
    ) THEN
      RAISE EXCEPTION 'All journals in the period must be posted before the books can be closed.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM v9.finance_book_closings AS closing
      WHERE closing.organization_id = NEW.organization_id
        AND closing.status = 'closed'
        AND daterange(closing.date_start, closing.date_end, '[]')
          && daterange(NEW.date_start, NEW.date_end, '[]')
    ) THEN
      RAISE EXCEPTION 'The books are already closed for an overlapping period.';
    END IF;

    IF NEW.status <> 'closed'
      OR NEW.reopened_by IS NOT NULL
      OR NEW.reopened_at IS NOT NULL
      OR NEW.reopen_note IS NOT NULL
    THEN
      RAISE EXCEPTION 'A new book closing must start closed with a recorded reason.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.ratification_id IS DISTINCT FROM OLD.ratification_id
    OR NEW.date_start IS DISTINCT FROM OLD.date_start
    OR NEW.date_end IS DISTINCT FROM OLD.date_end
    OR NEW.close_note IS DISTINCT FROM OLD.close_note
    OR NEW.closed_by IS DISTINCT FROM OLD.closed_by
    OR NEW.closed_at IS DISTINCT FROM OLD.closed_at
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Book closing content is immutable once recorded.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Book closing updates must be an explicit reopen transition.';
  END IF;

  IF OLD.status = 'closed' AND NEW.status = 'reopened' THEN
    IF NEW.reopened_by IS NULL
      OR NEW.reopened_at IS NULL
      OR NEW.reopen_note IS NULL
      OR length(btrim(NEW.reopen_note)) < 3
    THEN
      RAISE EXCEPTION 'Reopening the books requires an authorized actor and a recorded reason.';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid book closing status transition.';
END;
$$;

DROP TRIGGER IF EXISTS finance_book_closings_guard ON v9.finance_book_closings;
CREATE TRIGGER finance_book_closings_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_book_closings
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_book_closing();

-- Penguncian laporan: tidak ada LPJ baru, dan tidak ada LPJ yang berubah
-- menjadi Sah, untuk rentang yang bukunya sudah ditutup.
CREATE OR REPLACE FUNCTION v9.protect_finance_report_ratification_books()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (
      SELECT 1
      FROM v9.finance_book_closings AS closing
      WHERE closing.organization_id = NEW.organization_id
        AND closing.status = 'closed'
        AND daterange(closing.date_start, closing.date_end, '[]')
          && daterange(NEW.date_start, NEW.date_end, '[]')
    ) THEN
      RAISE EXCEPTION 'Reports cannot be created for a period whose books are already closed.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = 'ratified' AND OLD.status IS DISTINCT FROM 'ratified' THEN
    IF EXISTS (
      SELECT 1
      FROM v9.finance_book_closings AS closing
      WHERE closing.organization_id = NEW.organization_id
        AND closing.status = 'closed'
        AND daterange(closing.date_start, closing.date_end, '[]')
          && daterange(NEW.date_start, NEW.date_end, '[]')
    ) THEN
      RAISE EXCEPTION 'A report cannot be ratified for a period whose books are already closed.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_report_ratification_books_guard ON v9.finance_report_ratifications;
CREATE TRIGGER finance_report_ratification_books_guard
BEFORE INSERT OR UPDATE ON v9.finance_report_ratifications
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_report_ratification_books();

-- Pembekuan jurnal: tidak ada jurnal yang boleh berubah di dalam rentang
-- yang bukunya ditutup (alami bila organisasi belum pernah menutup buku).
CREATE OR REPLACE FUNCTION v9.enforce_finance_journal_book_closing()
RETURNS trigger
LANGUAGE plpgsql
AS $$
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

  IF EXISTS (
    SELECT 1
    FROM v9.finance_book_closings AS closing
    WHERE closing.organization_id = target_organization
      AND closing.status = 'closed'
      AND target_date BETWEEN closing.date_start AND closing.date_end
  ) THEN
    RAISE EXCEPTION 'Journals cannot change inside a period whose books are closed.';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journals_book_closing_guard ON v9.finance_journals;
CREATE TRIGGER finance_journals_book_closing_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.enforce_finance_journal_book_closing();

GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_book_closings TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0104_finance_report_book_closing.sql', 'sha256:finance-book-closing-20261130')
ON CONFLICT (name) DO NOTHING;
