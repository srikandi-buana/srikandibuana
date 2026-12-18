-- Langkah 35 — disposisi surat sekretariat: tata niaga disposisi surat masuk/keluar.
-- Satu surat dapat didisposisikan ke beberapa pihak (disposition_no per surat),
-- lengkap dengan instruksi, tenggat, dan status tindak lanjut (menunggu →
-- dikerjakan → selesai). Baris disposisi bersifat append-only untuk kolom
-- pembuatannya; status/catatan/penyelesaian dapat diperbarui.

CREATE TABLE IF NOT EXISTS v9.secretariat_letter_dispositions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  letter_id uuid NOT NULL REFERENCES v9.secretariat_letters(id) ON DELETE CASCADE,
  disposition_no integer NOT NULL CHECK (disposition_no > 0),
  assigned_label text NOT NULL,
  instruction text NOT NULL,
  due_date date,
  status text NOT NULL DEFAULT 'menunggu'
    CHECK (status IN ('menunggu', 'dikerjakan', 'selesai')),
  notes text,
  disposed_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  disposed_at timestamptz NOT NULL DEFAULT now(),
  completed_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (letter_id, disposition_no),
  CHECK (length(btrim(assigned_label)) BETWEEN 2 AND 160),
  CHECK (length(btrim(instruction)) BETWEEN 2 AND 4000),
  CHECK (notes IS NULL OR length(btrim(notes)) <= 2000),
  CHECK (
    (status = 'selesai' AND completed_by IS NOT NULL AND completed_at IS NOT NULL)
    OR (status <> 'selesai' AND completed_by IS NULL AND completed_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS secretariat_letter_dispositions_org_letter_idx
  ON v9.secretariat_letter_dispositions (organization_id, letter_id, disposition_no);

CREATE INDEX IF NOT EXISTS secretariat_letter_dispositions_org_open_idx
  ON v9.secretariat_letter_dispositions (organization_id, due_date)
  WHERE status <> 'selesai';

-- Kolom pembuatan disposisi tidak boleh diubah; status/catatan/penyelesaian
-- diperbarui lewat aksi ber-audit. DELETE tetap diizinkan karena koreksi surat
-- (induk) menghapus disposisinya lewat ON DELETE CASCADE.
CREATE OR REPLACE FUNCTION v9.protect_letter_disposition()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.letter_id IS DISTINCT FROM OLD.letter_id
      OR NEW.disposition_no IS DISTINCT FROM OLD.disposition_no
      OR NEW.disposed_by IS DISTINCT FROM OLD.disposed_by
      OR NEW.disposed_at IS DISTINCT FROM OLD.disposed_at THEN
      RAISE EXCEPTION 'letter disposition identity is immutable';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS protect_letter_disposition ON v9.secretariat_letter_dispositions;
CREATE TRIGGER protect_letter_disposition
  BEFORE UPDATE ON v9.secretariat_letter_dispositions
  FOR EACH ROW EXECUTE FUNCTION v9.protect_letter_disposition();

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.secretariat_letter_dispositions TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0106_secretariat_letter_dispositions.sql', 'sha256:secretariat-letter-dispositions-20261230')
ON CONFLICT (name) DO NOTHING;
