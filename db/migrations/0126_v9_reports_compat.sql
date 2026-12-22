-- 0126_v9_reports_compat.sql — V10 Fase 5 batch F: lapisan moderasi
-- (laporan + laporan_akun) Tahap A+B dalam satu migrasi ADR-008 MIGRATE.
--
--   komunitas.laporan      → v9.forum_reports
--   komunitas.laporan_akun → v9.community_account_reports
--
-- Pola sama dengan 0122–0125: backfill → arsip rename TANPA DROP → view
-- kunci kolom lama (kueri kode nol-ubah) → trigger INSTEAD OF → cermin
-- DUA ARAH ber-guard pg_trigger_depth(). Guard 0069 ikut pindah ke tabel
-- arsip (berlaku untuk tulis cermin), dan guard SETARA dipasang di tabel
-- v9 (aturan hidup permanen bersama data).
--
-- Catatan khusus klaster ini (berbeda dengan 0125):
--   * Situs INSERT komunitas.laporan (forum.ts, mobile forum actions)
--     BERGANTUNG pada exception unique_violation (catch nama index
--     `laporan_topik_pelapor_once` / `laporan_balasan_pelapor_once` →
--     "Anda sudah melaporkan konten ini"). Maka INSTEAD OF laporan TIDAK
--     menelan duplikat — exception digulungkan apa adanya (guard 0069 pun
--     tetap menggulung: "from another author only"). Index unik parsial di
--     sisi v9 diberi nama SAMA dengan sisi arsip agar pesan exception cocok
--     di kedua dunia.
--   * Situs komunitas.laporan_akun (komunitas.ts) memakai
--     `ON CONFLICT (pelapor_id, terlapor_id) WHERE status <> 'selesai'
--     DO NOTHING` — TIDAK sah pada view ber-INSTEAD OF → diubah ke
--     `WHERE NOT EXISTS (... AND status <> 'selesai')` (kompatibel tabel
--     mentah & view); INSTEAD OF laporan_akun MENELAN unique_violation
--     (semantik do-nothing + RETURNING kosong saat skip dipertahankan;
--     kode memakai hasil kosong itu untuk pesan "sudah terkirim").
--
-- Idempoten: backfill+rename di-guard relkind='r' (hanya saat legacy masih
-- tabel; aman dijalankan ulang), CREATE OR REPLACE, ON CONFLICT DO NOTHING.
-- Aditif: TANPA DROP objek apa pun (arsip rename TANPA DROP, ADR-008).

-- ===== 1. Tabel v9 =====

CREATE TABLE IF NOT EXISTS v9.forum_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid REFERENCES v9.forum_topics (id) ON DELETE CASCADE,
  reply_id uuid REFERENCES v9.forum_replies (id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  reason text NOT NULL,
  detail text,
  status text NOT NULL DEFAULT 'terbuka' CHECK (status IN ('terbuka', 'diproses', 'selesai')),
  handled_at timestamptz,
  handled_by uuid REFERENCES v9.user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (topic_id IS NOT NULL OR reply_id IS NOT NULL)
);

-- Nama index sengaja SAMA dengan sisi arsip (beda schema) — pesan
-- unique_violation tetap cocok dengan catch di kode di kedua dunia.
CREATE UNIQUE INDEX IF NOT EXISTS laporan_topik_pelapor_once
  ON v9.forum_reports (topic_id, reporter_id) WHERE topic_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS laporan_balasan_pelapor_once
  ON v9.forum_reports (reply_id, reporter_id) WHERE reply_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS v9.community_account_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  reported_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN (
    'spam_penipuan', 'konten_tidak_pantas', 'pemalsuan_identitas', 'pelecehan', 'lainnya'
  )),
  detail text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'terbuka' CHECK (status IN ('terbuka', 'diproses', 'selesai')),
  handled_at timestamptz,
  handled_by uuid REFERENCES v9.user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reporter_id <> reported_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS laporan_akun_pelapor_once
  ON v9.community_account_reports (reporter_id, reported_id) WHERE status <> 'selesai';
