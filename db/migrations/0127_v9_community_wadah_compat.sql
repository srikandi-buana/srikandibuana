-- 0127_v9_community_wadah_compat.sql — V10 Fase 5 batch G: sisa klaster
-- komunitas (wadah + konten) Tahap A+B dalam satu migrasi ADR-008 MIGRATE.
--
--   komunitas.pengumuman     → v9.community_announcements
--   komunitas.agenda         → v9.community_agenda
--   komunitas.lampiran       → v9.forum_attachments
--   komunitas.riwayat_sosial → v9.community_social_history
--
-- Pola sama dengan 0122–0126: backfill → arsip rename TANPA DROP → view
-- kunci kolom lama (kueri kode nol-ubah) → trigger INSTEAD OF → cermin
-- DUA ARAH ber-guard pg_trigger_depth(). Tidak ada guard 0069 yang perlu
-- diduplikasi (4 tabel ini tanpa trigger legacy) dan TIDAK ada situs tulis
-- `ON CONFLICT` pada keempat tabel (diperiksa) — INSTEAD OF polos, exception
-- (mis. lampiran_sumber_check) digulungkan apa adanya seperti kontrak kode.
--
-- Catatan grant: grant efektif tabel legacy = full CRUD (0067 baris 89–92:
-- GRANT ALL TABLES + ALTER DEFAULT PRIVILEGES komunitas) — GRANT parsial
-- 0075/0084 bersifat deklaratif (tidak mencabut). View di sini diberi full
-- CRUD untuk mempertahankan permukaan efektif 1:1; sifat "hanya-tambah"
-- riwayat_sosial tetap dijaga oleh jalur kode (tanpa UPDATE/DELETE).
--
-- Idempoten: backfill+rename di-guard relkind='r', CREATE OR REPLACE,
-- ON CONFLICT DO NOTHING. Aditif: TANPA DROP objek apa pun (ADR-008).

-- ===== 1. Tabel v9 =====

CREATE TABLE IF NOT EXISTS v9.community_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pengumuman_terbaru_idx
  ON v9.community_announcements (created_at DESC) WHERE active;

CREATE TABLE IF NOT EXISTS v9.community_agenda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  location text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS agenda_mendatang_idx
  ON v9.community_agenda (starts_at ASC) WHERE active;

