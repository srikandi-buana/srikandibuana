-- 0074: Lapisan sosial komunitas (Tahap 4 arsitektur UX)
--   1. Jenis topik 'status' — kabar singkat untuk feed Beranda.
--   2. Kategori khusus "Kabar Anggota" sebagai wadah status.
--   3. Ikuti kategori ("komunitas") — tombol Ikuti/Mengikuti + tab Saya Ikuti.

-- ===== 1. Jenis 'status' pada topik =====
ALTER TABLE komunitas.topik DROP CONSTRAINT IF EXISTS topik_jenis_check;
ALTER TABLE komunitas.topik
  ADD CONSTRAINT topik_jenis_check CHECK (jenis IN ('diskusi', 'pengetahuan', 'kolaborasi', 'status'));

-- ===== 2. Kategori khusus kabar/status (idempoten) =====
INSERT INTO komunitas.kategori (slug, nama, deskripsi, ikon, urutan)
VALUES ('kabar-anggota', 'Kabar Anggota', 'Kabar singkat, cerita, dan kabar dari anggota komunitas.', 'sparkles', 0)
ON CONFLICT (slug) DO NOTHING;

-- ===== 3. Ikuti kategori =====
CREATE TABLE IF NOT EXISTS komunitas.ikuti_kategori (
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  kategori_id uuid NOT NULL REFERENCES komunitas.kategori (id) ON DELETE CASCADE,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kategori_id)
);

GRANT SELECT, INSERT, DELETE ON komunitas.ikuti_kategori TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0074_community_social_layer.sql', 'sha256:komunitas-social-layer-20261209')
ON CONFLICT (name) DO NOTHING;