CREATE INDEX IF NOT EXISTS laporan_akun_terlapor_idx
  ON v9.community_account_reports (reported_id, created_at DESC);

-- ===== 2. Guard SETARA di tabel v9 (aturan 0069, kolom v9) =====

CREATE OR REPLACE FUNCTION v9.forum_report_guard()
RETURNS trigger AS $forum_report_guard$
DECLARE
  penulis uuid;
BEGIN
  IF NEW.topic_id IS NOT NULL THEN
    SELECT t.author_id INTO penulis FROM v9.forum_topics AS t WHERE t.id = NEW.topic_id;
  ELSE
    SELECT r.author_id INTO penulis FROM v9.forum_replies AS r WHERE r.id = NEW.reply_id;
  END IF;
  IF penulis IS NULL THEN
    RAISE EXCEPTION 'Report target no longer exists';
  END IF;
  IF penulis = NEW.reporter_id THEN
    RAISE EXCEPTION 'A registered user may report community content from another author only';
  END IF;
  RETURN NEW;
END;
$forum_report_guard$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS forum_report_guard ON v9.forum_reports;
CREATE TRIGGER forum_report_guard
  BEFORE INSERT ON v9.forum_reports
  FOR EACH ROW EXECUTE FUNCTION v9.forum_report_guard();

CREATE OR REPLACE FUNCTION v9.forum_report_review_guard()
RETURNS trigger AS $forum_report_review_guard$
DECLARE
  penulis uuid;
BEGIN
  IF NEW.status IN ('diproses', 'selesai') THEN
    IF NEW.handled_by IS NULL THEN
      RAISE EXCEPTION 'A report decision must record who handled it';
    END IF;
    IF NEW.handled_by = NEW.reporter_id THEN
      RAISE EXCEPTION 'A reporter may not review their own community report';
    END IF;
    IF NEW.topic_id IS NOT NULL THEN
      SELECT t.author_id INTO penulis FROM v9.forum_topics AS t WHERE t.id = NEW.topic_id;
    ELSE
      SELECT r.author_id INTO penulis FROM v9.forum_replies AS r WHERE r.id = NEW.reply_id;
    END IF;
    IF penulis = NEW.handled_by THEN
      RAISE EXCEPTION 'Moderator may not handle reports on their own community content';
    END IF;
  END IF;
  RETURN NEW;
END;
$forum_report_review_guard$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS forum_report_review_guard ON v9.forum_reports;
CREATE TRIGGER forum_report_review_guard
  BEFORE UPDATE ON v9.forum_reports
  FOR EACH ROW EXECUTE FUNCTION v9.forum_report_review_guard();

-- ===== 3. Backfill + Tahap A rename (di-guard: hanya saat legacy masih tabel) =====

DO $tahap_a_forum_reports$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'laporan' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.forum_reports (id, topic_id, reply_id, reporter_id, reason, detail,
      status, handled_at, handled_by, created_at)
    SELECT id, topik_id, balasan_id, pelapor_id, alasan, detail,
      status, ditindak_pada, ditindak_oleh, dibuat_pada
    FROM komunitas.laporan
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE komunitas.laporan RENAME TO laporan_arsip;
  END IF;
END
$tahap_a_forum_reports$;

DO $tahap_a_account_reports$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'komunitas' AND c.relname = 'laporan_akun' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.community_account_reports (id, reporter_id, reported_id, reason, detail,
      status, handled_at, handled_by, created_at)
    SELECT id, pelapor_id, terlapor_id, alasan, detail,
      status, ditindak_pada, ditindak_oleh, dibuat_pada
    FROM komunitas.laporan_akun
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE komunitas.laporan_akun RENAME TO laporan_akun_arsip;
  END IF;
END
$tahap_a_account_reports$;

-- ===== 4. Cermin DUA ARAH (guard pg_trigger_depth() = 0 pada arah arsip→v9) =====

