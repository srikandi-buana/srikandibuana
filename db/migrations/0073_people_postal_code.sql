-- 0073 — Kode pos pada profil orang.
--
-- Formulir alamat lengkap (dropdown gaya alamat pengiriman) menyimpan alamat
-- terstruktur: province/regency/district/village sudah memakai kolom yang ada;
-- kode pos memerlukan kolom sendiri agar isian tetap dapat disunting ulang.

ALTER TABLE v9.people ADD COLUMN IF NOT EXISTS postal_code text;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0073_people_postal_code.sql', 'sha256:v9-people-postal-code-20261208')
ON CONFLICT (name) DO NOTHING;
