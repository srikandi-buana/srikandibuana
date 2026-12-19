-- 0114_document_ocr_runs.sql — OCR dokumen KTP/Akta (langkah 44).
--
-- Setiap ekstraksi OCR tercatat apa adanya beserta status yang jujur
-- (sent | unavailable | failed) — bila AI tidak membaca suatu kolom, kolom
-- itu tersimpan null, TIDAK PERNAH ditebak. Hasil ekstraksi (fields jsonb)
-- adalah bahan tinjauan petugas; `person_id` terisi setelah petugas
-- meninjau dan menyimpannya sebagai data orang (v9.people).

CREATE TABLE IF NOT EXISTS v9.document_ocr_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  document_kind text NOT NULL CHECK (document_kind IN ('ktp', 'akta')),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 200),
  mime_type text NOT NULL CHECK (char_length(mime_type) BETWEEN 1 AND 100),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  person_id uuid REFERENCES v9.people (id) ON DELETE SET NULL,
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL CHECK (status IN ('sent', 'unavailable', 'failed')),
  detail text CHECK (char_length(detail) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS document_ocr_runs_org_idx
  ON v9.document_ocr_runs (organization_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON v9.document_ocr_runs TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0114_document_ocr_runs.sql', 'sha256:document-ocr-runs-20261230')
ON CONFLICT (name) DO NOTHING;
