-- 0133_document_center_classification.sql
-- Mandat Document Center T1 (docs/v10/DOKUMEN_CENTER_RANCANGAN.md §4 §8; DP #D1 = A
-- disetujui user via "lanjut" 2026-12-24): klasifikasi dokumen Pusat Berkas pada
-- v9.file_assets. ADITIF + idempoten + tanpa DROP.
--
-- Aturan yang dijaga:
--  * Klasifikasi = LABEL, bukan kebijakan akses — akses tetap scope_kind + guard
--    server-side (mandat §B).
--  * Baris lama TIDAK ditebak massal: document_class NULL = "belum terklasifikasi"
--    dan hanya tampil bagi yang memang sudah berhak atas berkas itu.
--  * 'mitra' sah di skema tetapi BELUM dapat dipilih/ditegakkan sampai ruang kerja
--    mitra ditetapkan (DP #D3/#E5) — jangan tampilkan yang tak dapat digunakan.
--  * review_status/publisher_label/document_date = kerangka untuk T3/T5 (NULLable,
--    belum dipakai UI) — satu migrasi aditif, bukan tiga.
--  * Penerapan produksi = prosedur byte-exact dgn izin eksplisit (pola 0132).

ALTER TABLE v9.file_assets
  ADD COLUMN IF NOT EXISTS document_class text,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS publisher_label text,
  ADD COLUMN IF NOT EXISTS document_date date;

DO $$ BEGIN
  ALTER TABLE v9.file_assets
    ADD CONSTRAINT file_assets_document_class_check
    CHECK (document_class IS NULL OR document_class IN ('publik', 'anggota', 'mitra', 'internal'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE v9.file_assets
    ADD CONSTRAINT file_assets_title_length_check
    CHECK (title IS NULL OR length(btrim(title)) BETWEEN 1 AND 200);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE v9.file_assets
    ADD CONSTRAINT file_assets_description_length_check
    CHECK (description IS NULL OR length(btrim(description)) BETWEEN 1 AND 2000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS file_assets_document_class_idx
  ON v9.file_assets (organization_id, document_class)
  WHERE document_class IS NOT NULL;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0133_document_center_classification.sql', 'sha256:document-center-classification-v1')
ON CONFLICT (name) DO NOTHING;
