-- 0128_v9_messages_trunk_compat.sql — V10 Fase 5 batch H: batang modul
-- PESAN Tahap A+B dalam satu migrasi ADR-008 MIGRATE (6 dari 14 tabel).
--
--   pesan.percakapan → v9.messages_threads
--   pesan.peserta    → v9.messages_participants
--   pesan.pesan      → v9.messages
--   pesan.pembaca    → v9.messages_reads
--   pesan.lampiran   → v9.messages_attachments
--   pesan.sembunyi   → v9.messages_hidden
--
-- Pola sama dengan 0122–0127: backfill → arsip rename TANPA DROP → view
-- kunci kolom lama (kueri kode nol-ubah) → trigger INSTEAD OF → cermin
-- DUA ARAH ber-guard pg_trigger_depth(). Tidak ada trigger/guard legacy di
-- pesan.* (diperiksa).
--
-- Catatan khusus klaster ini — DUA jenis kontrak tulis (diperiksa per situs):
--   * 8 situs `ON CONFLICT ... DO NOTHING` (percakapan kunci_unik pribadi,
--     peserta, pembaca) → diubah ke `SELECT ... WHERE NOT EXISTS` (kompatibel
--     tabel mentah & view; RETURNING kosong saat skip dipertahankan — dipakai
--     pola "pastikan percakapan" yang jatuh ke SELECT pemenang). Trigger
--     INSTEAD OF percakapan/peserta/pembaca MENELAN unique_violation
--     (pengaman balap; pesan/lampiran/sembunyi TIDAK — exception menggulung
--     seperti perilaku tabel mentah).
--   * 3 situs `ON CONFLICT ... DO UPDATE` (rejoin anggota, tanda-baca,
--     sinkron anggota grup) → diubah ke CTE `UPDATE ... lalu INSERT ... WHERE
--     NOT EXISTS` dalam satu pernyataan (semantik upsert identik: baris ada =
--     diperbarui kolom yang sama persis; baris baru = INSERT; termasuk sifat
--     khas `dibaca_pada = COALESCE(lama, now())` dan `bergabung_pada` yang
--     disegarkan setiap panggilan).
--
-- Idempoten: backfill+rename di-guard relkind='r', CREATE OR REPLACE,
-- ON CONFLICT DO NOTHING. Aditif: TANPA DROP objek apa pun (ADR-008).

-- ===== 1. Tabel v9 =====

