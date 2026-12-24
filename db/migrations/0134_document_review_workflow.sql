-- 0134_document_review_workflow.sql
-- Mandat Document Center T3 (rancangan §5 §7; mandat §E: "dokumen publik TIDAK
-- langsung terbit hanya karena diunggah"; aturan mengikat: pencipta≠pemverifikasi).
--
-- Status review HANYA berlaku bagi berkas document_class='publik':
--   menunggu → disetujui → terbit   |   menunggu/disetujui → ditolak
-- 'terbit' = status SIAP untuk kanal publik; render publik dari file_assets
-- BELUM ADA sampai T8/#E8 — status ini tidak dengan sendirinya membuka akses.
--
-- ADITIF + idempoten + tanpa DROP + tanpa backfill: baris lama tetap
-- review_status NULL (= tidak dalam alur; aturan akses lama tidak berubah).
-- Penerapan produksi = prosedur byte-exact dgn izin eksplisit (pola 0132/0133).

ALTER TABLE v9.file_assets
  ADD COLUMN IF NOT EXISTS review_status text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_note text,
  ADD COLUMN IF NOT EXISTS published_at timestamptz;

DO $$ BEGIN
  ALTER TABLE v9.file_assets
    ADD CONSTRAINT file_assets_review_status_check
    CHECK (review_status IS NULL OR review_status IN ('menunggu', 'disetujui', 'ditolak', 'terbit'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE v9.file_assets
    ADD CONSTRAINT file_assets_review_note_length_check
    CHECK (review_note IS NULL OR length(btrim(review_note)) BETWEEN 1 AND 1000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS file_assets_review_queue_idx
  ON v9.file_assets (organization_id, review_status)
  WHERE review_status IS NOT NULL;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0134_document_review_workflow.sql', 'sha256:document-review-workflow-v1')
ON CONFLICT (name) DO NOTHING;
