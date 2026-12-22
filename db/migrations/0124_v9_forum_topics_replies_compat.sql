-- 0124_v9_forum_topics_replies_compat.sql — ADR-008 Tahap A+B (inti forum).
--
-- Memindahkan komunitas.topik → v9.forum_topics dan komunitas.balasan →
-- v9.forum_replies SEKALIGUS (satu kesatuan: balasan ber-FK ke topik, penjaga
-- moderasi 0069 berlaku untuk keduanya) dengan pola yang sama seperti pilot
-- kategori (0122 Tahap A + 0123 Tahap B):
--
--   * Tabel v9 dibuat (struktur v9 berkolom Inggris) + backfill idempoten.
--   * Tabel lama DIARSIPKAN dengan rename (topik_arsip, balasan_arsip) —
--     TANPA DROP. FK anak (suka/laporan/lampiran) mengikuti rename.
--   * VIEW `komunitas.topik` / `komunitas.balasan` dengan KUNCI KOLOM LAMA
--     sehingga seluruh kueri & tulis kode nol-ubah (kontrak golden tetap).
--   * Trigger INSTEAD OF pada view menulis v9 (id yang dibuat otomatis
--     dikembalikan utuh lewat NEW.id — koreksi atas pola 0123 yang menghasilkan
--     NULL pada RETURNING; fungsi kategori_view_write ikut diperbaiki di sini).
--   * Cermin DUA ARAH dengan guard pg_trigger_depth() = 0 pada arah arsip→v9
--     (anti-lingkaran); arah v9→arsip tanpa guard menjaga paritas + cascade.
--   * Penjaga moderasi 0069 (moderator ≠ konten sendiri) tetap hidup: trigger
--     guard lama ikut pindah ke tabel arsip (berlaku untuk tulis cermin), dan
--     guard SETARA dipasang di tabel v9 (aturan hidup permanen bersama data).
--
-- Catatan jujur: ON CONFLICT tidak didukung pada view ber-INSTEAD OF —
-- 27 situs tulis kode saat ini TANPA ON CONFLICT (diperiksa); upsert baru
-- ditujukan langsung ke v9 (jalur Tahap C). Idempoten: rename di-guard,
-- CREATE OR REPLACE VIEW, trigger drop+buat. Rerun aman. Tanpa DROP.

-- ===== 1. Tabel v9 =====

CREATE TABLE IF NOT EXISTS v9.forum_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES v9.forum_categories (id) ON DELETE RESTRICT,
  author_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  view_count int NOT NULL DEFAULT 0,
  reply_count int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'aktif'
    CHECK (status IN ('aktif', 'terkunci', 'menunggu', 'ditolak', 'disembunyikan', 'ditarik', 'dihapus')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL DEFAULT 'diskusi'
    CHECK (kind IN ('diskusi', 'pengetahuan', 'kolaborasi', 'status')),
  moderation_note text,
  moderated_by uuid REFERENCES v9.user_accounts (id)
);

CREATE INDEX IF NOT EXISTS forum_topics_category_idx ON v9.forum_topics (category_id);
CREATE INDEX IF NOT EXISTS forum_topics_author_idx ON v9.forum_topics (author_id);
CREATE INDEX IF NOT EXISTS forum_topics_recent_idx ON v9.forum_topics (created_at DESC) WHERE status = 'aktif';

CREATE TABLE IF NOT EXISTS v9.forum_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES v9.forum_topics (id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'aktif'
    CHECK (status IN ('aktif', 'menunggu', 'ditolak', 'disembunyikan', 'ditarik', 'dihapus')),
  created_at timestamptz NOT NULL DEFAULT now(),
  moderation_note text,
  moderated_by uuid REFERENCES v9.user_accounts (id),
  edited_at timestamptz
);

CREATE INDEX IF NOT EXISTS forum_replies_topic_idx ON v9.forum_replies (topic_id, created_at);

-- ===== 2. Backfill idempoten (sumber: tabel legacy ATAU view saat rerun) =====

INSERT INTO v9.forum_topics
  (id, category_id, author_id, slug, title, content, view_count, reply_count,
   status, created_at, updated_at, kind, moderation_note, moderated_by)
SELECT t.id, t.kategori_id, t.penulis_id, t.slug, t.judul, t.isi, t.jumlah_dilihat,
  t.jumlah_balasan, t.status, t.dibuat_pada, t.diperbarui_pada, t.jenis,
  t.catatan_moderasi, t.dimoderasi_oleh
