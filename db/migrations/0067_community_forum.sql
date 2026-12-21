-- 0067 — Skema komunitas (aplikasi Forum/Komunitas — "Rumah Komunitas").
--
-- Prinsip (docs/ARSITEKTUR-KOMUNITAS.md §6): Komunitas = wadahnya (orang &
-- keanggotaan), Forum = ruang percakapannya. Data komunitas terpisah dari
-- keanggotaan organisasi & mitra; rujukan akun hanya via user_id (satu akun
-- SSO — v9.user_accounts). Pintu masuk: Kontributor (KMT-, v9.community_interests).
-- Tabel member_community_* (modul forum lama) menjadi sumber migrasi berikutnya.

CREATE SCHEMA IF NOT EXISTS komunitas;

-- Anggota komunitas — dicatat otomatis untuk pendaftar KMT- (pintu masuk sama).
CREATE TABLE komunitas.anggota_komunitas (
  user_id uuid PRIMARY KEY REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  peran text NOT NULL DEFAULT 'anggota' CHECK (peran IN ('anggota', 'moderator', 'pengelola')),
  sumber text NOT NULL DEFAULT 'kmt',
  bergabung_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE komunitas.kategori (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  nama text NOT NULL,
  deskripsi text,
  ikon text,
  urutan int NOT NULL DEFAULT 0,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE komunitas.topik (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kategori_id uuid NOT NULL REFERENCES komunitas.kategori (id) ON DELETE RESTRICT,
  penulis_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  slug text UNIQUE NOT NULL,
  judul text NOT NULL,
  isi text NOT NULL,
  jumlah_dilihat int NOT NULL DEFAULT 0,
  jumlah_balasan int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'terkunci', 'dihapus')),
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX topik_kategori_idx ON komunitas.topik (kategori_id);
CREATE INDEX topik_penulis_idx ON komunitas.topik (penulis_id);
CREATE INDEX topik_terbaru_idx ON komunitas.topik (dibuat_pada DESC) WHERE status = 'aktif';

CREATE TABLE komunitas.balasan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topik_id uuid NOT NULL REFERENCES komunitas.topik (id) ON DELETE CASCADE,
  penulis_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  isi text NOT NULL,
  status text NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'dihapus')),
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX balasan_topik_idx ON komunitas.balasan (topik_id, dibuat_pada);

-- Laporan moderasi — melanjutkan mekanisme laporan moderasi forum lama.
CREATE TABLE komunitas.laporan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topik_id uuid REFERENCES komunitas.topik (id) ON DELETE CASCADE,
  balasan_id uuid REFERENCES komunitas.balasan (id) ON DELETE CASCADE,
  pelapor_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  alasan text NOT NULL,
  status text NOT NULL DEFAULT 'terbuka' CHECK (status IN ('terbuka', 'diproses', 'selesai')),
  ditindak_pada timestamptz,
  ditindak_oleh uuid REFERENCES v9.user_accounts (id),
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  CHECK (topik_id IS NOT NULL OR balasan_id IS NOT NULL)
);

-- Kategori awal (struktur forum — mengikuti desain referensi; bukan data nyata).
INSERT INTO komunitas.kategori (slug, nama, deskripsi, ikon, urutan) VALUES
  ('budidaya-tanaman', 'Budidaya Tanaman', 'Tanya dan berbagi praktik budidaya tanaman.', 'sprout', 1),
  ('pupuk-nutrisi', 'Pupuk & Nutrisi', 'Resep pupuk, pemupukan, dan nutrisi tanaman.', 'layers', 2),
  ('hama-penyakit', 'Hama & Penyakit', 'Pengenalan dan penanganan hama & penyakit.', 'shield', 3),
  ('pascapanen-pemasaran', 'Pascapanen & Pemasaran', 'Pascapanen, penyimpanan, dan pemasaran hasil.', 'store', 4),
  ('pelatihan-kegiatan', 'Pelatihan & Kegiatan', 'Informasi pelatihan, agenda, dan kegiatan komunitas.', 'graduation', 5)
ON CONFLICT (slug) DO NOTHING;

-- Backfill: pendaftar Kontributor (KMT-) → Anggota Komunitas (satu pintu masuk).
INSERT INTO komunitas.anggota_komunitas (user_id, sumber)
SELECT DISTINCT account.id, 'kmt'
FROM v9.community_interests AS ci
INNER JOIN v9.user_accounts AS account ON lower(account.email) = lower(ci.email)
ON CONFLICT (user_id) DO NOTHING;

-- Hak akses aplikasi (pola 0065/0066).
GRANT USAGE ON SCHEMA komunitas TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA komunitas TO v9_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA komunitas
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0067_community_forum.sql', 'sha256:komunitas-community-forum-20261207')
ON CONFLICT (name) DO NOTHING;
