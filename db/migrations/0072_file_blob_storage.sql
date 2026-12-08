-- 0072 — Penyimpanan berkas basis data (fallback tanpa Cloudinary).
--
-- Lingkungan tidak selalu memiliki kredensial CLOUDINARY_*; sebelumnya setiap
-- unggahan gagal sehingga foto profil tidak pernah berubah di produksi. Sejak
-- migrasi ini, ketika Cloudinary tidak dikonfigurasi, isi berkas disimpan di
-- v9.file_blobs dan disajikan kembali dari basis data oleh /api/files/[id].
-- Baris yang tersimpan di Cloudinary tetap memakai kolom cloudinary_* seperti
-- biasa; kolom tersebut dilonggarkan menjadi NULLABLE untuk penyimpanan lokal.

ALTER TABLE v9.file_assets
  ALTER COLUMN cloudinary_asset_id DROP NOT NULL,
  ALTER COLUMN cloudinary_public_id DROP NOT NULL,
  ALTER COLUMN cloudinary_resource_type DROP NOT NULL,
  ALTER COLUMN cloudinary_delivery_type DROP NOT NULL,
  ALTER COLUMN cloudinary_version DROP NOT NULL;

CREATE TABLE IF NOT EXISTS v9.file_blobs (
  asset_id uuid PRIMARY KEY REFERENCES v9.file_assets(id) ON DELETE CASCADE,
  content bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON v9.file_blobs TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0072_file_blob_storage.sql', 'sha256:v9-file-blob-storage-20261130')
ON CONFLICT (name) DO NOTHING;
