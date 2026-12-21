-- 0065 — Perbaikan hak sekuens pendaftaran (akar gangguan "Terjadi gangguan
-- saat menyimpan" pada pendaftaran Kontributor/Mitra).
--
-- nextval() memerlukan hak USAGE pada sekuens. Migrasi 0063 keliru memberi
-- GRANT SELECT, UPDATE kepada v9_app untuk dua sekuens pendaftaran, sehingga
-- INSERT v9.community_interests / v9.stakeholder_interests yang
-- memakai nilai default nextval() ditolak database ("permission denied for
-- sequence ..."). Samakan haknya dengan sekuens referensi lain di schema v9.

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA v9 TO v9_app;

-- Cegah kejadian serupa pada sekuens yang dibuat migrasi berikutnya.
ALTER DEFAULT PRIVILEGES IN SCHEMA v9 GRANT USAGE, SELECT ON SEQUENCES TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0065_grant_reference_sequence_usage.sql', 'sha256:v9-grant-reference-sequence-usage-20261207')
ON CONFLICT (name) DO NOTHING;
