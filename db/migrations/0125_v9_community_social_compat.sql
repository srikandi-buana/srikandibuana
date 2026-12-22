-- 0125_v9_community_social_compat.sql — ADR-008 Tahap A+B (lapisan sosial).
--
-- Memindahkan 5 tabel klaster sosial komunitas sekaligus dengan pola pilot:
--   komunitas.anggota_komunitas  → v9.community_members
--   komunitas.ikuti_kategori     → v9.community_category_follows
--   komunitas.ikuti_pengguna     → v9.community_user_follows
--   komunitas.favorit_profil     → v9.community_profile_favorites
--   komunitas.suka               → v9.forum_likes
--
-- Pola (lihat 0122–0124): backfill idempoten → arsip rename TANPA DROP →
-- view kunci kolom lama → trigger INSTEAD OF → cermin DUA ARAH ber-guard
-- pg_trigger_depth(). Catatan khusus klaster ini: 11 situs tulis kode memakai
-- `ON CONFLICT ... DO NOTHING` yang TIDAK sah pada view ber-INSTEAD OF —
-- klausul tersebut diubah di kode menjadi `WHERE NOT EXISTS` (bentuk yang
-- bekerja sama persis di tabel mentah maupun view; semantik do-nothing-on-
-- duplikat + RETURNING kosong saat skip dipertahankan). Trigger INSTEAD OF
-- juga menelan unique_violation (RETURN NULL) sebagai lapisan pengaman balap.
--
-- Idempoten: rename di-guard, CREATE OR REPLACE VIEW, trigger drop+buat,
-- backfill ON CONFLICT DO NOTHING (sumber = tabel legacy saat pertama, view
-- saat rerun). Tanpa DROP.

-- ===== 1. Tabel v9 =====

CREATE TABLE IF NOT EXISTS v9.community_members (
  user_id uuid PRIMARY KEY REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'anggota'
    CHECK (role IN ('anggota', 'moderator', 'pengelola')),
  source text NOT NULL DEFAULT 'kmt',
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS v9.community_category_follows (
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES v9.forum_categories (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id)
);

CREATE TABLE IF NOT EXISTS v9.community_user_follows (
  follower_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  followed_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followed_id),
  CHECK (follower_id <> followed_id)
);
CREATE INDEX IF NOT EXISTS community_user_follows_followed_idx
  ON v9.community_user_follows (followed_id, created_at DESC);
CREATE INDEX IF NOT EXISTS community_user_follows_follower_idx
  ON v9.community_user_follows (follower_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.community_profile_favorites (
  owner_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, target_id),
  CHECK (owner_id <> target_id)
);
CREATE INDEX IF NOT EXISTS community_profile_favorites_target_idx
  ON v9.community_profile_favorites (target_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.forum_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid REFERENCES v9.forum_topics (id) ON DELETE CASCADE,
  reply_id uuid REFERENCES v9.forum_replies (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (topic_id IS NOT NULL OR reply_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS forum_likes_topic_once
  ON v9.forum_likes (topic_id, user_id) WHERE topic_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS forum_likes_reply_once
  ON v9.forum_likes (reply_id, user_id) WHERE reply_id IS NOT NULL;

-- ===== 2. Backfill idempoten (sumber: tabel legacy ATAU view saat rerun) =====

INSERT INTO v9.community_members (user_id, role, source, joined_at)
SELECT a.user_id, a.peran, a.sumber, a.bergabung_pada
FROM komunitas.anggota_komunitas AS a
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO v9.community_category_follows (user_id, category_id, created_at)
SELECT k.user_id, k.kategori_id, k.dibuat_pada
FROM komunitas.ikuti_kategori AS k
ON CONFLICT (user_id, category_id) DO NOTHING;

INSERT INTO v9.community_user_follows (follower_id, followed_id, created_at)
SELECT p.pengikut_id, p.diikuti_id, p.dibuat_pada
FROM komunitas.ikuti_pengguna AS p
ON CONFLICT (follower_id, followed_id) DO NOTHING;

INSERT INTO v9.community_profile_favorites (owner_id, target_id, created_at)
SELECT f.pemilik_id, f.target_id, f.dibuat_pada
FROM komunitas.favorit_profil AS f
ON CONFLICT (owner_id, target_id) DO NOTHING;

INSERT INTO v9.forum_likes (id, topic_id, reply_id, user_id, created_at)
SELECT s.id, s.topik_id, s.balasan_id, s.pengguna_id, s.dibuat_pada
FROM komunitas.suka AS s
ON CONFLICT (id) DO NOTHING;

-- ===== 3. Arsip (rename, TANPA DROP) =====

DO $social_rename_anggota$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class AS c INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'anggota_komunitas' AND c.relkind = 'r') THEN
    ALTER TABLE komunitas.anggota_komunitas RENAME TO anggota_komunitas_arsip;
  END IF;
END
$social_rename_anggota$;

DO $social_rename_ikuti_kategori$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class AS c INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'ikuti_kategori' AND c.relkind = 'r') THEN
    ALTER TABLE komunitas.ikuti_kategori RENAME TO ikuti_kategori_arsip;
  END IF;
END
$social_rename_ikuti_kategori$;

DO $social_rename_ikuti_pengguna$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class AS c INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'ikuti_pengguna' AND c.relkind = 'r') THEN
    ALTER TABLE komunitas.ikuti_pengguna RENAME TO ikuti_pengguna_arsip;
  END IF;
