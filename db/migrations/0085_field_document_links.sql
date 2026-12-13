-- Relasi dokumen bidang — tabel tautan eksplisit antara dokumen Sekretariat
-- dan bidang. Kontrak "Pemisahan akses" di seksi Dokumen & Bukti melarang
-- daftar derivasi teks: berbagi dokumen ke sebuah bidang hanya terjadi lewat
-- relasi izin yang eksplisit, yaitu baris tabel ini. Satu dokumen boleh
-- ditautkan ke beberapa bidang; setiap tautan dicatat tersendiri beserta
-- audit pembuatan dan penghapusannya.
CREATE TABLE IF NOT EXISTS v9.field_document_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  field_key text NOT NULL,
  document_id uuid NOT NULL REFERENCES v9.secretariat_documents(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_document_links_field_document_uq
    UNIQUE (organization_id, field_key, document_id),
  CONSTRAINT field_document_links_note_len
    CHECK (char_length(note) <= 500)
);

CREATE INDEX IF NOT EXISTS field_document_links_document_idx
  ON v9.field_document_links (document_id, organization_id);

CREATE INDEX IF NOT EXISTS field_document_links_field_idx
  ON v9.field_document_links (organization_id, field_key, created_at DESC);

GRANT SELECT, INSERT, DELETE ON v9.field_document_links TO v9_app;

INSERT INTO v9.schema_migrations(name,checksum)
VALUES ('0085_field_document_links.sql','sha256:field-document-links-v1')
ON CONFLICT (name) DO NOTHING;
