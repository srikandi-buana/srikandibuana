-- 0069 — Penyatuan forum: SATU forum di skema `komunitas`.
--
-- Sebelumnya ada dua forum yang tumpang tindih:
--   (a) forum publik /forum        → komunitas.topik/balasan/kategori (0067)
--   (b) forum anggota /app/anggota/komunitas → v9.member_community_* (0029–0059)
-- Keduanya kini menyatu ke (a). Tabel lama (b) kosong (0 baris) dan dilepas;
-- fiturnya dipindahkan ke skema `komunitas` oleh migrasi ini:
--   - jenis topik (diskusi/pengetahuan/kolaborasi)
--   - status moderasi (post-moderation: konten langsung terbit, pengurus
--     dapat menolak/menyembunyikan dengan catatan; penulis dapat menarik
--     dan menerbitkan ulang konten miliknya sendiri)
--   - catatan moderasi + pemoderasi
--   - apresiasi (komunitas.suka)
--   - laporan konten memakai komunitas.laporan (sudah ada sejak 0067)
--
-- Jaminan yang DIPERTAHANKAN dari forum anggota terdahulu:
--   1. Partisipasi terbuka untuk setiap akun terdaftar.
--   2. Penulis hanya dapat menyunting/menarik konten miliknya sendiri
--      (ditegakkan di aplikasi; batas status di bawah menjaga audit status).
--   3. Moderator tidak boleh memoderasi konten miliknya sendiri (trigger).
--   4. Pelapor tidak boleh melaporkan konten miliknya sendiri (trigger).
--   5. Pelapor tidak boleh meninjau laporannya sendiri (trigger).

-- ===== 1. Kolom moderasi & jenis pada topik/balasan =====

ALTER TABLE komunitas.topik
  ADD COLUMN jenis text NOT NULL DEFAULT 'diskusi',
  ADD COLUMN catatan_moderasi text,
  ADD COLUMN dimoderasi_oleh uuid REFERENCES v9.user_accounts (id);

ALTER TABLE komunitas.topik
  ADD CONSTRAINT topik_jenis_check CHECK (jenis IN ('diskusi', 'pengetahuan', 'kolaborasi'));

ALTER TABLE komunitas.balasan
  ADD COLUMN catatan_moderasi text,
  ADD COLUMN dimoderasi_oleh uuid REFERENCES v9.user_accounts (id),
  ADD COLUMN diubah_pada timestamptz;

-- ===== 2. Perluas status: moderasi + tarik diri =====
-- post-moderation: 'aktif' tetap default (langsung terbit);
-- 'menunggu' disediakan bila kelak memilih pramoderasi.

ALTER TABLE komunitas.topik DROP CONSTRAINT topik_status_check;
ALTER TABLE komunitas.topik
  ADD CONSTRAINT topik_status_check CHECK (status IN
    ('aktif', 'terkunci', 'menunggu', 'ditolak', 'disembunyikan', 'ditarik', 'dihapus'));

ALTER TABLE komunitas.balasan DROP CONSTRAINT balasan_status_check;
ALTER TABLE komunitas.balasan
  ADD CONSTRAINT balasan_status_check CHECK (status IN
    ('aktif', 'menunggu', 'ditolak', 'disembunyikan', 'ditarik', 'dihapus'));

-- ===== 3. Apresiasi =====

CREATE TABLE komunitas.suka (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topik_id uuid REFERENCES komunitas.topik (id) ON DELETE CASCADE,
  balasan_id uuid REFERENCES komunitas.balasan (id) ON DELETE CASCADE,
  pengguna_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  CHECK (topik_id IS NOT NULL OR balasan_id IS NOT NULL)
);

CREATE UNIQUE INDEX suka_topik_once ON komunitas.suka (topik_id, pengguna_id) WHERE topik_id IS NOT NULL;
CREATE UNIQUE INDEX suka_balasan_once ON komunitas.suka (balasan_id, pengguna_id) WHERE balasan_id IS NOT NULL;

-- ===== 4. Laporan: kolom detail + satu laporan per pelapor per sasaran =====

ALTER TABLE komunitas.laporan ADD COLUMN detail text;

CREATE UNIQUE INDEX laporan_topik_pelapor_once ON komunitas.laporan (topik_id, pelapor_id) WHERE topik_id IS NOT NULL;
CREATE UNIQUE INDEX laporan_balasan_pelapor_once ON komunitas.laporan (balasan_id, pelapor_id) WHERE balasan_id IS NOT NULL;

