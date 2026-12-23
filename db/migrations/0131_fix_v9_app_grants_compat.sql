-- 0131_fix_v9_app_grants_compat.sql — perbaikan hak peran v9_app (V10 deploy produksi).
--
-- Latar (bukti deploy 2026-12, laporan di docs/operasi/RENCANA-DEPLOY-PRODUKSI.md):
--   Pernyataan `GRANT ... TO v9_app` di dalam 0122-0130 dieksekusi oleh peran
--   v9_app itu sendiri (jalur migrator memakai V9_DATABASE_URL = v9_app).
--   PostgreSQL mencatat GRANT dari owner kepada dirinya sendiri sebagai NO-OP
--   (owner sudah memegang hak implisit), sehingga setelah kepemilikan objek
--   dinormalkan ke postgres, v9_app TIDAK punya hak eksplisit pada objek baru
--   (view komunitas.*, pesan.*, tabel v9.forum_*, v9.community_*, v9.messages_*).
--   Akibat nyata: halaman /komunitas 500 (juga SEBELUM migrasi — objek v9 lama
--   seperti v9.community_announcements juga tidak ber-grant). Uji PGlite tidak
--   menangkap ini karena dijalankan sebagai postgres (bukan v9_app).
--
-- Perbaikan: GRANT DML eksplisit untuk v9_app pada seluruh tabel/view/sequence
--   di skema v9, komunitas, pesan — dijalankan sebagai peran admin (postgres),
--   BUKAN sebagai v9_app. Idempoten; aman dijalankan ulang.
--
-- Aturan untuk migrasi berikutnya: GRANT yang menunjuk v9_app WAJIB dieksekusi
--   oleh peran selain v9_app (lihat docs/DEPLOY-SUPABASE-VERCEL.md).

GRANT USAGE ON SCHEMA v9, komunitas, pesan TO v9_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA v9 TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA komunitas TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA pesan TO v9_app;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA v9 TO v9_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA komunitas TO v9_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA pesan TO v9_app;

-- Default privilege agar objek baru di masa depan langsung dapat diakses v9_app
-- (pelengkap; migrasi tetap wajib memberi GRANT eksplisit sendiri).
ALTER DEFAULT PRIVILEGES IN SCHEMA v9 GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO v9_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA komunitas GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO v9_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA pesan GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO v9_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA v9 GRANT USAGE, SELECT ON SEQUENCES TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0131_fix_v9_app_grants_compat.sql', 'sha256:fix-v9-app-grants-compat-20261201')
ON CONFLICT (name) DO NOTHING;