CREATE TABLE IF NOT EXISTS v9.forum_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES v9.forum_topics (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('foto', 'dokumen', 'tautan')),
  asset_id uuid REFERENCES v9.file_assets (id) ON DELETE RESTRICT,
  title text NOT NULL,
  url text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lampiran_sumber_check CHECK (
    (kind = 'tautan' AND url IS NOT NULL AND asset_id IS NULL)
    OR (kind IN ('foto', 'dokumen') AND asset_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS lampiran_topik_idx
  ON v9.forum_attachments (topic_id, sort_order);

CREATE TABLE IF NOT EXISTS v9.community_social_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  action text NOT NULL
    CHECK (action IN ('ikuti_pengguna','berhenti_ikuti_pengguna','ikuti_kategori','berhenti_ikuti_kategori','favorit_profil','hapus_favorit_profil','lapor_akun')),
  target_kind text NOT NULL CHECK (target_kind IN ('pengguna','kategori','akun')),
  target_id uuid NOT NULL,
  target_label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS riwayat_sosial_user_idx
  ON v9.community_social_history (user_id, created_at DESC);

-- ===== 2. Backfill + Tahap A rename (di-guard: hanya saat legacy masih tabel) =====

DO $tahap_a_pengumuman$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'pengumuman' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.community_announcements (id, author_id, title, content, active, created_at)
    SELECT id, penulis_id, judul, isi, aktif, dibuat_pada
    FROM komunitas.pengumuman
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE komunitas.pengumuman RENAME TO pengumuman_arsip;
  END IF;
END
$tahap_a_pengumuman$;

DO $tahap_a_agenda$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'agenda' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.community_agenda (id, author_id, title, description, location,
      starts_at, ends_at, active, created_at)
    SELECT id, penulis_id, judul, deskripsi, lokasi,
      mulai_pada, selesai_pada, aktif, dibuat_pada
    FROM komunitas.agenda
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE komunitas.agenda RENAME TO agenda_arsip;
  END IF;
END
$tahap_a_agenda$;

DO $tahap_a_lampiran$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'lampiran' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.forum_attachments (id, topic_id, kind, asset_id, title, url, sort_order, created_at)
    SELECT id, topik_id, jenis, asset_id, judul, url, urutan, dibuat_pada
    FROM komunitas.lampiran
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE komunitas.lampiran RENAME TO lampiran_arsip;
  END IF;
END
$tahap_a_lampiran$;

DO $tahap_a_riwayat$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'riwayat_sosial' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.community_social_history (id, user_id, action, target_kind, target_id, target_label, created_at)
    SELECT id, user_id, aksi, target_jenis, target_id, target_label, dibuat_pada
    FROM komunitas.riwayat_sosial
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE komunitas.riwayat_sosial RENAME TO riwayat_sosial_arsip;
  END IF;
END
$tahap_a_riwayat$;

-- ===== 3. Cermin DUA ARAH (guard pg_trigger_depth() = 0 pada arah arsip→v9) =====

CREATE OR REPLACE FUNCTION v9.mirror_announcement_to_legacy()
RETURNS trigger AS $announcement_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.pengumuman_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.pengumuman_arsip (id, penulis_id, judul, isi, aktif, dibuat_pada)
  VALUES (NEW.id, NEW.author_id, NEW.title, NEW.content, NEW.active, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    penulis_id = EXCLUDED.penulis_id, judul = EXCLUDED.judul,
    isi = EXCLUDED.isi, aktif = EXCLUDED.aktif;
  RETURN NEW;
END;
$announcement_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_announcement_to_legacy ON v9.community_announcements;
CREATE TRIGGER mirror_announcement_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_announcements
FOR EACH ROW EXECUTE FUNCTION v9.mirror_announcement_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_announcement_from_legacy()
RETURNS trigger AS $announcement_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_announcements WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_announcements (id, author_id, title, content, active, created_at)
  VALUES (NEW.id, NEW.penulis_id, NEW.judul, NEW.isi, NEW.aktif, NEW.dibuat_pada)
  ON CONFLICT (id) DO UPDATE SET
    author_id = EXCLUDED.author_id, title = EXCLUDED.title,
    content = EXCLUDED.content, active = EXCLUDED.active;
  RETURN NEW;
END;
$announcement_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_announcement_from_legacy ON komunitas.pengumuman_arsip;
CREATE TRIGGER mirror_announcement_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.pengumuman_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_announcement_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_agenda_to_legacy()
RETURNS trigger AS $agenda_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.agenda_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.agenda_arsip (id, penulis_id, judul, deskripsi, lokasi,
    mulai_pada, selesai_pada, aktif, dibuat_pada)
  VALUES (NEW.id, NEW.author_id, NEW.title, NEW.description, NEW.location,
    NEW.starts_at, NEW.ends_at, NEW.active, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    penulis_id = EXCLUDED.penulis_id, judul = EXCLUDED.judul,
    deskripsi = EXCLUDED.deskripsi, lokasi = EXCLUDED.lokasi,
    mulai_pada = EXCLUDED.mulai_pada, selesai_pada = EXCLUDED.selesai_pada,
    aktif = EXCLUDED.aktif;
  RETURN NEW;
END;
$agenda_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_agenda_to_legacy ON v9.community_agenda;
CREATE TRIGGER mirror_agenda_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_agenda
FOR EACH ROW EXECUTE FUNCTION v9.mirror_agenda_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_agenda_from_legacy()
RETURNS trigger AS $agenda_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_agenda WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_agenda (id, author_id, title, description, location,
    starts_at, ends_at, active, created_at)
  VALUES (NEW.id, NEW.penulis_id, NEW.judul, NEW.deskripsi, NEW.lokasi,
    NEW.mulai_pada, NEW.selesai_pada, NEW.aktif, NEW.dibuat_pada)
  ON CONFLICT (id) DO UPDATE SET
    author_id = EXCLUDED.author_id, title = EXCLUDED.title,
    description = EXCLUDED.description, location = EXCLUDED.location,
    starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at,
    active = EXCLUDED.active;
  RETURN NEW;
END;
$agenda_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_agenda_from_legacy ON komunitas.agenda_arsip;
CREATE TRIGGER mirror_agenda_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.agenda_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_agenda_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_attachment_to_legacy()
RETURNS trigger AS $attachment_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.lampiran_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.lampiran_arsip (id, topik_id, jenis, asset_id, judul, url, urutan, dibuat_pada)
  VALUES (NEW.id, NEW.topic_id, NEW.kind, NEW.asset_id, NEW.title, NEW.url, NEW.sort_order, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    topik_id = EXCLUDED.topik_id, jenis = EXCLUDED.jenis,
    asset_id = EXCLUDED.asset_id, judul = EXCLUDED.judul,
    url = EXCLUDED.url, urutan = EXCLUDED.urutan;
  RETURN NEW;
END;
$attachment_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_attachment_to_legacy ON v9.forum_attachments;
CREATE TRIGGER mirror_attachment_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.forum_attachments
FOR EACH ROW EXECUTE FUNCTION v9.mirror_attachment_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_attachment_from_legacy()
RETURNS trigger AS $attachment_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.forum_attachments WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.forum_attachments (id, topic_id, kind, asset_id, title, url, sort_order, created_at)
  VALUES (NEW.id, NEW.topik_id, NEW.jenis, NEW.asset_id, NEW.judul, NEW.url, NEW.urutan, NEW.dibuat_pada)
  ON CONFLICT (id) DO UPDATE SET
    topic_id = EXCLUDED.topic_id, kind = EXCLUDED.kind,
    asset_id = EXCLUDED.asset_id, title = EXCLUDED.title,
    url = EXCLUDED.url, sort_order = EXCLUDED.sort_order;
  RETURN NEW;
END;
$attachment_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_attachment_from_legacy ON komunitas.lampiran_arsip;
CREATE TRIGGER mirror_attachment_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.lampiran_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_attachment_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_social_history_to_legacy()
RETURNS trigger AS $social_history_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.riwayat_sosial_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.riwayat_sosial_arsip (id, user_id, aksi, target_jenis, target_id, target_label, dibuat_pada)
  VALUES (NEW.id, NEW.user_id, NEW.action, NEW.target_kind, NEW.target_id, NEW.target_label, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    user_id = EXCLUDED.user_id, aksi = EXCLUDED.aksi,
    target_jenis = EXCLUDED.target_jenis, target_id = EXCLUDED.target_id,
    target_label = EXCLUDED.target_label;
  RETURN NEW;
END;
$social_history_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_social_history_to_legacy ON v9.community_social_history;
CREATE TRIGGER mirror_social_history_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_social_history
FOR EACH ROW EXECUTE FUNCTION v9.mirror_social_history_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_social_history_from_legacy()
RETURNS trigger AS $social_history_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_social_history WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_social_history (id, user_id, action, target_kind, target_id, target_label, created_at)
  VALUES (NEW.id, NEW.user_id, NEW.aksi, NEW.target_jenis, NEW.target_id, NEW.target_label, NEW.dibuat_pada)
  ON CONFLICT (id) DO UPDATE SET
    user_id = EXCLUDED.user_id, action = EXCLUDED.action,
    target_kind = EXCLUDED.target_kind, target_id = EXCLUDED.target_id,
    target_label = EXCLUDED.target_label;
  RETURN NEW;
END;
$social_history_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_social_history_from_legacy ON komunitas.riwayat_sosial_arsip;
CREATE TRIGGER mirror_social_history_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.riwayat_sosial_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_social_history_from_legacy();

-- ===== 4. VIEW baca (kunci kolom lama) + INSTEAD OF (polos, exception menggulung) =====

CREATE OR REPLACE VIEW komunitas.pengumuman AS
SELECT id, author_id AS penulis_id, title AS judul, content AS isi,
  active AS aktif, created_at AS dibuat_pada
FROM v9.community_announcements;

CREATE OR REPLACE FUNCTION v9.pengumuman_view_write()
RETURNS trigger AS $pengumuman_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.aktif := COALESCE(NEW.aktif, true);
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.community_announcements (id, author_id, title, content, active, created_at)
    VALUES (NEW.id, NEW.penulis_id, NEW.judul, NEW.isi, NEW.aktif, NEW.dibuat_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.community_announcements SET
      author_id = NEW.penulis_id, title = NEW.judul,
      content = NEW.isi, active = NEW.aktif, created_at = NEW.dibuat_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_announcements WHERE id = OLD.id;
  RETURN OLD;
END;
$pengumuman_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pengumuman_view_write ON komunitas.pengumuman;
CREATE TRIGGER pengumuman_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.pengumuman
FOR EACH ROW EXECUTE FUNCTION v9.pengumuman_view_write();

CREATE OR REPLACE VIEW komunitas.agenda AS
SELECT id, author_id AS penulis_id, title AS judul, description AS deskripsi,
  location AS lokasi, starts_at AS mulai_pada, ends_at AS selesai_pada,
  active AS aktif, created_at AS dibuat_pada
FROM v9.community_agenda;

CREATE OR REPLACE FUNCTION v9.agenda_view_write()
RETURNS trigger AS $agenda_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.aktif := COALESCE(NEW.aktif, true);
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.community_agenda (id, author_id, title, description, location,
      starts_at, ends_at, active, created_at)
    VALUES (NEW.id, NEW.penulis_id, NEW.judul, NEW.deskripsi, NEW.lokasi,
      NEW.mulai_pada, NEW.selesai_pada, NEW.aktif, NEW.dibuat_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.community_agenda SET
      author_id = NEW.penulis_id, title = NEW.judul,
      description = NEW.deskripsi, location = NEW.lokasi,
      starts_at = NEW.mulai_pada, ends_at = NEW.selesai_pada,
      active = NEW.aktif, created_at = NEW.dibuat_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_agenda WHERE id = OLD.id;
  RETURN OLD;
END;
$agenda_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS agenda_view_write ON komunitas.agenda;
CREATE TRIGGER agenda_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.agenda
FOR EACH ROW EXECUTE FUNCTION v9.agenda_view_write();

CREATE OR REPLACE VIEW komunitas.lampiran AS
SELECT id, topic_id AS topik_id, kind AS jenis, asset_id,
  title AS judul, url, sort_order AS urutan, created_at AS dibuat_pada
FROM v9.forum_attachments;

CREATE OR REPLACE FUNCTION v9.lampiran_view_write()
RETURNS trigger AS $lampiran_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.urutan := COALESCE(NEW.urutan, 0);
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.forum_attachments (id, topic_id, kind, asset_id, title, url, sort_order, created_at)
    VALUES (NEW.id, NEW.topik_id, NEW.jenis, NEW.asset_id, NEW.judul, NEW.url, NEW.urutan, NEW.dibuat_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.forum_attachments SET
      topic_id = NEW.topik_id, kind = NEW.jenis, asset_id = NEW.asset_id,
      title = NEW.judul, url = NEW.url, sort_order = NEW.urutan,
      created_at = NEW.dibuat_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.forum_attachments WHERE id = OLD.id;
  RETURN OLD;
END;
$lampiran_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS lampiran_view_write ON komunitas.lampiran;
CREATE TRIGGER lampiran_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.lampiran
FOR EACH ROW EXECUTE FUNCTION v9.lampiran_view_write();

CREATE OR REPLACE VIEW komunitas.riwayat_sosial AS
SELECT id, user_id, action AS aksi, target_kind AS target_jenis,
  target_id, target_label, created_at AS dibuat_pada
FROM v9.community_social_history;

CREATE OR REPLACE FUNCTION v9.riwayat_view_write()
RETURNS trigger AS $riwayat_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.target_label := COALESCE(NEW.target_label, '');
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.community_social_history (id, user_id, action, target_kind, target_id, target_label, created_at)
    VALUES (NEW.id, NEW.user_id, NEW.aksi, NEW.target_jenis, NEW.target_id, NEW.target_label, NEW.dibuat_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.community_social_history SET
      user_id = NEW.user_id, action = NEW.aksi,
      target_kind = NEW.target_jenis, target_id = NEW.target_id,
      target_label = NEW.target_label, created_at = NEW.dibuat_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_social_history WHERE id = OLD.id;
  RETURN OLD;
END;
$riwayat_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS riwayat_view_write ON komunitas.riwayat_sosial;
CREATE TRIGGER riwayat_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.riwayat_sosial
FOR EACH ROW EXECUTE FUNCTION v9.riwayat_view_write();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.pengumuman TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.agenda TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.lampiran TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.riwayat_sosial TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0127_v9_community_wadah_compat.sql', 'sha256:v9-community-wadah-compat-20261130')
ON CONFLICT (name) DO NOTHING;
