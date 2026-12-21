-- 0122_v9_forum_categories_compat.sql — ADR-008 langkah pilot (V10 Fase 5).
--
-- Memindahkan komunitas.kategori → v9.forum_categories (peta:
-- scripts/golden/legacy-schema-map.json) dengan pola dua-tahap yang jujur:
--
--   Tahap A (migrasi ini): kode MASIH menulis ke komunitas.kategori (legacy).
--     - Tabel v9.forum_categories dibuat (aditif, tanpa DROP apa pun).
--     - Backfill baris legacy yang sudah ada (idempoten, ON CONFLICT DO NOTHING).
--     - Trigger cermin SATU ARAH legacy → v9 (INSERT/UPDATE/DELETE legacy
--       disalin ke v9) sehingga kedua jalur baca selalu berisi data sama.
--   Tahap B (migrasi berikutnya, per endpoint): tulis dialihkan ke v9 +
--     cermin dibalik (v9 → legacy) sampai N rilis bebas baca legacy, lalu
--     schema lama DIARSIPKAN (bukan di-DROP) — lihat V10_MOBILE_MIGRATION.md.
--
-- Invarian (diuji scripts/test-mobile-dual-read.mjs): isi v9.forum_categories
-- identik dengan komunitas.kategori (jumlah baris + checksum kolom kunci).
-- Idempoten: aman dijalankan ulang; self-registration ledger di bawah.

CREATE TABLE IF NOT EXISTS v9.forum_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  description text,
  icon text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(btrim(slug)) BETWEEN 1 AND 120),
  CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  CHECK (description IS NULL OR length(description) <= 2000),
  CHECK (sort_order >= 0)
);

CREATE INDEX IF NOT EXISTS forum_categories_sort_idx
  ON v9.forum_categories (sort_order, name);

-- Backfill idempoten — id legacy dipertahankan agar referensi (topik.kategori_id)
-- tetap sah saat Tahap B.
INSERT INTO v9.forum_categories (id, slug, name, description, icon, sort_order, created_at)
SELECT kategori.id, kategori.slug, kategori.nama, kategori.deskripsi,
  kategori.ikon, kategori.urutan, kategori.dibuat_pada
FROM komunitas.kategori AS kategori
ON CONFLICT (id) DO NOTHING;

-- Cermin satu arah legacy → v9 (Tahap A). SECURITY INVOKER: pelaku tulis
-- legacy (v9_app) juga menulis v9 — grants di bawah memastikan hal itu.
CREATE OR REPLACE FUNCTION v9.mirror_forum_category_from_legacy()
RETURNS trigger
LANGUAGE plpgsql
AS $forum_category_mirror$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.forum_categories WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.forum_categories (id, slug, name, description, icon, sort_order, created_at)
  VALUES (NEW.id, NEW.slug, NEW.nama, NEW.deskripsi, NEW.ikon, NEW.urutan, NEW.dibuat_pada)
  ON CONFLICT (id) DO UPDATE SET
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    sort_order = EXCLUDED.sort_order;
  RETURN NEW;
END;
$forum_category_mirror$;

DROP TRIGGER IF EXISTS mirror_forum_category_from_legacy ON komunitas.kategori;
CREATE TRIGGER mirror_forum_category_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.kategori
FOR EACH ROW EXECUTE FUNCTION v9.mirror_forum_category_from_legacy();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE v9.forum_categories TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0122_v9_forum_categories_compat.sql', 'sha256:v9-forum-categories-compat-20261130')
ON CONFLICT (name) DO NOTHING;
