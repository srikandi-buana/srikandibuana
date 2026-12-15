-- Status personal (baris singkat seperti "Tentang" pada aplikasi pesan) dan
-- kendali privasi per bagian profil — kolom preferensi milik orang per-orang.
ALTER TABLE v9.person_profiles
  ADD COLUMN IF NOT EXISTS status_personal text NOT NULL DEFAULT ''
    CHECK (char_length(status_personal) <= 160),
  ADD COLUMN IF NOT EXISTS tampilkan_aktivitas boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tampilkan_ringkasan boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tampilkan_minat boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tampilkan_pendidikan boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tampilkan_pengalaman boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS tampilkan_keterampilan boolean NOT NULL DEFAULT true;

INSERT INTO v9.schema_migrations(name,checksum)
VALUES ('0083_profil_status_dan_privasi.sql','sha256:v9-profil-status-privasi-20261211')
ON CONFLICT (name) DO NOTHING;
