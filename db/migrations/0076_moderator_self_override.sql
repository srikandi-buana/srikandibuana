-- 0076 — Pengecualian swa-moderasi untuk peran Pendiri (super_admin).
--
-- Keputusan pengguna 2026-12-09: role Pendiri dapat memoderasi (termasuk
-- menghapus) kontennya sendiri lewat panel moderasi. Moderator biasa tetap
-- dilarang memoderasi konten miliknya sendiri — jaminan moderasi migrasi 0069
-- tidak diubah; hanya fungsi penjaga yang diganti dengan versi yang
-- menghormati pengecualian peran super_admin (penugasan aktif di
-- v9.role_assignments, kunci 'super_admin' dari migrasi 0055).

CREATE OR REPLACE FUNCTION v9.komunitas_topik_guard()
RETURNS trigger AS $$
BEGIN
  IF NEW.dimoderasi_oleh IS NOT NULL AND NEW.dimoderasi_oleh = NEW.penulis_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM v9.role_assignments AS ra
      WHERE ra.user_id = NEW.dimoderasi_oleh
        AND ra.role_key = 'super_admin'
        AND ra.is_active = true
    ) THEN
      RAISE EXCEPTION 'Moderator may not moderate their own community topic';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION v9.komunitas_balasan_guard()
RETURNS trigger AS $$
BEGIN
  IF NEW.dimoderasi_oleh IS NOT NULL AND NEW.dimoderasi_oleh = NEW.penulis_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM v9.role_assignments AS ra
      WHERE ra.user_id = NEW.dimoderasi_oleh
        AND ra.role_key = 'super_admin'
        AND ra.is_active = true
    ) THEN
      RAISE EXCEPTION 'Moderator may not moderate their own community reply';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0076_moderator_self_override.sql', 'sha256:komunitas-moderator-self-override-20261209')
ON CONFLICT (name) DO NOTHING;