FROM komunitas.topik AS t
ON CONFLICT (id) DO NOTHING;

INSERT INTO v9.forum_replies
  (id, topic_id, author_id, content, status, created_at, moderation_note, moderated_by, edited_at)
SELECT b.id, b.topik_id, b.penulis_id, b.isi, b.status, b.dibuat_pada,
  b.catatan_moderasi, b.dimoderasi_oleh, b.diubah_pada
FROM komunitas.balasan AS b
ON CONFLICT (id) DO NOTHING;

-- ===== 3. Arsip (rename, TANPA DROP) =====

DO $tahap_b_rename_topik$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class AS c
    INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'topik' AND c.relkind = 'r'
  ) THEN
    ALTER TABLE komunitas.topik RENAME TO topik_arsip;
  END IF;
END
$tahap_b_rename_topik$;

DO $tahap_b_rename_balasan$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class AS c
    INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'balasan' AND c.relkind = 'r'
  ) THEN
    ALTER TABLE komunitas.balasan RENAME TO balasan_arsip;
  END IF;
END
$tahap_b_rename_balasan$;

-- ===== 4. Penjaga moderasi SETARA di tabel v9 (aturan 0069, kolom v9) =====

CREATE OR REPLACE FUNCTION v9.forum_topic_guard()
RETURNS trigger AS $forum_topic_guard$
BEGIN
  IF NEW.moderated_by IS NOT NULL AND NEW.moderated_by = NEW.author_id THEN
    RAISE EXCEPTION 'Moderator may not moderate their own community topic';
  END IF;
  RETURN NEW;
END;
$forum_topic_guard$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS forum_topic_guard ON v9.forum_topics;
CREATE TRIGGER forum_topic_guard
  BEFORE INSERT OR UPDATE ON v9.forum_topics
  FOR EACH ROW EXECUTE FUNCTION v9.forum_topic_guard();

CREATE OR REPLACE FUNCTION v9.forum_reply_guard()
RETURNS trigger AS $forum_reply_guard$
BEGIN
  IF NEW.moderated_by IS NOT NULL AND NEW.moderated_by = NEW.author_id THEN
    RAISE EXCEPTION 'Moderator may not moderate their own community reply';
  END IF;
  RETURN NEW;
END;
$forum_reply_guard$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS forum_reply_guard ON v9.forum_replies;
CREATE TRIGGER forum_reply_guard
  BEFORE INSERT OR UPDATE ON v9.forum_replies
  FOR EACH ROW EXECUTE FUNCTION v9.forum_reply_guard();

-- ===== 5. Cermin DUA ARAH =====

CREATE OR REPLACE FUNCTION v9.mirror_forum_topic_to_legacy()
RETURNS trigger AS $forum_topic_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.topik_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.topik_arsip
    (id, kategori_id, penulis_id, slug, judul, isi, jumlah_dilihat, jumlah_balasan,
     status, dibuat_pada, diperbarui_pada, jenis, catatan_moderasi, dimoderasi_oleh)
  VALUES (NEW.id, NEW.category_id, NEW.author_id, NEW.slug, NEW.title, NEW.content,
    NEW.view_count, NEW.reply_count, NEW.status, NEW.created_at, NEW.updated_at,
    NEW.kind, NEW.moderation_note, NEW.moderated_by)
  ON CONFLICT (id) DO UPDATE SET
    kategori_id = EXCLUDED.kategori_id, penulis_id = EXCLUDED.penulis_id,
    slug = EXCLUDED.slug, judul = EXCLUDED.judul, isi = EXCLUDED.isi,
    jumlah_dilihat = EXCLUDED.jumlah_dilihat, jumlah_balasan = EXCLUDED.jumlah_balasan,
    status = EXCLUDED.status, diperbarui_pada = EXCLUDED.diperbarui_pada,
    jenis = EXCLUDED.jenis, catatan_moderasi = EXCLUDED.catatan_moderasi,
    dimoderasi_oleh = EXCLUDED.dimoderasi_oleh;
  RETURN NEW;
