-- Jurnal penutup tahunan (migrasi 0100) — terpisah dari penguncian periode (0034).
--
-- Paradigma: pada akhir tahun buku, saldo seluruh akun pendapatan & beban
-- ditutup ke akun ekuitas Saldo Dana Operasional (3-1100) melalui SATU jurnal
-- penutup bersumber 'closing' (referensi 'TUTUP-YYYY', tanggal 31 Desember
-- tahun bersangkutan). Jurnal penutup mengikuti alur persetujuan formal yang
-- sama dengan jurnal lain (draft → submitted → approved → posted; penyetuju ≠
-- pembuat, guard 0017) — persetujuan itulah pengesahan laporan tahunan.
--
-- Urutan operasi yang dipaksakan sistem:
--   1. Seluruh jurnal biasa tahun itu harus sudah terposting (guard 0034
--      mensyaratkan hal yang sama untuk menutup periode).
--   2. Jurnal penutup dibuat & diposting saat tanggal 31-Des masih berada di
--      periode terbuka (guard baris 0034 berlaku alami; bila seluruh periode
--      sudah terkunci, buka kembali periode tutup-tahun, posting jurnal
--      penutup, lalu tutup kembali).
--   3. Setelah jurnal penutup terposting, periode terakhir ditutup untuk
--      mengunci saldo awal periode baru (fitur terpisah 0034).
--
-- Perubahan skema:
--   a. Tambah 'closing' pada CHECK source_type v9.finance_journals.
--   b. Indeks unik parsial: satu jurnal penutup per organisasi per tahun.
--   c. Guard konvensi: jurnal 'closing' wajib 'TUTUP-YYYY' + tanggal 31-Des.
--   d. Trigger pemelihara totals: AFTER INSERT/UPDATE/DELETE pada baris jurnal
--      selalu menghitung ulang total_debit/total_credit induknya. Perbaikan
--      bug pra-ada: rantai CTE "insert jurnal → update totals dalam satu
--      statement" tidak dapat bekerja (Postgres: CTE modifikasi data memakai
--      satu snapshot dan tidak saling melihat), sehingga jurnal yang dibuat
--      lewat aksi berakhir bertotal 0.

ALTER TABLE v9.finance_journals
  DROP CONSTRAINT IF EXISTS finance_journals_source_type_check;
ALTER TABLE v9.finance_journals
  ADD CONSTRAINT finance_journals_source_type_check
  CHECK (source_type IN ('manual','cash','bank','contribution','grant','purchase','sale','adjustment','reversal','closing'));

CREATE UNIQUE INDEX IF NOT EXISTS finance_journals_org_closing_ref_idx
  ON v9.finance_journals (organization_id, source_reference)
  WHERE source_type = 'closing';

CREATE OR REPLACE FUNCTION v9.protect_finance_closing_journal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  tahun int;
BEGIN
  IF NEW.source_type IS DISTINCT FROM 'closing' THEN
    RETURN NEW;
  END IF;

  IF NEW.source_reference IS NULL
    OR NEW.source_reference !~ '^TUTUP-[0-9]{4}$'
  THEN
    RAISE EXCEPTION 'Closing journals must use the TUTUP-YYYY source reference.';
  END IF;

  tahun := substring(NEW.source_reference FROM 7)::int;
  IF NEW.journal_date IS DISTINCT FROM make_date(tahun, 12, 31) THEN
    RAISE EXCEPTION 'A closing journal must be dated 31 December of its fiscal year.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_closing_journal_guard ON v9.finance_journals;
CREATE TRIGGER finance_closing_journal_guard
BEFORE INSERT OR UPDATE ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_closing_journal();

CREATE OR REPLACE FUNCTION v9.sync_finance_journal_totals()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_journal uuid;
  v_org uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_journal := OLD.journal_id;
    v_org := OLD.organization_id;
  ELSE
    v_journal := NEW.journal_id;
    v_org := NEW.organization_id;
  END IF;

  UPDATE v9.finance_journals AS journal
  SET total_debit = COALESCE((
        SELECT sum(line.debit)::numeric(18,2)
        FROM v9.finance_journal_lines AS line
        WHERE line.journal_id = v_journal
          AND line.organization_id = v_org
      ), 0),
    total_credit = COALESCE((
        SELECT sum(line.credit)::numeric(18,2)
        FROM v9.finance_journal_lines AS line
        WHERE line.journal_id = v_journal
          AND line.organization_id = v_org
      ), 0),
    updated_at = now()
  WHERE journal.id = v_journal
    AND journal.organization_id = v_org;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journal_lines_totals_sync ON v9.finance_journal_lines;
CREATE TRIGGER finance_journal_lines_totals_sync
AFTER INSERT OR UPDATE OR DELETE ON v9.finance_journal_lines
FOR EACH ROW EXECUTE FUNCTION v9.sync_finance_journal_totals();

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0100_finance_year_end_closing.sql','sha256:finance-year-end-closing-20261216')
ON CONFLICT (name) DO NOTHING;