END
$social_rename_ikuti_pengguna$;

DO $social_rename_favorit$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class AS c INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'favorit_profil' AND c.relkind = 'r') THEN
    ALTER TABLE komunitas.favorit_profil RENAME TO favorit_profil_arsip;
  END IF;
END
$social_rename_favorit$;

DO $social_rename_suka$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class AS c INNER JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'suka' AND c.relkind = 'r') THEN
    ALTER TABLE komunitas.suka RENAME TO suka_arsip;
  END IF;
END
$social_rename_suka$;

-- ===== 4. Cermin DUA ARAH =====

CREATE OR REPLACE FUNCTION v9.mirror_member_to_legacy()
RETURNS trigger AS $member_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.anggota_komunitas_arsip WHERE user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.anggota_komunitas_arsip (user_id, peran, sumber, bergabung_pada)
  VALUES (NEW.user_id, NEW.role, NEW.source, NEW.joined_at)
  ON CONFLICT (user_id) DO UPDATE SET peran = EXCLUDED.peran, sumber = EXCLUDED.sumber;
  RETURN NEW;
END;
$member_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_member_to_legacy ON v9.community_members;
CREATE TRIGGER mirror_member_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_members
FOR EACH ROW EXECUTE FUNCTION v9.mirror_member_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_member_from_legacy()
RETURNS trigger AS $member_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_members WHERE user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_members (user_id, role, source, joined_at)
  VALUES (NEW.user_id, NEW.peran, NEW.sumber, NEW.bergabung_pada)
  ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role, source = EXCLUDED.source;
  RETURN NEW;
END;
$member_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_member_from_legacy ON komunitas.anggota_komunitas_arsip;
CREATE TRIGGER mirror_member_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.anggota_komunitas_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_member_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_category_follow_to_legacy()
RETURNS trigger AS $category_follow_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.ikuti_kategori_arsip WHERE user_id = OLD.user_id AND kategori_id = OLD.category_id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.ikuti_kategori_arsip (user_id, kategori_id, dibuat_pada)
  VALUES (NEW.user_id, NEW.category_id, NEW.created_at)
  ON CONFLICT (user_id, kategori_id) DO NOTHING;
  RETURN NEW;
END;
$category_follow_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_category_follow_to_legacy ON v9.community_category_follows;
CREATE TRIGGER mirror_category_follow_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_category_follows
FOR EACH ROW EXECUTE FUNCTION v9.mirror_category_follow_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_category_follow_from_legacy()
RETURNS trigger AS $category_follow_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_category_follows WHERE user_id = OLD.user_id AND category_id = OLD.kategori_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_category_follows (user_id, category_id, created_at)
  VALUES (NEW.user_id, NEW.kategori_id, NEW.dibuat_pada)
  ON CONFLICT (user_id, category_id) DO NOTHING;
  RETURN NEW;
END;
$category_follow_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_category_follow_from_legacy ON komunitas.ikuti_kategori_arsip;
CREATE TRIGGER mirror_category_follow_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.ikuti_kategori_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_category_follow_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_user_follow_to_legacy()
RETURNS trigger AS $user_follow_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.ikuti_pengguna_arsip WHERE pengikut_id = OLD.follower_id AND diikuti_id = OLD.followed_id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.ikuti_pengguna_arsip (pengikut_id, diikuti_id, dibuat_pada)
  VALUES (NEW.follower_id, NEW.followed_id, NEW.created_at)
  ON CONFLICT (pengikut_id, diikuti_id) DO NOTHING;
  RETURN NEW;