END;
$forum_topic_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_topic_to_legacy ON v9.forum_topics;
CREATE TRIGGER mirror_forum_topic_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.forum_topics
FOR EACH ROW EXECUTE FUNCTION v9.mirror_forum_topic_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_forum_topic_from_legacy()
RETURNS trigger AS $forum_topic_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.forum_topics WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.forum_topics
    (id, category_id, author_id, slug, title, content, view_count, reply_count,
     status, created_at, updated_at, kind, moderation_note, moderated_by)
  VALUES (NEW.id, NEW.kategori_id, NEW.penulis_id, NEW.slug, NEW.judul, NEW.isi,
    NEW.jumlah_dilihat, NEW.jumlah_balasan, NEW.status, NEW.dibuat_pada,
    NEW.diperbarui_pada, NEW.jenis, NEW.catatan_moderasi, NEW.dimoderasi_oleh)
  ON CONFLICT (id) DO UPDATE SET
    category_id = EXCLUDED.category_id, author_id = EXCLUDED.author_id,
    slug = EXCLUDED.slug, title = EXCLUDED.title, content = EXCLUDED.content,
    view_count = EXCLUDED.view_count, reply_count = EXCLUDED.reply_count,
    status = EXCLUDED.status, updated_at = EXCLUDED.updated_at,
    kind = EXCLUDED.kind, moderation_note = EXCLUDED.moderation_note,
    moderated_by = EXCLUDED.moderated_by;
  RETURN NEW;
END;
$forum_topic_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_topic_from_legacy ON komunitas.topik_arsip;
CREATE TRIGGER mirror_forum_topic_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.topik_arsip
FOR EACH ROW
WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_forum_topic_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_forum_reply_to_legacy()
RETURNS trigger AS $forum_reply_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.balasan_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.balasan_arsip
    (id, topik_id, penulis_id, isi, status, dibuat_pada, catatan_moderasi, dimoderasi_oleh, diubah_pada)
  VALUES (NEW.id, NEW.topic_id, NEW.author_id, NEW.content, NEW.status, NEW.created_at,
    NEW.moderation_note, NEW.moderated_by, NEW.edited_at)
  ON CONFLICT (id) DO UPDATE SET
    topik_id = EXCLUDED.topik_id, penulis_id = EXCLUDED.penulis_id,
    isi = EXCLUDED.isi, status = EXCLUDED.status,
    catatan_moderasi = EXCLUDED.catatan_moderasi, dimoderasi_oleh = EXCLUDED.dimoderasi_oleh,
    diubah_pada = EXCLUDED.diubah_pada;
  RETURN NEW;
END;
$forum_reply_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_reply_to_legacy ON v9.forum_replies;
CREATE TRIGGER mirror_forum_reply_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.forum_replies
FOR EACH ROW EXECUTE FUNCTION v9.mirror_forum_reply_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_forum_reply_from_legacy()
RETURNS trigger AS $forum_reply_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.forum_replies WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.forum_replies
    (id, topic_id, author_id, content, status, created_at, moderation_note, moderated_by, edited_at)
  VALUES (NEW.id, NEW.topik_id, NEW.penulis_id, NEW.isi, NEW.status, NEW.dibuat_pada,
    NEW.catatan_moderasi, NEW.dimoderasi_oleh, NEW.diubah_pada)
  ON CONFLICT (id) DO UPDATE SET
    topic_id = EXCLUDED.topic_id, author_id = EXCLUDED.author_id,
    content = EXCLUDED.content, status = EXCLUDED.status,
    moderation_note = EXCLUDED.moderation_note, moderated_by = EXCLUDED.moderated_by,
    edited_at = EXCLUDED.edited_at;
  RETURN NEW;
END;
$forum_reply_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_reply_from_legacy ON komunitas.balasan_arsip;
CREATE TRIGGER mirror_forum_reply_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.balasan_arsip
FOR EACH ROW
WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_forum_reply_from_legacy();

-- ===== 6. VIEW baca (kunci kolom lama) + trigger INSTEAD OF =====

CREATE OR REPLACE VIEW komunitas.topik AS
SELECT
  id,
  category_id AS kategori_id,
  author_id AS penulis_id,
  slug,
  title AS judul,
  content AS isi,
  view_count AS jumlah_dilihat,
  reply_count AS jumlah_balasan,
  status,
  created_at AS dibuat_pada,
  updated_at AS diperbarui_pada,
  kind AS jenis,
  moderation_note AS catatan_moderasi,
  moderated_by AS dimoderasi_oleh
FROM v9.forum_topics;