CREATE OR REPLACE FUNCTION v9.mirror_forum_report_to_legacy()
RETURNS trigger AS $forum_report_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.laporan_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.laporan_arsip (id, topik_id, balasan_id, pelapor_id, alasan, detail,
    status, ditindak_pada, ditindak_oleh, dibuat_pada)
  VALUES (NEW.id, NEW.topic_id, NEW.reply_id, NEW.reporter_id, NEW.reason, NEW.detail,
    NEW.status, NEW.handled_at, NEW.handled_by, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    topik_id = EXCLUDED.topik_id, balasan_id = EXCLUDED.balasan_id,
    pelapor_id = EXCLUDED.pelapor_id, alasan = EXCLUDED.alasan,
    detail = EXCLUDED.detail, status = EXCLUDED.status,
    ditindak_pada = EXCLUDED.ditindak_pada, ditindak_oleh = EXCLUDED.ditindak_oleh;
  RETURN NEW;
END;
$forum_report_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_report_to_legacy ON v9.forum_reports;
CREATE TRIGGER mirror_forum_report_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.forum_reports
FOR EACH ROW EXECUTE FUNCTION v9.mirror_forum_report_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_forum_report_from_legacy()
RETURNS trigger AS $forum_report_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.forum_reports WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.forum_reports (id, topic_id, reply_id, reporter_id, reason, detail,
    status, handled_at, handled_by, created_at)
  VALUES (NEW.id, NEW.topik_id, NEW.balasan_id, NEW.pelapor_id, NEW.alasan, NEW.detail,
    NEW.status, NEW.ditindak_pada, NEW.ditindak_oleh, NEW.dibuat_pada)
  ON CONFLICT (id) DO UPDATE SET
    topic_id = EXCLUDED.topic_id, reply_id = EXCLUDED.reply_id,
    reporter_id = EXCLUDED.reporter_id, reason = EXCLUDED.reason,
    detail = EXCLUDED.detail, status = EXCLUDED.status,
    handled_at = EXCLUDED.handled_at, handled_by = EXCLUDED.handled_by;
  RETURN NEW;
END;
$forum_report_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_forum_report_from_legacy ON komunitas.laporan_arsip;
CREATE TRIGGER mirror_forum_report_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.laporan_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_forum_report_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_account_report_to_legacy()
RETURNS trigger AS $account_report_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM komunitas.laporan_akun_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO komunitas.laporan_akun_arsip (id, pelapor_id, terlapor_id, alasan, detail,
    status, ditindak_pada, ditindak_oleh, dibuat_pada)
  VALUES (NEW.id, NEW.reporter_id, NEW.reported_id, NEW.reason, NEW.detail,
    NEW.status, NEW.handled_at, NEW.handled_by, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    pelapor_id = EXCLUDED.pelapor_id, terlapor_id = EXCLUDED.terlapor_id,
    alasan = EXCLUDED.alasan, detail = EXCLUDED.detail,
    status = EXCLUDED.status, ditindak_pada = EXCLUDED.ditindak_pada,
    ditindak_oleh = EXCLUDED.ditindak_oleh;
  RETURN NEW;
END;
$account_report_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_account_report_to_legacy ON v9.community_account_reports;
CREATE TRIGGER mirror_account_report_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.community_account_reports
FOR EACH ROW EXECUTE FUNCTION v9.mirror_account_report_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_account_report_from_legacy()
RETURNS trigger AS $account_report_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.community_account_reports WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.community_account_reports (id, reporter_id, reported_id, reason, detail,
    status, handled_at, handled_by, created_at)
  VALUES (NEW.id, NEW.pelapor_id, NEW.terlapor_id, NEW.alasan, NEW.detail,
    NEW.status, NEW.ditindak_pada, NEW.ditindak_oleh, NEW.dibuat_pada)
  ON CONFLICT (id) DO UPDATE SET
    reporter_id = EXCLUDED.reporter_id, reported_id = EXCLUDED.reported_id,
    reason = EXCLUDED.reason, detail = EXCLUDED.detail,
    status = EXCLUDED.status, handled_at = EXCLUDED.handled_at,
    handled_by = EXCLUDED.handled_by;
  RETURN NEW;
END;
$account_report_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_account_report_from_legacy ON komunitas.laporan_akun_arsip;
CREATE TRIGGER mirror_account_report_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON komunitas.laporan_akun_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_account_report_from_legacy();

-- ===== 5. VIEW baca (kunci kolom lama) + INSTEAD OF =====
-- laporan: TIDAK menelan duplikat/guard (kontrak exception kode).
-- laporan_akun: MENELAN unique_violation (kontrak do-nothing kode).

CREATE OR REPLACE VIEW komunitas.laporan AS
SELECT id, topic_id AS topik_id, reply_id AS balasan_id, reporter_id AS pelapor_id,
  reason AS alasan, detail, status, handled_at AS ditindak_pada,
  handled_by AS ditindak_oleh, created_at AS dibuat_pada
FROM v9.forum_reports;

CREATE OR REPLACE FUNCTION v9.laporan_view_write()
RETURNS trigger AS $laporan_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.forum_reports (id, topic_id, reply_id, reporter_id, reason, detail,
      status, handled_at, handled_by, created_at)
    VALUES (NEW.id, NEW.topik_id, NEW.balasan_id, NEW.pelapor_id, NEW.alasan, NEW.detail,
      COALESCE(NEW.status, 'terbuka'), NEW.ditindak_pada, NEW.ditindak_oleh, NEW.dibuat_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.forum_reports SET
      topic_id = NEW.topik_id, reply_id = NEW.balasan_id,
      reporter_id = NEW.pelapor_id, reason = NEW.alasan,
      detail = NEW.detail, status = NEW.status,
      handled_at = NEW.ditindak_pada, handled_by = NEW.ditindak_oleh,
      created_at = NEW.dibuat_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.forum_reports WHERE id = OLD.id;
  RETURN OLD;
END;
$laporan_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS laporan_view_write ON komunitas.laporan;
CREATE TRIGGER laporan_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.laporan
FOR EACH ROW EXECUTE FUNCTION v9.laporan_view_write();

CREATE OR REPLACE VIEW komunitas.laporan_akun AS
SELECT id, reporter_id AS pelapor_id, reported_id AS terlapor_id,
  reason AS alasan, detail, status, handled_at AS ditindak_pada,
  handled_by AS ditindak_oleh, created_at AS dibuat_pada
FROM v9.community_account_reports;

CREATE OR REPLACE FUNCTION v9.laporan_akun_view_write()
RETURNS trigger AS $laporan_akun_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.detail := COALESCE(NEW.detail, '');
    NEW.status := COALESCE(NEW.status, 'terbuka');
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    BEGIN
      INSERT INTO v9.community_account_reports (id, reporter_id, reported_id, reason, detail,
        status, handled_at, handled_by, created_at)
      VALUES (NEW.id, NEW.pelapor_id, NEW.terlapor_id, NEW.alasan, NEW.detail,
        NEW.status, NEW.ditindak_pada, NEW.ditindak_oleh, NEW.dibuat_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.community_account_reports SET
      reporter_id = NEW.pelapor_id, reported_id = NEW.terlapor_id,
      reason = NEW.alasan, detail = NEW.detail, status = NEW.status,
      handled_at = NEW.ditindak_pada, handled_by = NEW.ditindak_oleh,
      created_at = NEW.dibuat_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.community_account_reports WHERE id = OLD.id;
  RETURN OLD;
END;
$laporan_akun_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS laporan_akun_view_write ON komunitas.laporan_akun;
CREATE TRIGGER laporan_akun_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON komunitas.laporan_akun
FOR EACH ROW EXECUTE FUNCTION v9.laporan_akun_view_write();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.laporan TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE komunitas.laporan_akun TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0126_v9_reports_compat.sql', 'sha256:v9-reports-compat-20261130')
ON CONFLICT (name) DO NOTHING;
