-- Alur lampiran bukti transaksi & persetujuan laporan keuangan formal
-- (migrasi 0102). Melengkapi "Kontrol akuntansi": bukti (berkas/tautan)
-- melekat pada jurnal, dan laporan keuangan dapat disahkan formal melalui
-- tanda tangan penandatangan yang DIKONFIGURASI pengurus (Bab 28: aplikasi
-- tidak mengarang siapa penandatangan — kolom konfigurasi diisi pengurus).
--
-- Bagian:
--   1. Lampiran bukti transaksi: v9.finance_journal_evidence — berkas
--      (file_assets) ATAU tautan luar, melekat pada jurnal; beku setelah
--      jurnal terposting (trigger), tanpa UPDATE isi.
--   2. Konfigurasi penandatangan: v9.finance_report_signers — maksimal 3
--      kursi (label peran + akun), keputusan organisasi (Bab 28).
--   3. Pengesahan laporan: v9.finance_report_ratifications (LPJ-YYYY-NNNNNN,
--      snapshot angka laporan yang dibekukan) + v9.finance_report_signatures
--      (tanda tangan per kursi, immutable).

-- ------------------------------------------------------------------
-- 1. Lampiran bukti transaksi pada jurnal
-- ------------------------------------------------------------------

ALTER TABLE v9.file_assets
  ADD CONSTRAINT file_assets_id_organization_id_key UNIQUE (id, organization_id);

CREATE TABLE IF NOT EXISTS v9.finance_journal_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  journal_id uuid NOT NULL,
  file_asset_id uuid,
  external_url text,
  label text NOT NULL,
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (journal_id, organization_id)
    REFERENCES v9.finance_journals(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (file_asset_id, organization_id)
    REFERENCES v9.file_assets(id, organization_id) ON DELETE RESTRICT,
  CHECK ((file_asset_id IS NOT NULL) <> (external_url IS NOT NULL)),
  CHECK (length(btrim(label)) BETWEEN 3 AND 180),
  CHECK (
    external_url IS NULL OR (
      external_url ~ '^https?://[^\s]+$' AND length(btrim(external_url)) <= 500
    )
  )
);

CREATE INDEX IF NOT EXISTS finance_journal_evidence_journal_idx
  ON v9.finance_journal_evidence (organization_id, journal_id, created_at DESC);

CREATE OR REPLACE FUNCTION v9.protect_finance_journal_evidence()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_status text;
  v_count integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Evidence rows are immutable; remove and attach a new one instead.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    SELECT journal.status INTO v_status
    FROM v9.finance_journals AS journal
    WHERE journal.id = OLD.journal_id
      AND journal.organization_id = OLD.organization_id;
    IF v_status = 'posted' THEN
      RAISE EXCEPTION 'Evidence of a posted journal cannot be removed.';
    END IF;
    RETURN OLD;
  END IF;

  SELECT journal.status INTO v_status
  FROM v9.finance_journals AS journal
  WHERE journal.id = NEW.journal_id
    AND journal.organization_id = NEW.organization_id;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Evidence must belong to a journal of the same organization.';
  END IF;
  IF v_status = 'posted' THEN
    RAISE EXCEPTION 'Evidence cannot be attached to a posted journal.';
  END IF;

  SELECT count(*) INTO v_count
  FROM v9.finance_journal_evidence AS evidence
  WHERE evidence.journal_id = NEW.journal_id
    AND evidence.organization_id = NEW.organization_id;
  IF v_count >= 30 THEN
    RAISE EXCEPTION 'A journal may carry at most 30 evidence items.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journal_evidence_guard ON v9.finance_journal_evidence;
CREATE TRIGGER finance_journal_evidence_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_journal_evidence
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_journal_evidence();

-- ------------------------------------------------------------------
-- 2. Konfigurasi penandatangan laporan formal (keputusan Bab 28)
-- ------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS v9.finance_report_signers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
  role_label text NOT NULL,
  signer_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  set_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, position),
  UNIQUE (id, organization_id),
  CHECK (length(btrim(role_label)) BETWEEN 2 AND 80)
);