CREATE OR REPLACE FUNCTION v9.topik_view_write()
RETURNS trigger AS $topik_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.jumlah_dilihat := COALESCE(NEW.jumlah_dilihat, 0);
    NEW.jumlah_balasan := COALESCE(NEW.jumlah_balasan, 0);
    NEW.status := COALESCE(NEW.status, 'aktif');
    NEW.jenis := COALESCE(NEW.jenis, 'diskusi');
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    NEW.diperbarui_pada := COALESCE(NEW.diperbarui_pada, now());
    INSERT INTO v9.forum_topics
      (id, category_id, author_id, slug, title, content, view_count, reply_count,
       status, created_at, updated_at, kind, moderation_note, moderated_by)
    VALUES (NEW.id, NEW.kategori_id, NEW.penulis_id, NEW.slug, NEW.judul, NEW.isi,
      NEW.jumlah_dilihat, NEW.jumlah_balasan, NEW.status, NEW.dibuat_pada,
      NEW.diperbarui_pada, NEW.jenis, NEW.catatan_moderasi, NEW.dimoderasi_oleh);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.forum_topics SET
      category_id = NEW.kategori_id, author_id = NEW.penulis_id, slug = NEW.slug,
      title = NEW.judul, content = NEW.isi, view_count = NEW.jumlah_dilihat,
      reply_count = NEW.jumlah_balasan, status = NEW.status,
      updated_at = NEW.diperbarui_pada, kind = NEW.jenis,
      moderation_note = NEW.catatan_moderasi, moderated_by = NEW.dimoderasi_oleh
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.forum_topics WHERE id = OLD.id;
  RETURN OLD;
END;
$topik_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS topik_view_write ON komunitas.topik;
CREATE TRIGGER topik_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.topik
FOR EACH ROW EXECUTE FUNCTION v9.topik_view_write();

CREATE OR REPLACE VIEW komunitas.balasan AS
SELECT
  id,
  topic_id AS topik_id,
  author_id AS penulis_id,
  content AS isi,
  status,
  created_at AS dibuat_pada,
  moderation_note AS catatan_moderasi,
  moderated_by AS dimoderasi_oleh,
  edited_at AS diubah_pada
FROM v9.forum_replies;

CREATE OR REPLACE FUNCTION v9.balasan_view_write()
RETURNS trigger AS $balasan_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.status := COALESCE(NEW.status, 'aktif');
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.forum_replies
      (id, topic_id, author_id, content, status, created_at, moderation_note, moderated_by, edited_at)
    VALUES (NEW.id, NEW.topik_id, NEW.penulis_id, NEW.isi, NEW.status, NEW.dibuat_pada,
      NEW.catatan_moderasi, NEW.dimoderasi_oleh, NEW.diubah_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.forum_replies SET
      topic_id = NEW.topik_id, author_id = NEW.penulis_id, content = NEW.isi,
      status = NEW.status, moderation_note = NEW.catatan_moderasi,
      moderated_by = NEW.dimoderasi_oleh, edited_at = NEW.diubah_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.forum_replies WHERE id = OLD.id;
  RETURN OLD;
END;
$balasan_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS balasan_view_write ON komunitas.balasan;
CREATE TRIGGER balasan_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.balasan
FOR EACH ROW EXECUTE FUNCTION v9.balasan_view_write();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.topik TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.balasan TO v9_app;

-- Koreksi pola 0123: id/default yang dibuat otomatis harus kembali utuh lewat
-- RETURNING (NEW.id sebelumnya NULL saat id dibuat trigger).
CREATE OR REPLACE FUNCTION v9.kategori_view_write()
RETURNS trigger AS $kategori_view_write_v2$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.urutan := COALESCE(NEW.urutan, 0);
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.forum_categories (id, slug, name, description, icon, sort_order, created_at)
    VALUES (NEW.id, NEW.slug, NEW.nama, NEW.deskripsi, NEW.ikon, NEW.urutan, NEW.dibuat_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.forum_categories SET
      slug = NEW.slug, name = NEW.nama, description = NEW.deskripsi,
      icon = NEW.ikon, sort_order = NEW.urutan
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.forum_categories WHERE id = OLD.id;
  RETURN OLD;
END;
$kategori_view_write_v2$ LANGUAGE plpgsql;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0124_v9_forum_topics_replies_compat.sql', 'sha256:v9-forum-topics-replies-compat-20261130')
ON CONFLICT (name) DO NOTHING;