END;
$user_follow_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_user_follow_to_legacy ON v9.community_user_follows;
CREATE TRIGGER mirror_user_follow_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_user_follows
FOR EACH ROW EXECUTE FUNCTION v9.mirror_user_follow_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_user_follow_from_legacy()
RETURNS trigger AS $user_follow_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_user_follows WHERE follower_id = OLD.pengikut_id AND followed_id = OLD.diikuti_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_user_follows (follower_id, followed_id, created_at)
  VALUES (NEW.pengikut_id, NEW.diikuti_id, NEW.dibuat_pada)
  ON CONFLICT (follower_id, followed_id) DO NOTHING;
  RETURN NEW;
END;
$user_follow_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_user_follow_from_legacy ON komunitas.ikuti_pengguna_arsip;
CREATE TRIGGER mirror_user_follow_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.ikuti_pengguna_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_user_follow_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_profile_favorite_to_legacy()
RETURNS trigger AS $profile_favorite_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.favorit_profil_arsip WHERE pemilik_id = OLD.owner_id AND target_id = OLD.target_id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.favorit_profil_arsip (pemilik_id, target_id, dibuat_pada)
  VALUES (NEW.owner_id, NEW.target_id, NEW.created_at)
  ON CONFLICT (pemilik_id, target_id) DO NOTHING;
  RETURN NEW;
END;
$profile_favorite_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_profile_favorite_to_legacy ON v9.community_profile_favorites;
CREATE TRIGGER mirror_profile_favorite_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_profile_favorites
FOR EACH ROW EXECUTE FUNCTION v9.mirror_profile_favorite_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_profile_favorite_from_legacy()
RETURNS trigger AS $profile_favorite_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_profile_favorites WHERE owner_id = OLD.pemilik_id AND target_id = OLD.target_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_profile_favorites (owner_id, target_id, created_at)
  VALUES (NEW.pemilik_id, NEW.target_id, NEW.dibuat_pada)
  ON CONFLICT (owner_id, target_id) DO NOTHING;
  RETURN NEW;
END;
$profile_favorite_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_profile_favorite_from_legacy ON komunitas.favorit_profil_arsip;
CREATE TRIGGER mirror_profile_favorite_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.favorit_profil_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_profile_favorite_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_forum_like_to_legacy()
RETURNS trigger AS $forum_like_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.suka_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.suka_arsip (id, topik_id, balasan_id, pengguna_id, dibuat_pada)
  VALUES (NEW.id, NEW.topic_id, NEW.reply_id, NEW.user_id, NEW.created_at)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$forum_like_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_like_to_legacy ON v9.forum_likes;
CREATE TRIGGER mirror_forum_like_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.forum_likes
FOR EACH ROW EXECUTE FUNCTION v9.mirror_forum_like_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_forum_like_from_legacy()
RETURNS trigger AS $forum_like_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.forum_likes WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.forum_likes (id, topic_id, reply_id, user_id, created_at)
  VALUES (NEW.id, NEW.topik_id, NEW.balasan_id, NEW.pengguna_id, NEW.dibuat_pada)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$forum_like_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_like_from_legacy ON komunitas.suka_arsip;
CREATE TRIGGER mirror_forum_like_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.suka_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_forum_like_from_legacy();

-- ===== 5. VIEW baca (kunci kolom lama) + INSTEAD OF (telan duplikat) =====

CREATE OR REPLACE VIEW komunitas.anggota_komunitas AS
SELECT user_id, role AS peran, source AS sumber, joined_at AS bergabung_pada
FROM v9.community_members;

CREATE OR REPLACE FUNCTION v9.anggota_view_write()
RETURNS trigger AS $anggota_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    BEGIN
      INSERT INTO v9.community_members (user_id, role, source, joined_at)
      VALUES (NEW.user_id, COALESCE(NEW.peran, 'anggota'), COALESCE(NEW.sumber, 'kmt'), COALESCE(NEW.bergabung_pada, now()));
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.community_members SET role = NEW.peran, source = NEW.sumber WHERE user_id = OLD.user_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_members WHERE user_id = OLD.user_id;
  RETURN OLD;
