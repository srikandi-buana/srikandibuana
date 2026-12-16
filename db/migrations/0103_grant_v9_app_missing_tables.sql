-- Perbaikan hak akses v9_app yang terlewat (migrasi 0103).
--
-- Audit produksi menemukan 6 tabel fitur (0101 komitmen & revisi anggaran,
-- 0102 bukti jurnal & pengesahan laporan) tidak memiliki GRANT untuk role
-- aplikasi v9_app — aksi server berakhir "permission denied". Migrasi ini:
--   1. Memberikan hak SELECT/INSERT/UPDATE (dan DELETE yang diperlukan guard)
--      pada tabel yang terlewat.
--   2. Memasang ALTER DEFAULT PRIVILEGES untuk skema v9 (pola 0065/0067)
--      agar tabel baru di masa depan otomatis tercakup — mencegah pengulangan
--      kelas kegagalan ini.

GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_budget_commitments TO v9_app;
GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_budget_revisions TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE v9.finance_journal_evidence TO v9_app;
GRANT SELECT, INSERT, UPDATE ON TABLE v9.finance_report_ratifications TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE v9.finance_report_signers TO v9_app;
GRANT SELECT, INSERT ON TABLE v9.finance_report_signatures TO v9_app;
GRANT SELECT ON TABLE v9.schema_migrations TO v9_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA v9
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0103_grant_v9_app_missing_tables.sql', 'sha256:grant-v9-app-missing-tables-20261130')
ON CONFLICT (name) DO NOTHING;
