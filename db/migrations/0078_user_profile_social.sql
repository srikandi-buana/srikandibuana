-- 0078_user_profile_social.sql
-- Susulan direktori pengguna (2026-12-09): Favorit profil & Laporkan akun.
-- - favorit_profil: penanda pribadi "favorit" pada profil pengguna lain —
--   TERPISAH dari follow (komunitas.ikuti_pengguna) dan keanggotaan (v9.memberships).
-- - laporan_akun: laporan pengguna atas akun lain (penipuan, spam, dsb.) untuk
--   ditindak pengurus — satu laporan terbuka per pasangan pelapor-terlapor.

CREATE TABLE komunitas.favorit_profil (
  pemilik_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pemilik_id, target_id),
  CHECK (pemilik_id <> target_id)
);

CREATE INDEX favorit_profil_target_idx
  ON komunitas.favorit_profil (target_id, dibuat_pada DESC);

GRANT SELECT, INSERT, DELETE ON komunitas.favorit_profil TO v9_app;

CREATE TABLE komunitas.laporan_akun (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pelapor_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  terlapor_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  alasan text NOT NULL CHECK (alasan IN (
    'spam_penipuan', 'konten_tidak_pantas', 'pemalsuan_identitas', 'pelecehan', 'lainnya'
  )),
  detail text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'terbuka' CHECK (status IN ('terbuka', 'diproses', 'selesai')),
  ditindak_pada timestamptz,
  ditindak_oleh uuid REFERENCES v9.user_accounts (id),
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  CHECK (pelapor_id <> terlapor_id)
);

-- Satu laporan TERBUKA per pasangan pelapor-terlapor (laporan selesai boleh diperbarui).
CREATE UNIQUE INDEX laporan_akun_pelapor_once
  ON komunitas.laporan_akun (pelapor_id, terlapor_id) WHERE status <> 'selesai';

CREATE INDEX laporan_akun_terlapor_idx
  ON komunitas.laporan_akun (terlapor_id, dibuat_pada DESC);

GRANT SELECT, INSERT, UPDATE ON komunitas.laporan_akun TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0078_user_profile_social.sql', 'sha256:favorit-profil-laporan-akun-20261209')
ON CONFLICT (name) DO NOTHING;