END;
$anggota_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS anggota_view_write ON komunitas.anggota_komunitas;
CREATE TRIGGER anggota_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.anggota_komunitas
FOR EACH ROW EXECUTE FUNCTION v9.anggota_view_write();

CREATE OR REPLACE VIEW komunitas.ikuti_kategori AS
SELECT user_id, category_id AS kategori_id, created_at AS dibuat_pada
FROM v9.community_category_follows;

CREATE OR REPLACE FUNCTION v9.ikuti_kategori_view_write()
RETURNS trigger AS $ikuti_kategori_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    BEGIN
      INSERT INTO v9.community_category_follows (user_id, category_id, created_at)
      VALUES (NEW.user_id, NEW.kategori_id, COALESCE(NEW.dibuat_pada, now()));
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_category_follows WHERE user_id = OLD.user_id AND category_id = OLD.kategori_id;
  RETURN OLD;
END;
$ikuti_kategori_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ikuti_kategori_view_write ON komunitas.ikuti_kategori;
CREATE TRIGGER ikuti_kategori_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.ikuti_kategori
FOR EACH ROW EXECUTE FUNCTION v9.ikuti_kategori_view_write();

CREATE OR REPLACE VIEW komunitas.ikuti_pengguna AS
SELECT follower_id AS pengikut_id, followed_id AS diikuti_id, created_at AS dibuat_pada
FROM v9.community_user_follows;

CREATE OR REPLACE FUNCTION v9.ikuti_pengguna_view_write()
RETURNS trigger AS $ikuti_pengguna_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    BEGIN
      INSERT INTO v9.community_user_follows (follower_id, followed_id, created_at)
      VALUES (NEW.pengikut_id, NEW.diikuti_id, COALESCE(NEW.dibuat_pada, now()));
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_user_follows WHERE follower_id = OLD.pengikut_id AND followed_id = OLD.diikuti_id;
  RETURN OLD;
END;
$ikuti_pengguna_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ikuti_pengguna_view_write ON komunitas.ikuti_pengguna;
CREATE TRIGGER ikuti_pengguna_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.ikuti_pengguna
FOR EACH ROW EXECUTE FUNCTION v9.ikuti_pengguna_view_write();

CREATE OR REPLACE VIEW komunitas.favorit_profil AS
SELECT owner_id AS pemilik_id, target_id, created_at AS dibuat_pada
FROM v9.community_profile_favorites;

CREATE OR REPLACE FUNCTION v9.favorit_view_write()
RETURNS trigger AS $favorit_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    BEGIN
      INSERT INTO v9.community_profile_favorites (owner_id, target_id, created_at)
      VALUES (NEW.pemilik_id, NEW.target_id, COALESCE(NEW.dibuat_pada, now()));
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_profile_favorites WHERE owner_id = OLD.pemilik_id AND target_id = OLD.target_id;
  RETURN OLD;
END;
$favorit_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS favorit_view_write ON komunitas.favorit_profil;
CREATE TRIGGER favorit_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.favorit_profil
FOR EACH ROW EXECUTE FUNCTION v9.favorit_view_write();

CREATE OR REPLACE VIEW komunitas.suka AS
SELECT id, topic_id AS topik_id, reply_id AS balasan_id, user_id AS pengguna_id, created_at AS dibuat_pada
FROM v9.forum_likes;

CREATE OR REPLACE FUNCTION v9.suka_view_write()
RETURNS trigger AS $suka_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    BEGIN
      INSERT INTO v9.forum_likes (id, topic_id, reply_id, user_id, created_at)
      VALUES (COALESCE(NEW.id, gen_random_uuid()), NEW.topik_id, NEW.balasan_id, NEW.pengguna_id, COALESCE(NEW.dibuat_pada, now()));
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RETURN NEW;
  END IF;
  DELETE FROM v9.forum_likes WHERE id = OLD.id;
  RETURN OLD;
END;
$suka_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS suka_view_write ON komunitas.suka;
CREATE TRIGGER suka_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.suka
FOR EACH ROW EXECUTE FUNCTION v9.suka_view_write();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.anggota_komunitas TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.ikuti_kategori TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.ikuti_pengguna TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.favorit_profil TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.suka TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0125_v9_community_social_compat.sql', 'sha256:v9-community-social-compat-20261130')
ON CONFLICT (name) DO NOTHING;