-- ===== 5. Trigger penjaga (jaminan 3–5) =====

CREATE OR REPLACE FUNCTION v9.komunitas_topik_guard()
RETURNS trigger AS $$
BEGIN
  IF NEW.dimoderasi_oleh IS NOT NULL AND NEW.dimoderasi_oleh = NEW.penulis_id THEN
    RAISE EXCEPTION 'Moderator may not moderate their own community topic';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER komunitas_topik_guard
  BEFORE INSERT OR UPDATE ON komunitas.topik
  FOR EACH ROW EXECUTE FUNCTION v9.komunitas_topik_guard();

CREATE OR REPLACE FUNCTION v9.komunitas_balasan_guard()
RETURNS trigger AS $$
BEGIN
  IF NEW.dimoderasi_oleh IS NOT NULL AND NEW.dimoderasi_oleh = NEW.penulis_id THEN
    RAISE EXCEPTION 'Moderator may not moderate their own community reply';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER komunitas_balasan_guard
  BEFORE INSERT OR UPDATE ON komunitas.balasan
  FOR EACH ROW EXECUTE FUNCTION v9.komunitas_balasan_guard();

CREATE OR REPLACE FUNCTION v9.komunitas_laporan_guard()
RETURNS trigger AS $$
DECLARE
  penulis uuid;
BEGIN
  IF NEW.topik_id IS NOT NULL THEN
    SELECT t.penulis_id INTO penulis FROM komunitas.topik AS t WHERE t.id = NEW.topik_id;
  ELSE
    SELECT b.penulis_id INTO penulis FROM komunitas.balasan AS b WHERE b.id = NEW.balasan_id;
  END IF;
  IF penulis IS NULL THEN
    RAISE EXCEPTION 'Report target no longer exists';
  END IF;
  IF penulis = NEW.pelapor_id THEN
    RAISE EXCEPTION 'A registered user may report community content from another author only';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER komunitas_laporan_guard
  BEFORE INSERT ON komunitas.laporan
  FOR EACH ROW EXECUTE FUNCTION v9.komunitas_laporan_guard();

CREATE OR REPLACE FUNCTION v9.komunitas_laporan_review_guard()
RETURNS trigger AS $$
DECLARE
  penulis uuid;
BEGIN
  IF NEW.status IN ('diproses', 'selesai') THEN
    IF NEW.ditindak_oleh IS NULL THEN
      RAISE EXCEPTION 'A report decision must record who handled it';
    END IF;
    IF NEW.ditindak_oleh = NEW.pelapor_id THEN
      RAISE EXCEPTION 'A reporter may not review their own community report';
    END IF;
    IF NEW.topik_id IS NOT NULL THEN
      SELECT t.penulis_id INTO penulis FROM komunitas.topik AS t WHERE t.id = NEW.topik_id;
    ELSE
      SELECT b.penulis_id INTO penulis FROM komunitas.balasan AS b WHERE b.id = NEW.balasan_id;
    END IF;
    IF penulis = NEW.ditindak_oleh THEN
      RAISE EXCEPTION 'Moderator may not handle reports on their own community content';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER komunitas_laporan_review_guard
  BEFORE UPDATE ON komunitas.laporan
  FOR EACH ROW EXECUTE FUNCTION v9.komunitas_laporan_review_guard();

-- ===== 6. Lepas forum anggota lama (v9.member_community_*) =====
-- Semua tabel kosong (0 baris) saat penyatuan; fitur dan jaminannya kini
-- berjalan di skema `komunitas` (bagian 1–5). Berkas migrasi 0029–0059 tetap
-- tersimpan sebagai catatan sejarah desain.

DROP TABLE IF EXISTS v9.member_community_appreciations;
DROP TABLE IF EXISTS v9.member_community_reports;
DROP TABLE IF EXISTS v9.member_community_replies;
DROP TABLE IF EXISTS v9.member_community_topics;

DROP FUNCTION IF EXISTS v9.protect_member_community_topic();
DROP FUNCTION IF EXISTS v9.protect_member_community_reply();
DROP FUNCTION IF EXISTS v9.protect_member_community_report();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0069_community_forum_unification.sql', 'sha256:komunitas-forum-unification-20261209')
ON CONFLICT (name) DO NOTHING;
