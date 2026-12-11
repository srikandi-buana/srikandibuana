-- Riwayat hubungan sosial yang persisten (ikuti, favorit, lapor) — hanya-tambah:
-- v9_app mendapat SELECT/INSERT tanpa UPDATE/DELETE sehingga riwayat tidak
-- dapat dimanipulasi. Peristiwa sebelum tabel ini ada tidak dapat direkonstruksi.
CREATE TABLE IF NOT EXISTS komunitas.riwayat_sosial (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE CASCADE,
  aksi text NOT NULL
    CHECK (aksi IN ('ikuti_pengguna','berhenti_ikuti_pengguna','ikuti_kategori','berhenti_ikuti_kategori','favorit_profil','hapus_favorit_profil','lapor_akun')),
  target_jenis text NOT NULL CHECK (target_jenis IN ('pengguna','kategori','akun')),
  target_id uuid NOT NULL,
  target_label text NOT NULL DEFAULT '',
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS riwayat_sosial_user_idx
  ON komunitas.riwayat_sosial (user_id, dibuat_pada DESC);

GRANT SELECT, INSERT ON komunitas.riwayat_sosial TO v9_app;

INSERT INTO v9.schema_migrations(name,checksum)
VALUES ('0084_riwayat_sosial.sql','sha256:v9-riwayat-sosial-20261211')
ON CONFLICT (name) DO NOTHING;