CREATE TABLE IF NOT EXISTS v9.messages_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('pribadi', 'grup', 'komunitas')),
  title text,
  photo_asset_id uuid REFERENCES v9.file_assets (id) ON DELETE SET NULL,
  unique_key text,
  created_by uuid NOT NULL REFERENCES v9.user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz,
  sector text,
  CONSTRAINT percakapan_check CHECK (
    (kind = 'grup' AND unique_key IS NULL)
    OR (kind = 'pribadi' AND unique_key IS NOT NULL)
    OR (kind = 'komunitas' AND unique_key IS NOT NULL)
  ),
  CHECK (title IS NULL OR length(btrim(title)) BETWEEN 1 AND 120),
  CONSTRAINT percakapan_bidang_check CHECK (
    sector IS NULL OR (sector IN ('organisasi', 'pertanian', 'pelatihan', 'usaha') AND kind = 'grup')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS percakapan_pribadi_unik_idx
  ON v9.messages_threads (unique_key) WHERE kind = 'pribadi';
CREATE UNIQUE INDEX IF NOT EXISTS pesan_percakapan_komunitas_unik
  ON v9.messages_threads (unique_key) WHERE kind = 'komunitas';
CREATE UNIQUE INDEX IF NOT EXISTS percakapan_bidang_unik_idx
  ON v9.messages_threads (sector) WHERE sector IS NOT NULL;
CREATE INDEX IF NOT EXISTS percakapan_terakhir_idx
  ON v9.messages_threads (last_message_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS v9.messages_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES v9.messages_threads (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'anggota' CHECK (role IN ('anggota', 'admin')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  last_read_at timestamptz,
  archived_at timestamptz,
  muted_at timestamptz,
  active_at timestamptz NOT NULL DEFAULT now(),
  typing_at timestamptz,
  UNIQUE (thread_id, user_id)
);

CREATE INDEX IF NOT EXISTS peserta_user_aktif_idx
  ON v9.messages_participants (user_id) WHERE left_at IS NULL;

CREATE TABLE IF NOT EXISTS v9.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES v9.messages_threads (id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES v9.user_accounts (id),
  kind text NOT NULL DEFAULT 'teks' CHECK (kind IN ('teks', 'gambar', 'dokumen', 'sistem', 'suara')),
  content text NOT NULL DEFAULT '',
  reply_to_id uuid REFERENCES v9.messages (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  withdrawn_at timestamptz,
  forwarded_from_id uuid REFERENCES v9.messages (id) ON DELETE SET NULL,
  forwarded_from_name text,
  CHECK (length(content) <= 4000)
);

CREATE INDEX IF NOT EXISTS pesan_perca_waktu_idx
  ON v9.messages (thread_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS pesan_pengirim_idx
  ON v9.messages (sender_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.messages_reads (
  message_id uuid NOT NULL REFERENCES v9.messages (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  delivered_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  PRIMARY KEY (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS pesan_pembaca_user_idx ON v9.messages_reads (user_id, read_at);

CREATE TABLE IF NOT EXISTS v9.messages_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES v9.messages (id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES v9.file_assets (id) ON DELETE RESTRICT,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 3145728),
  UNIQUE (message_id, asset_id),
  CHECK (length(btrim(file_name)) BETWEEN 1 AND 180)
);

CREATE INDEX IF NOT EXISTS pesan_lampiran_asset_idx ON v9.messages_attachments (asset_id);

CREATE TABLE IF NOT EXISTS v9.messages_hidden (
  message_id uuid NOT NULL REFERENCES v9.messages (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

-- ===== 2. Backfill + Tahap A rename (di-guard: hanya saat legacy masih tabel) =====

DO $tahap_a_threads$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'percakapan' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_threads (id, kind, title, photo_asset_id, unique_key,
      created_by, created_at, updated_at, last_message_at, sector)
    SELECT id, jenis, judul, foto_asset_id, kunci_unik,
      dibuat_oleh, dibuat_pada, diperbarui_pada, terakhir_pesan_pada, bidang
    FROM pesan.percakapan
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE pesan.percakapan RENAME TO percakapan_arsip;
  END IF;
END
$tahap_a_threads$;

DO $tahap_a_participants$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'peserta' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_participants (id, thread_id, user_id, role, joined_at,
      left_at, last_read_at, archived_at, muted_at, active_at, typing_at)
    SELECT id, percakapan_id, user_id, peran, bergabung_pada,
      keluar_pada, terakhir_baca_pada, arsip_pada, bisu_pada, aktif_pada, mengetik_pada
    FROM pesan.peserta
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE pesan.peserta RENAME TO peserta_arsip;
  END IF;
END
$tahap_a_participants$;

DO $tahap_a_messages$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'pesan' AND c.relkind = 'r'
  ) THEN
    -- Urut waktu: balas_ke_id/teruskan_dari_id menunjuk pesan lebih dulu.
    INSERT INTO v9.messages (id, thread_id, sender_id, kind, content, reply_to_id,
      created_at, edited_at, deleted_at, withdrawn_at,
      forwarded_from_id, forwarded_from_name)
    SELECT id, percakapan_id, pengirim_id, jenis, isi, balas_ke_id,
      dibuat_pada, diubah_pada, dihapus_pada, ditarik_pada,
      teruskan_dari_id, teruskan_dari_nama
    FROM pesan.pesan
    ORDER BY dibuat_pada ASC, id ASC
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE pesan.pesan RENAME TO pesan_arsip;
  END IF;
END
$tahap_a_messages$;

DO $tahap_a_reads$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'pembaca' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_reads (message_id, user_id, delivered_at, read_at)
    SELECT pesan_id, user_id, terkirim_pada, dibaca_pada
    FROM pesan.pembaca
    ON CONFLICT (message_id, user_id) DO NOTHING;
    ALTER TABLE pesan.pembaca RENAME TO pembaca_arsip;
  END IF;
END
$tahap_a_reads$;

DO $tahap_a_attachments$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'lampiran' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_attachments (id, message_id, asset_id, file_name, mime_type, size_bytes)
    SELECT id, pesan_id, asset_id, nama_berkas, mime_type, ukuran
    FROM pesan.lampiran
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE pesan.lampiran RENAME TO lampiran_arsip;
  END IF;
END
$tahap_a_attachments$;

DO $tahap_a_hidden$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'sembunyi' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_hidden (message_id, user_id, created_at)
    SELECT pesan_id, user_id, dibuat_pada
    FROM pesan.sembunyi
    ON CONFLICT (message_id, user_id) DO NOTHING;
    ALTER TABLE pesan.sembunyi RENAME TO sembunyi_arsip;
  END IF;
END
$tahap_a_hidden$;

-- ===== 3. Cermin DUA ARAH (guard pg_trigger_depth() = 0 pada arah arsip→v9) =====

CREATE OR REPLACE FUNCTION v9.mirror_thread_to_legacy()
RETURNS trigger AS $thread_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.percakapan_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.percakapan_arsip (id, jenis, judul, foto_asset_id, kunci_unik,
    dibuat_oleh, dibuat_pada, diperbarui_pada, terakhir_pesan_pada, bidang)
  VALUES (NEW.id, NEW.kind, NEW.title, NEW.photo_asset_id, NEW.unique_key,
    NEW.created_by, NEW.created_at, NEW.updated_at, NEW.last_message_at, NEW.sector)
  ON CONFLICT (id) DO UPDATE SET
    jenis = EXCLUDED.jenis, judul = EXCLUDED.judul,
    foto_asset_id = EXCLUDED.foto_asset_id, kunci_unik = EXCLUDED.kunci_unik,
    diperbarui_pada = EXCLUDED.diperbarui_pada,
    terakhir_pesan_pada = EXCLUDED.terakhir_pesan_pada, bidang = EXCLUDED.bidang;
  RETURN NEW;
END;
$thread_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_thread_to_legacy ON v9.messages_threads;
CREATE TRIGGER mirror_thread_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_threads
FOR EACH ROW EXECUTE FUNCTION v9.mirror_thread_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_thread_from_legacy()
RETURNS trigger AS $thread_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_threads WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_threads (id, kind, title, photo_asset_id, unique_key,
    created_by, created_at, updated_at, last_message_at, sector)
  VALUES (NEW.id, NEW.jenis, NEW.judul, NEW.foto_asset_id, NEW.kunci_unik,
    NEW.dibuat_oleh, NEW.dibuat_pada, NEW.diperbarui_pada, NEW.terakhir_pesan_pada, NEW.bidang)
  ON CONFLICT (id) DO UPDATE SET
    kind = EXCLUDED.kind, title = EXCLUDED.title,
    photo_asset_id = EXCLUDED.photo_asset_id, unique_key = EXCLUDED.unique_key,
    updated_at = EXCLUDED.updated_at,
    last_message_at = EXCLUDED.last_message_at, sector = EXCLUDED.sector;
  RETURN NEW;
END;
$thread_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_thread_from_legacy ON pesan.percakapan_arsip;
CREATE TRIGGER mirror_thread_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.percakapan_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_thread_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_participant_to_legacy()
RETURNS trigger AS $participant_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.peserta_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.peserta_arsip (id, percakapan_id, user_id, peran, bergabung_pada,
    keluar_pada, terakhir_baca_pada, arsip_pada, bisu_pada, aktif_pada, mengetik_pada)
  VALUES (NEW.id, NEW.thread_id, NEW.user_id, NEW.role, NEW.joined_at,
    NEW.left_at, NEW.last_read_at, NEW.archived_at, NEW.muted_at, NEW.active_at, NEW.typing_at)
  ON CONFLICT (id) DO UPDATE SET
    peran = EXCLUDED.peran, bergabung_pada = EXCLUDED.bergabung_pada,
    keluar_pada = EXCLUDED.keluar_pada, terakhir_baca_pada = EXCLUDED.terakhir_baca_pada,
    arsip_pada = EXCLUDED.arsip_pada, bisu_pada = EXCLUDED.bisu_pada,
    aktif_pada = EXCLUDED.aktif_pada, mengetik_pada = EXCLUDED.mengetik_pada;
  RETURN NEW;
END;
$participant_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_participant_to_legacy ON v9.messages_participants;
CREATE TRIGGER mirror_participant_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_participants
FOR EACH ROW EXECUTE FUNCTION v9.mirror_participant_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_participant_from_legacy()
RETURNS trigger AS $participant_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_participants WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_participants (id, thread_id, user_id, role, joined_at,
    left_at, last_read_at, archived_at, muted_at, active_at, typing_at)
  VALUES (NEW.id, NEW.percakapan_id, NEW.user_id, NEW.peran, NEW.bergabung_pada,
    NEW.keluar_pada, NEW.terakhir_baca_pada, NEW.arsip_pada, NEW.bisu_pada, NEW.aktif_pada, NEW.mengetik_pada)
  ON CONFLICT (id) DO UPDATE SET
    role = EXCLUDED.role, joined_at = EXCLUDED.joined_at,
    left_at = EXCLUDED.left_at, last_read_at = EXCLUDED.last_read_at,
    archived_at = EXCLUDED.archived_at, muted_at = EXCLUDED.muted_at,
    active_at = EXCLUDED.active_at, typing_at = EXCLUDED.typing_at;
  RETURN NEW;
END;
$participant_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_participant_from_legacy ON pesan.peserta_arsip;
CREATE TRIGGER mirror_participant_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.peserta_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_participant_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_message_to_legacy()
RETURNS trigger AS $message_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.pesan_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.pesan_arsip (id, percakapan_id, pengirim_id, jenis, isi, balas_ke_id,
    dibuat_pada, diubah_pada, dihapus_pada, ditarik_pada,
    teruskan_dari_id, teruskan_dari_nama)
  VALUES (NEW.id, NEW.thread_id, NEW.sender_id, NEW.kind, NEW.content, NEW.reply_to_id,
    NEW.created_at, NEW.edited_at, NEW.deleted_at, NEW.withdrawn_at,
    NEW.forwarded_from_id, NEW.forwarded_from_name)
  ON CONFLICT (id) DO UPDATE SET
    jenis = EXCLUDED.jenis, isi = EXCLUDED.isi, balas_ke_id = EXCLUDED.balas_ke_id,
    diubah_pada = EXCLUDED.diubah_pada, dihapus_pada = EXCLUDED.dihapus_pada,
    ditarik_pada = EXCLUDED.ditarik_pada,
    teruskan_dari_id = EXCLUDED.teruskan_dari_id, teruskan_dari_nama = EXCLUDED.teruskan_dari_nama;
  RETURN NEW;
END;
$message_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_message_to_legacy ON v9.messages;
CREATE TRIGGER mirror_message_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages
FOR EACH ROW EXECUTE FUNCTION v9.mirror_message_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_message_from_legacy()
RETURNS trigger AS $message_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages (id, thread_id, sender_id, kind, content, reply_to_id,
    created_at, edited_at, deleted_at, withdrawn_at,
    forwarded_from_id, forwarded_from_name)
  VALUES (NEW.id, NEW.percakapan_id, NEW.pengirim_id, NEW.jenis, NEW.isi, NEW.balas_ke_id,
    NEW.dibuat_pada, NEW.diubah_pada, NEW.dihapus_pada, NEW.ditarik_pada,
    NEW.teruskan_dari_id, NEW.teruskan_dari_nama)
  ON CONFLICT (id) DO UPDATE SET
    kind = EXCLUDED.kind, content = EXCLUDED.content, reply_to_id = EXCLUDED.reply_to_id,
    edited_at = EXCLUDED.edited_at, deleted_at = EXCLUDED.deleted_at,
    withdrawn_at = EXCLUDED.withdrawn_at,
    forwarded_from_id = EXCLUDED.forwarded_from_id, forwarded_from_name = EXCLUDED.forwarded_from_name;
  RETURN NEW;
END;
$message_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_message_from_legacy ON pesan.pesan_arsip;
CREATE TRIGGER mirror_message_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.pesan_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_message_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_read_to_legacy()
RETURNS trigger AS $read_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.pembaca_arsip WHERE pesan_id = OLD.message_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.pembaca_arsip (pesan_id, user_id, terkirim_pada, dibaca_pada)
  VALUES (NEW.message_id, NEW.user_id, NEW.delivered_at, NEW.read_at)
  ON CONFLICT (pesan_id, user_id) DO UPDATE SET dibaca_pada = EXCLUDED.dibaca_pada;
  RETURN NEW;
END;
$read_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_read_to_legacy ON v9.messages_reads;
CREATE TRIGGER mirror_read_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_reads
FOR EACH ROW EXECUTE FUNCTION v9.mirror_read_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_read_from_legacy()
RETURNS trigger AS $read_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_reads WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_reads (message_id, user_id, delivered_at, read_at)
  VALUES (NEW.pesan_id, NEW.user_id, NEW.terkirim_pada, NEW.dibaca_pada)
  ON CONFLICT (message_id, user_id) DO UPDATE SET read_at = EXCLUDED.read_at;
  RETURN NEW;
END;
$read_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_read_from_legacy ON pesan.pembaca_arsip;
CREATE TRIGGER mirror_read_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.pembaca_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_read_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_attachment_to_legacy()
RETURNS trigger AS $attachment_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.lampiran_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.lampiran_arsip (id, pesan_id, asset_id, nama_berkas, mime_type, ukuran)
  VALUES (NEW.id, NEW.message_id, NEW.asset_id, NEW.file_name, NEW.mime_type, NEW.size_bytes)
  ON CONFLICT (id) DO UPDATE SET
    nama_berkas = EXCLUDED.nama_berkas, mime_type = EXCLUDED.mime_type,
    ukuran = EXCLUDED.ukuran;
  RETURN NEW;
END;
$attachment_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_attachment_to_legacy ON v9.messages_attachments;
CREATE TRIGGER mirror_attachment_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_attachments
FOR EACH ROW EXECUTE FUNCTION v9.mirror_attachment_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_attachment_from_legacy()
RETURNS trigger AS $attachment_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_attachments WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_attachments (id, message_id, asset_id, file_name, mime_type, size_bytes)
  VALUES (NEW.id, NEW.pesan_id, NEW.asset_id, NEW.nama_berkas, NEW.mime_type, NEW.ukuran)
  ON CONFLICT (id) DO UPDATE SET
    file_name = EXCLUDED.file_name, mime_type = EXCLUDED.mime_type,
    size_bytes = EXCLUDED.size_bytes;
  RETURN NEW;
END;
$attachment_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_attachment_from_legacy ON pesan.lampiran_arsip;
CREATE TRIGGER mirror_attachment_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.lampiran_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_attachment_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_hidden_to_legacy()
RETURNS trigger AS $hidden_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.sembunyi_arsip WHERE pesan_id = OLD.message_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.sembunyi_arsip (pesan_id, user_id, dibuat_pada)
  VALUES (NEW.message_id, NEW.user_id, NEW.created_at)
  ON CONFLICT (pesan_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$hidden_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_hidden_to_legacy ON v9.messages_hidden;
CREATE TRIGGER mirror_hidden_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_hidden
FOR EACH ROW EXECUTE FUNCTION v9.mirror_hidden_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_hidden_from_legacy()
RETURNS trigger AS $hidden_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_hidden WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_hidden (message_id, user_id, created_at)
  VALUES (NEW.pesan_id, NEW.user_id, NEW.dibuat_pada)
  ON CONFLICT (message_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$hidden_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_hidden_from_legacy ON pesan.sembunyi_arsip;
CREATE TRIGGER mirror_hidden_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.sembunyi_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_hidden_from_legacy();

-- ===== 4. VIEW baca (kunci kolom lama) + INSTEAD OF =====
-- Telan unique_violation: percakapan (kunci_unik pribadi/komunitas/bidang),
-- peserta (pasangan thread+user), pembaca (PK pesan+user) — kontrak do-nothing
-- situs kode + pengaman balap. Pesan/lampiran/sembunyi: exception menggulung
-- (sama dengan tabel mentah).

CREATE OR REPLACE VIEW pesan.percakapan AS
SELECT id, kind AS jenis, title AS judul, photo_asset_id AS foto_asset_id,
  unique_key AS kunci_unik, created_by AS dibuat_oleh, created_at AS dibuat_pada,
  updated_at AS diperbarui_pada, last_message_at AS terakhir_pesan_pada, sector AS bidang
FROM v9.messages_threads;

CREATE OR REPLACE FUNCTION v9.percakapan_view_write()
RETURNS trigger AS $percakapan_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    NEW.diperbarui_pada := COALESCE(NEW.diperbarui_pada, now());
    BEGIN
      INSERT INTO v9.messages_threads (id, kind, title, photo_asset_id, unique_key,
        created_by, created_at, updated_at, last_message_at, sector)
      VALUES (NEW.id, NEW.jenis, NEW.judul, NEW.foto_asset_id, NEW.kunci_unik,
        NEW.dibuat_oleh, NEW.dibuat_pada, NEW.diperbarui_pada, NEW.terakhir_pesan_pada, NEW.bidang);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_threads SET
      kind = NEW.jenis, title = NEW.judul, photo_asset_id = NEW.foto_asset_id,
      unique_key = NEW.kunci_unik, created_by = NEW.dibuat_oleh,
      created_at = NEW.dibuat_pada, updated_at = NEW.diperbarui_pada,
      last_message_at = NEW.terakhir_pesan_pada, sector = NEW.bidang
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_threads WHERE id = OLD.id;
  RETURN OLD;
END;
$percakapan_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS percakapan_view_write ON pesan.percakapan;
CREATE TRIGGER percakapan_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.percakapan
FOR EACH ROW EXECUTE FUNCTION v9.percakapan_view_write();

CREATE OR REPLACE VIEW pesan.peserta AS
SELECT id, thread_id AS percakapan_id, user_id, role AS peran, joined_at AS bergabung_pada,
  left_at AS keluar_pada, last_read_at AS terakhir_baca_pada, archived_at AS arsip_pada,
  muted_at AS bisu_pada, active_at AS aktif_pada, typing_at AS mengetik_pada
FROM v9.messages_participants;

CREATE OR REPLACE FUNCTION v9.peserta_view_write()
RETURNS trigger AS $peserta_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.peran := COALESCE(NEW.peran, 'anggota');
    NEW.bergabung_pada := COALESCE(NEW.bergabung_pada, now());
    NEW.aktif_pada := COALESCE(NEW.aktif_pada, now());
    BEGIN
      INSERT INTO v9.messages_participants (id, thread_id, user_id, role, joined_at,
        left_at, last_read_at, archived_at, muted_at, active_at, typing_at)
      VALUES (NEW.id, NEW.percakapan_id, NEW.user_id, NEW.peran, NEW.bergabung_pada,
        NEW.keluar_pada, NEW.terakhir_baca_pada, NEW.arsip_pada, NEW.bisu_pada, NEW.aktif_pada, NEW.mengetik_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_participants SET
      thread_id = NEW.percakapan_id, user_id = NEW.user_id, role = NEW.peran,
      joined_at = NEW.bergabung_pada, left_at = NEW.keluar_pada,
      last_read_at = NEW.terakhir_baca_pada, archived_at = NEW.arsip_pada,
      muted_at = NEW.bisu_pada, active_at = NEW.aktif_pada, typing_at = NEW.mengetik_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_participants WHERE id = OLD.id;
  RETURN OLD;
END;
$peserta_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS peserta_view_write ON pesan.peserta;
CREATE TRIGGER peserta_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.peserta
FOR EACH ROW EXECUTE FUNCTION v9.peserta_view_write();

CREATE OR REPLACE VIEW pesan.pesan AS
SELECT id, thread_id AS percakapan_id, sender_id AS pengirim_id, kind AS jenis,
  content AS isi, reply_to_id AS balas_ke_id, created_at AS dibuat_pada,
  edited_at AS diubah_pada, deleted_at AS dihapus_pada, withdrawn_at AS ditarik_pada,
  forwarded_from_id AS teruskan_dari_id, forwarded_from_name AS teruskan_dari_nama
FROM v9.messages;

CREATE OR REPLACE FUNCTION v9.pesan_view_write()
RETURNS trigger AS $pesan_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.jenis := COALESCE(NEW.jenis, 'teks');
    NEW.isi := COALESCE(NEW.isi, '');
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.messages (id, thread_id, sender_id, kind, content, reply_to_id,
      created_at, edited_at, deleted_at, withdrawn_at,
      forwarded_from_id, forwarded_from_name)
    VALUES (NEW.id, NEW.percakapan_id, NEW.pengirim_id, NEW.jenis, NEW.isi, NEW.balas_ke_id,
      NEW.dibuat_pada, NEW.diubah_pada, NEW.dihapus_pada, NEW.ditarik_pada,
      NEW.teruskan_dari_id, NEW.teruskan_dari_nama);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages SET
      thread_id = NEW.percakapan_id, sender_id = NEW.pengirim_id, kind = NEW.jenis,
      content = NEW.isi, reply_to_id = NEW.balas_ke_id, created_at = NEW.dibuat_pada,
      edited_at = NEW.diubah_pada, deleted_at = NEW.dihapus_pada,
      withdrawn_at = NEW.ditarik_pada, forwarded_from_id = NEW.teruskan_dari_id,
      forwarded_from_name = NEW.teruskan_dari_nama
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages WHERE id = OLD.id;
  RETURN OLD;
END;
$pesan_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pesan_view_write ON pesan.pesan;
CREATE TRIGGER pesan_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.pesan
FOR EACH ROW EXECUTE FUNCTION v9.pesan_view_write();

CREATE OR REPLACE VIEW pesan.pembaca AS
SELECT message_id AS pesan_id, user_id, delivered_at AS terkirim_pada, read_at AS dibaca_pada
FROM v9.messages_reads;

CREATE OR REPLACE FUNCTION v9.pembaca_view_write()
RETURNS trigger AS $pembaca_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.terkirim_pada := COALESCE(NEW.terkirim_pada, now());
    BEGIN
      INSERT INTO v9.messages_reads (message_id, user_id, delivered_at, read_at)
      VALUES (NEW.pesan_id, NEW.user_id, NEW.terkirim_pada, NEW.dibaca_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_reads SET
      delivered_at = NEW.terkirim_pada, read_at = NEW.dibaca_pada
    WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_reads WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
  RETURN OLD;
END;
$pembaca_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pembaca_view_write ON pesan.pembaca;
CREATE TRIGGER pembaca_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.pembaca
FOR EACH ROW EXECUTE FUNCTION v9.pembaca_view_write();

CREATE OR REPLACE VIEW pesan.lampiran AS
SELECT id, message_id AS pesan_id, asset_id, file_name AS nama_berkas,
  mime_type, size_bytes AS ukuran
FROM v9.messages_attachments;

CREATE OR REPLACE FUNCTION v9.lampiran_pesan_view_write()
RETURNS trigger AS $lampiran_pesan_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    INSERT INTO v9.messages_attachments (id, message_id, asset_id, file_name, mime_type, size_bytes)
    VALUES (NEW.id, NEW.pesan_id, NEW.asset_id, NEW.nama_berkas, NEW.mime_type, NEW.ukuran);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_attachments SET
      message_id = NEW.pesan_id, asset_id = NEW.asset_id, file_name = NEW.nama_berkas,
      mime_type = NEW.mime_type, size_bytes = NEW.ukuran
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_attachments WHERE id = OLD.id;
  RETURN OLD;
END;
$lampiran_pesan_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS lampiran_pesan_view_write ON pesan.lampiran;
CREATE TRIGGER lampiran_pesan_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.lampiran
FOR EACH ROW EXECUTE FUNCTION v9.lampiran_pesan_view_write();

CREATE OR REPLACE VIEW pesan.sembunyi AS
SELECT message_id AS pesan_id, user_id, created_at AS dibuat_pada
FROM v9.messages_hidden;

CREATE OR REPLACE FUNCTION v9.sembunyi_view_write()
RETURNS trigger AS $sembunyi_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.messages_hidden (message_id, user_id, created_at)
    VALUES (NEW.pesan_id, NEW.user_id, NEW.dibuat_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_hidden SET created_at = NEW.dibuat_pada
    WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_hidden WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
  RETURN OLD;
END;
$sembunyi_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sembunyi_view_write ON pesan.sembunyi;
CREATE TRIGGER sembunyi_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.sembunyi
FOR EACH ROW EXECUTE FUNCTION v9.sembunyi_view_write();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  pesan.percakapan, pesan.peserta, pesan.pesan,
  pesan.pembaca, pesan.lampiran, pesan.sembunyi
  TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0128_v9_messages_trunk_compat.sql', 'sha256:v9-messages-trunk-compat-20261130')
ON CONFLICT (name) DO NOTHING;