-- ------------------------------------------------------------------
-- 3. Pengesahan formal laporan keuangan + tanda tangan
-- ------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS v9.finance_report_reference_seq;

CREATE TABLE IF NOT EXISTS v9.finance_report_ratifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'LPJ-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.finance_report_reference_seq')::text, 6, '0')
  ),
  title text NOT NULL,
  date_start date NOT NULL,
  date_end date NOT NULL,
  snapshot jsonb NOT NULL,
  status text NOT NULL DEFAULT 'collecting'
    CHECK (status IN ('collecting','ratified','cancelled')),
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  ratified_at timestamptz,
  cancelled_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  cancelled_at timestamptz,
  cancel_note text,
  UNIQUE (id, organization_id),
  CHECK (reference_no ~ '^LPJ-[0-9]{4}-[0-9]{6}$'),
  CHECK (length(btrim(title)) BETWEEN 3 AND 160),
  CHECK (date_start <= date_end),
  CHECK ((status = 'ratified' AND ratified_at IS NOT NULL) OR status <> 'ratified'),
  CHECK (
    (status = 'cancelled' AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL
      AND cancel_note IS NOT NULL AND length(btrim(cancel_note)) >= 3)
    OR status <> 'cancelled'
  )
);

CREATE INDEX IF NOT EXISTS finance_report_ratifications_org_idx
  ON v9.finance_report_ratifications (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.finance_report_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  ratification_id uuid NOT NULL,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
  role_label text NOT NULL,
  signer_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  signed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (ratification_id, position),
  FOREIGN KEY (ratification_id, organization_id)
    REFERENCES v9.finance_report_ratifications(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(role_label)) BETWEEN 2 AND 80)
);

CREATE INDEX IF NOT EXISTS finance_report_signatures_ratification_idx
  ON v9.finance_report_signatures (ratification_id, position);

-- Isi pengesahan & tanda tangan immutable; tanda tangan hanya saat terkumpul.
CREATE OR REPLACE FUNCTION v9.protect_finance_report_ratification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Report ratifications are retained for audit; cancel one instead of deleting it.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.reference_no IS DISTINCT FROM OLD.reference_no
      OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.date_start IS DISTINCT FROM OLD.date_start
      OR NEW.date_end IS DISTINCT FROM OLD.date_end
      OR NEW.snapshot IS DISTINCT FROM OLD.snapshot
      OR NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Ratification content is immutable once recorded.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF OLD.status = 'collecting' AND NEW.status = 'ratified' THEN
        IF NEW.ratified_at IS NULL THEN
          RAISE EXCEPTION 'Ratification completion requires a timestamp.';
        END IF;
      ELSIF OLD.status = 'collecting' AND NEW.status = 'cancelled' THEN
        IF NEW.cancelled_by IS NULL OR NEW.cancelled_at IS NULL
          OR NEW.cancel_note IS NULL OR length(btrim(NEW.cancel_note)) < 3
        THEN
          RAISE EXCEPTION 'Cancelling a ratification requires an actor and a recorded reason.';
        END IF;
      ELSE
        RAISE EXCEPTION 'Invalid ratification status transition.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_report_ratification_guard ON v9.finance_report_ratifications;
CREATE TRIGGER finance_report_ratification_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_report_ratifications
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_report_ratification();

CREATE OR REPLACE FUNCTION v9.protect_finance_report_signature()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_status text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Signatures are permanent once recorded.';
  END IF;

  SELECT ratification.status INTO v_status
  FROM v9.finance_report_ratifications AS ratification
  WHERE ratification.id = NEW.ratification_id
    AND ratification.organization_id = NEW.organization_id;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'A signature must belong to a ratification of the same organization.';
  END IF;
  IF v_status <> 'collecting' THEN
    RAISE EXCEPTION 'Signatures can only be collected while the ratification is open.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_report_signature_guard ON v9.finance_report_signatures;
CREATE TRIGGER finance_report_signature_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_report_signatures
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_report_signature();

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0102_finance_evidence_and_report_ratification.sql','sha256:finance-evidence-report-ratification-20261230')
ON CONFLICT (name) DO NOTHING;
