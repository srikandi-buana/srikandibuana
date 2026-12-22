-- 0123_v9_forum_categories_tahap_b.sql — ADR-008 Tahap B (pilot kategori).
--
-- Melanjutkan 0122 (Tahap A: backfill + cermin legacy→v9). Tahap B =
-- ALIH BACA ke v9 dengan lapisan kompatibilitas Opsi A (V10_MOBILE_MIGRATION.md
-- §2, opsi yang disarankan): tabel lama DIARSIPKAN (rename, TANPA DROP),
-- `komunitas.kategori` menjadi VIEW baca di atas v9.forum_categories dengan
-- KUNCI KOLOM LAMA (nama/deskripsi/ikon/urutan/dibuat_pada) sehingga seluruh
-- kueri kode tidak berubah bentuk hasilnya (kontrak golden 45 rute tetap).
--
-- Tulis: VIEW punya trigger INSTEAD OF → menulis v9.forum_categories (satu
-- jalur tulis resmi, Tahap C = kode menulis v9 langsung). Dua trigger cermin
-- menjaga paritas dua arah selama masa transisi:
--   * v9 → kategori_arsip (TANPA guard): setiap perubahan v9 tercermin ke arsip
--     sehingga FK komunitas.topik.kategori_id (menunjuk kategori_arsip) selalu
--     sah — sekaligus menjaga RESTRICT: menghapus kategori yang dipakai topik
--     akan GAGAL (diteruskan sebagai error), persis perilaku lama;
--   * kategori_arsip → v9 (guard pg_trigger_depth() = 0): khusus tulisan
--     langsung ke arsip oleh skrip lama — guard mencegah lingkaran cermin.
--
-- Catatan jujur: ON CONFLICT tidak didukung pada view dengan INSTEAD OF
-- trigger — upsert langsung ke v9.forum_categories (jalur tulis Tahap C).
-- Idempoten: rename di-guard, CREATE OR REPLACE VIEW, trigger di-drop+buat.
-- Rerun aman. Tanpa DROP apa pun.

DO $tahap_b_rename$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class AS c
    INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'kategori' AND c.relkind = 'r'
  ) THEN
    ALTER TABLE komunitas.kategori RENAME TO kategori_arsip;
  END IF;
END
$tahap_b_rename$;

-- Paritas idempoten ulang (aman bila 0122 sudah membackfill).
INSERT INTO v9.forum_categories (id, slug, name, description, icon, sort_order, created_at)
SELECT arsip.id, arsip.slug, arsip.nama, arsip.deskripsi, arsip.ikon, arsip.urutan, arsip.dibuat_pada
FROM komunitas.kategori_arsip AS arsip
ON CONFLICT (id) DO NOTHING;

-- Cermin arsip → v9 (0122) dipertahankan, kini ber-guard anti-lingkaran
-- untuk tulisan langsung ke arsip oleh skrip lama.
DROP TRIGGER IF EXISTS mirror_forum_category_from_legacy ON komunitas.kategori_arsip;
CREATE TRIGGER mirror_kategori_arsip_ke_v9
AFTER INSERT OR UPDATE OR DELETE ON komunitas.kategori_arsip
FOR EACH ROW
WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_forum_category_from_legacy();

-- Cermin v9 → arsip (Tahap B): setiap perubahan v9 tercermin ke kategori_arsip.
CREATE OR REPLACE FUNCTION v9.mirror_forum_category_to_legacy()
RETURNS trigger
LANGUAGE plpgsql
AS $forum_category_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.kategori_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.kategori_arsip (id, slug, nama, deskripsi, ikon, urutan, dibuat_pada)
  VALUES (NEW.id, NEW.slug, NEW.name, NEW.description, NEW.icon, NEW.sort_order, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    slug = EXCLUDED.slug,
    nama = EXCLUDED.nama,
    deskripsi = EXCLUDED.deskripsi,
    ikon = EXCLUDED.ikon,
    urutan = EXCLUDED.urutan;
  RETURN NEW;
END;
$forum_category_to_legacy$;

DROP TRIGGER IF EXISTS mirror_forum_category_to_legacy ON v9.forum_categories;
CREATE TRIGGER mirror_forum_category_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.forum_categories
FOR EACH ROW EXECUTE FUNCTION v9.mirror_forum_category_to_legacy();

-- VIEW baca dengan kunci kolom lama — kueri kode tidak berubah.
CREATE OR REPLACE VIEW komunitas.kategori AS
SELECT
  id,
  slug,
  name AS nama,
  description AS deskripsi,
  icon AS ikon,
  sort_order AS urutan,
  created_at AS dibuat_pada
FROM v9.forum_categories;

-- Trigger INSTEAD OF: tulis lewat view → v9 (cermin ke arsip mengikuti).
CREATE OR REPLACE FUNCTION v9.kategori_view_write()
RETURNS trigger
LANGUAGE plpgsql
AS $kategori_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO v9.forum_categories (id, slug, name, description, icon, sort_order, created_at)
    VALUES (COALESCE(NEW.id, gen_random_uuid()), NEW.slug, NEW.nama, NEW.deskripsi,
      NEW.ikon, COALESCE(NEW.urutan, 0), COALESCE(NEW.dibuat_pada, now()));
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
$kategori_view_write$;

DROP TRIGGER IF EXISTS kategori_view_write ON komunitas.kategori;
CREATE TRIGGER kategori_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.kategori
FOR EACH ROW EXECUTE FUNCTION v9.kategori_view_write();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.kategori TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0123_v9_forum_categories_tahap_b.sql', 'sha256:v9-forum-categories-tahap-b-20261130')
ON CONFLICT (name) DO NOTHING;
