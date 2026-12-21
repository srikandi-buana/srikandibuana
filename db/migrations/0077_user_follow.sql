-- 0077 — Ikuti pengguna (relasi sosial antaranggota Daftar Anggota).
--
-- Keputusan pengguna 2026-12-09: halaman Daftar Anggota menyediakan Follow
-- (mengikuti pengguna) yang terpisah dari "Bergabung" (keanggotaan) dan dari
-- ikut komunitas (komunitas.ikuti). Satu akun, satu identitas — relasi
-- mengikuti/mengikut murni sosial dan tidak mengubah status keanggotaan.

CREATE TABLE IF NOT EXISTS komunitas.ikuti_pengguna (
  pengikut_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  diikuti_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pengikut_id, diikuti_id),
  CHECK (pengikut_id <> diikuti_id)
);

CREATE INDEX IF NOT EXISTS ikuti_pengguna_diikuti_idx
  ON komunitas.ikuti_pengguna (diikuti_id, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS ikuti_pengguna_pengikut_idx
  ON komunitas.ikuti_pengguna (pengikut_id, dibuat_pada DESC);

GRANT SELECT, INSERT, DELETE ON komunitas.ikuti_pengguna TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0077_user_follow.sql', 'sha256:komunitas-ikuti-pengguna-20261209')
ON CONFLICT (name) DO NOTHING;
