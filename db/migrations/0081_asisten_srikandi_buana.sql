-- 0081 — Akun sistem Asisten Srikandi Buana.
-- Asisten penjawab di modul Pesan berjalan LOKAL di aplikasi (tanpa API berbayar).
-- Akun ini hanya identitas pengirim pesan bot: kata sandi sengaja dibuat mustahil
-- sehingga tidak pernah bisa masuk, dan tidak memiliki keanggotaan organisasi
-- sehingga tidak muncul di direktori anggota.

INSERT INTO v9.people (id, full_name, status)
SELECT '7f6d3c2a-9c8e-4b1d-8f0a-2e4b6c8d0a12', 'Asisten Srikandi Buana', 'active'
WHERE NOT EXISTS (
  SELECT 1 FROM v9.people WHERE id = '7f6d3c2a-9c8e-4b1d-8f0a-2e4b6c8d0a12'
);

INSERT INTO v9.user_accounts (
  id, person_id, email, password_hash, status, email_verified_at, must_change_password
)
SELECT
  '9e8b7a6c-5d4e-4f3a-9b1c-8d7e6f5a4b3c',
  '7f6d3c2a-9c8e-4b1d-8f0a-2e4b6c8d0a12',
  'asisten@srikandibuana.internal',
  '!akun-sistem-tidak-dapat-masuk',
  'disabled',
  now(),
  false
WHERE NOT EXISTS (
  SELECT 1 FROM v9.user_accounts WHERE email = 'asisten@srikandibuana.internal'
);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0081_asisten_srikandi_buana.sql', 'sha256:asisten-srikandi-buana-20261130')
ON CONFLICT (name) DO NOTHING;
