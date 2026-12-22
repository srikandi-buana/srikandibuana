-- 0129_v9_messages_rest_compat.sql — V10 Fase 5 batch I (PENUNTAS Tahap A+B):
-- 8 tabel pesan.* terakhir Tahap A+B dalam satu migrasi ADR-008 MIGRATE.
--
--   pesan.permintaan     → v9.messages_requests
--   pesan.preferensi     → v9.messages_preferences
--   pesan.blokir         → v9.messages_blocks
--   pesan.kehadiran      → v9.messages_presence
--   pesan.langganan_push → v9.messages_push_subscriptions
--   pesan.email_ringkasan→ v9.messages_email_digests
--   pesan.reaksi         → v9.messages_reactions
--   pesan.pin            → v9.messages_pins
--
-- Pola sama dengan 0122–0128: backfill → arsip rename TANPA DROP → view
-- kunci kolom lama → INSTEAD OF → cermin DUA ARAH ber-guard pg_trigger_depth().
-- Tidak ada trigger/guard legacy di 8 tabel ini (diperiksa).
--
-- Catatan kontrak tulis (diperiksa per situs; termasuk 6 situs LUPUTAN batch H
-- yang dikonversi bersamaan — ON CONFLICT tidak sah pada view):
--   * DO NOTHING → `WHERE NOT EXISTS`: blokir ×2, sembunyi (hapus_saya),
--     pembaca ×2 (tanda terima), lampiran (salinan teruskan).
--   * DO UPDATE → CTE `UPDATE … lalu INSERT … WHERE NOT EXISTS`: preferensi
--     (semua kolom), kehadiran (aktif_pada+percakapan_id EXCLUDED),
--     email_ringkasan (dedupe_key; `state = state` = sentuh-kembali, RETURNING
--     id+state kedua jalur), reaksi (ganti emoji), pin (segar ulang dibuat_pada),
--     langganan_push (endpoint), percakapan pribadi & komunitas (diperbarui_pada
--     disegarkan; RETURNING id kedua jalur + fallback SELECT pemenang).
--   * Trigger INSTEAD OF MENELAN unique_violation kecuali permintaan —
--     permintaan punya unique parsial "satu permintaan terbuka per percakapan"
--     yang perilaku tabel mentahnya = RAISE (dipertahankan identik).
--
-- Idempoten: backfill+rename di-guard relkind='r', CREATE OR REPLACE,
-- ON CONFLICT DO NOTHING. Aditif: TANPA DROP objek apa pun (ADR-008).

-- ===== 1. Tabel v9 =====

CREATE TABLE IF NOT EXISTS v9.messages_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES v9.messages_threads (id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES v9.user_accounts (id),
  recipient_id uuid NOT NULL REFERENCES v9.user_accounts (id),
  status text NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'diterima', 'ditolak', 'diblokir')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CHECK (sender_id <> recipient_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS pesan_permintaan_terbuka_unik_idx
  ON v9.messages_requests (thread_id) WHERE status = 'menunggu';
CREATE INDEX IF NOT EXISTS pesan_permintaan_penerima_idx
  ON v9.messages_requests (recipient_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.messages_preferences (
  user_id uuid PRIMARY KEY REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  request_permission text NOT NULL DEFAULT 'semua'
    CHECK (request_permission IN ('semua', 'diikuti', 'tidak_ada')),
  follower_permission text NOT NULL DEFAULT 'semua'
    CHECK (follower_permission IN ('semua', 'tidak_ada')),
  show_online_status boolean NOT NULL DEFAULT true,
  show_last_seen boolean NOT NULL DEFAULT true,
  read_receipts boolean NOT NULL DEFAULT true,
  typing_indicators boolean NOT NULL DEFAULT true,
  message_notifications boolean NOT NULL DEFAULT true,
  group_notifications boolean NOT NULL DEFAULT true,
  request_notifications boolean NOT NULL DEFAULT true,
  push_notifications boolean NOT NULL DEFAULT true,
  message_previews boolean NOT NULL DEFAULT true,
  notification_sound boolean NOT NULL DEFAULT true,
  email_digest boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS v9.messages_blocks (
  blocker_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS v9.messages_presence (
  user_id uuid PRIMARY KEY REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  active_at timestamptz NOT NULL DEFAULT now(),
  thread_id uuid REFERENCES v9.messages_threads (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS pesan_kehadiran_aktif_idx ON v9.messages_presence (active_at);

CREATE TABLE IF NOT EXISTS v9.messages_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  failed_at timestamptz
);

CREATE INDEX IF NOT EXISTS pesan_langganan_push_user_idx ON v9.messages_push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS v9.messages_email_digests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dedupe_key text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sending', 'accepted', 'failed')),
  attempts int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS pesan_email_ringkasan_antre_idx
  ON v9.messages_email_digests (state, created_at);

CREATE TABLE IF NOT EXISTS v9.messages_reactions (
  message_id uuid NOT NULL REFERENCES v9.messages (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (emoji IN ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS pesan_reaksi_pesan_idx ON v9.messages_reactions (message_id);

CREATE TABLE IF NOT EXISTS v9.messages_pins (
  message_id uuid PRIMARY KEY REFERENCES v9.messages (id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES v9.messages_threads (id) ON DELETE CASCADE,
  pinned_by uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pesan_pin_percakapan_idx ON v9.messages_pins (thread_id);

-- ===== 2. Backfill + Tahap A rename (di-guard) =====

DO $tahap_a_permintaan$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'permintaan' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_requests (id, thread_id, sender_id, recipient_id, status, created_at, resolved_at)
    SELECT id, percakapan_id, pengirim_id, penerima_id, status, dibuat_pada, diselesaikan_pada
    FROM pesan.permintaan
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE pesan.permintaan RENAME TO permintaan_arsip;
  END IF;
END
$tahap_a_permintaan$;

DO $tahap_a_preferensi$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'preferensi' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_preferences (user_id, request_permission, follower_permission,
      show_online_status, show_last_seen, read_receipts, typing_indicators,
      message_notifications, group_notifications, request_notifications,
      push_notifications, message_previews, notification_sound, email_digest, updated_at)
    SELECT user_id, izin_permintaan_pesan, izin_pengikut,
      tampilkan_status_online, tampilkan_terakhir_dilihat, tanda_baca, indikator_mengetik,
      notifikasi_pesan, notifikasi_grup, notifikasi_permintaan,
      notifikasi_push, pratinjau_pesan, suara_notifikasi, email_ringkasan, diperbarui_pada
    FROM pesan.preferensi
    ON CONFLICT (user_id) DO NOTHING;
    ALTER TABLE pesan.preferensi RENAME TO preferensi_arsip;
  END IF;
END
$tahap_a_preferensi$;

DO $tahap_a_blokir$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'blokir' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_blocks (blocker_id, blocked_id, created_at)
    SELECT pemblokir_id, diblokir_id, dibuat_pada
    FROM pesan.blokir
    ON CONFLICT (blocker_id, blocked_id) DO NOTHING;
    ALTER TABLE pesan.blokir RENAME TO blokir_arsip;
  END IF;
END
$tahap_a_blokir$;

DO $tahap_a_kehadiran$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'kehadiran' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_presence (user_id, active_at, thread_id)
    SELECT user_id, aktif_pada, percakapan_id
    FROM pesan.kehadiran
    ON CONFLICT (user_id) DO NOTHING;
    ALTER TABLE pesan.kehadiran RENAME TO kehadiran_arsip;
  END IF;
END
$tahap_a_kehadiran$;

DO $tahap_a_push$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'langganan_push' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at, failed_at)
    SELECT id, user_id, endpoint, p256dh, auth, dibuat_pada, gagal_terakhir
    FROM pesan.langganan_push
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE pesan.langganan_push RENAME TO langganan_push_arsip;
  END IF;
END
$tahap_a_push$;

DO $tahap_a_email$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'email_ringkasan' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_email_digests (id, user_id, dedupe_key, state, attempts, created_at, processed_at)
    SELECT id, user_id, dedupe_key, state, attempts, dibuat_pada, diproses_pada
    FROM pesan.email_ringkasan
    ON CONFLICT (id) DO NOTHING;
    ALTER TABLE pesan.email_ringkasan RENAME TO email_ringkasan_arsip;
  END IF;
END
$tahap_a_email$;

DO $tahap_a_reaksi$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'reaksi' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_reactions (message_id, user_id, emoji, created_at)
    SELECT pesan_id, user_id, emoji, dibuat_pada
    FROM pesan.reaksi
    ON CONFLICT (message_id, user_id) DO NOTHING;
    ALTER TABLE pesan.reaksi RENAME TO reaksi_arsip;
  END IF;
END
$tahap_a_reaksi$;

DO $tahap_a_pin$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'pesan' AND c.relname = 'pin' AND c.relkind = 'r'
  ) THEN
    INSERT INTO v9.messages_pins (message_id, thread_id, pinned_by, created_at)
    SELECT pesan_id, percakapan_id, oleh_id, dibuat_pada
    FROM pesan.pin
    ON CONFLICT (message_id) DO NOTHING;
    ALTER TABLE pesan.pin RENAME TO pin_arsip;
  END IF;
END
$tahap_a_pin$;

-- ===== 3. Cermin DUA ARAH (guard pg_trigger_depth() = 0 pada arah arsip→v9) =====

CREATE OR REPLACE FUNCTION v9.mirror_request_to_legacy()
RETURNS trigger AS $request_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.permintaan_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.permintaan_arsip (id, percakapan_id, pengirim_id, penerima_id, status, dibuat_pada, diselesaikan_pada)
  VALUES (NEW.id, NEW.thread_id, NEW.sender_id, NEW.recipient_id, NEW.status, NEW.created_at, NEW.resolved_at)
  ON CONFLICT (id) DO UPDATE SET
    status = EXCLUDED.status, diselesaikan_pada = EXCLUDED.diselesaikan_pada;
  RETURN NEW;
END;
$request_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_request_to_legacy ON v9.messages_requests;
CREATE TRIGGER mirror_request_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_requests
FOR EACH ROW EXECUTE FUNCTION v9.mirror_request_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_request_from_legacy()
RETURNS trigger AS $request_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_requests WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_requests (id, thread_id, sender_id, recipient_id, status, created_at, resolved_at)
  VALUES (NEW.id, NEW.percakapan_id, NEW.pengirim_id, NEW.penerima_id, NEW.status, NEW.dibuat_pada, NEW.diselesaikan_pada)
  ON CONFLICT (id) DO UPDATE SET
    status = EXCLUDED.status, resolved_at = EXCLUDED.resolved_at;
  RETURN NEW;
END;
$request_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_request_from_legacy ON pesan.permintaan_arsip;
CREATE TRIGGER mirror_request_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.permintaan_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_request_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_preference_to_legacy()
RETURNS trigger AS $preference_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.preferensi_arsip WHERE user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.preferensi_arsip (user_id, izin_permintaan_pesan, izin_pengikut,
    tampilkan_status_online, tampilkan_terakhir_dilihat, tanda_baca, indikator_mengetik,
    notifikasi_pesan, notifikasi_grup, notifikasi_permintaan,
    notifikasi_push, pratinjau_pesan, suara_notifikasi, email_ringkasan, diperbarui_pada)
  VALUES (NEW.user_id, NEW.request_permission, NEW.follower_permission,
    NEW.show_online_status, NEW.show_last_seen, NEW.read_receipts, NEW.typing_indicators,
    NEW.message_notifications, NEW.group_notifications, NEW.request_notifications,
    NEW.push_notifications, NEW.message_previews, NEW.notification_sound, NEW.email_digest, NEW.updated_at)
  ON CONFLICT (user_id) DO UPDATE SET
    izin_permintaan_pesan = EXCLUDED.izin_permintaan_pesan, izin_pengikut = EXCLUDED.izin_pengikut,
    tampilkan_status_online = EXCLUDED.tampilkan_status_online,
    tampilkan_terakhir_dilihat = EXCLUDED.tampilkan_terakhir_dilihat,
    tanda_baca = EXCLUDED.tanda_baca, indikator_mengetik = EXCLUDED.indikator_mengetik,
    notifikasi_pesan = EXCLUDED.notifikasi_pesan, notifikasi_grup = EXCLUDED.notifikasi_grup,
    notifikasi_permintaan = EXCLUDED.notifikasi_permintaan,
    notifikasi_push = EXCLUDED.notifikasi_push, pratinjau_pesan = EXCLUDED.pratinjau_pesan,
    suara_notifikasi = EXCLUDED.suara_notifikasi, email_ringkasan = EXCLUDED.email_ringkasan,
    diperbarui_pada = EXCLUDED.diperbarui_pada;
  RETURN NEW;
END;
$preference_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_preference_to_legacy ON v9.messages_preferences;
CREATE TRIGGER mirror_preference_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_preferences
FOR EACH ROW EXECUTE FUNCTION v9.mirror_preference_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_preference_from_legacy()
RETURNS trigger AS $preference_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_preferences WHERE user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_preferences (user_id, request_permission, follower_permission,
    show_online_status, show_last_seen, read_receipts, typing_indicators,
    message_notifications, group_notifications, request_notifications,
    push_notifications, message_previews, notification_sound, email_digest, updated_at)
  VALUES (NEW.user_id, NEW.izin_permintaan_pesan, NEW.izin_pengikut,
    NEW.tampilkan_status_online, NEW.tampilkan_terakhir_dilihat, NEW.tanda_baca, NEW.indikator_mengetik,
    NEW.notifikasi_pesan, NEW.notifikasi_grup, NEW.notifikasi_permintaan,
    NEW.notifikasi_push, NEW.pratinjau_pesan, NEW.suara_notifikasi, NEW.email_ringkasan, NEW.diperbarui_pada)
  ON CONFLICT (user_id) DO UPDATE SET
    request_permission = EXCLUDED.request_permission, follower_permission = EXCLUDED.follower_permission,
    show_online_status = EXCLUDED.show_online_status, show_last_seen = EXCLUDED.show_last_seen,
    read_receipts = EXCLUDED.read_receipts, typing_indicators = EXCLUDED.typing_indicators,
    message_notifications = EXCLUDED.message_notifications, group_notifications = EXCLUDED.group_notifications,
    request_notifications = EXCLUDED.request_notifications,
    push_notifications = EXCLUDED.push_notifications, message_previews = EXCLUDED.message_previews,
    notification_sound = EXCLUDED.notification_sound, email_digest = EXCLUDED.email_digest,
    updated_at = EXCLUDED.updated_at;
  RETURN NEW;
END;
$preference_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_preference_from_legacy ON pesan.preferensi_arsip;
CREATE TRIGGER mirror_preference_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.preferensi_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_preference_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_block_to_legacy()
RETURNS trigger AS $block_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.blokir_arsip WHERE pemblokir_id = OLD.blocker_id AND diblokir_id = OLD.blocked_id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.blokir_arsip (pemblokir_id, diblokir_id, dibuat_pada)
  VALUES (NEW.blocker_id, NEW.blocked_id, NEW.created_at)
  ON CONFLICT (pemblokir_id, diblokir_id) DO NOTHING;
  RETURN NEW;
END;
$block_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_block_to_legacy ON v9.messages_blocks;
CREATE TRIGGER mirror_block_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_blocks
FOR EACH ROW EXECUTE FUNCTION v9.mirror_block_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_block_from_legacy()
RETURNS trigger AS $block_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_blocks WHERE blocker_id = OLD.pemblokir_id AND blocked_id = OLD.diblokir_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_blocks (blocker_id, blocked_id, created_at)
  VALUES (NEW.pemblokir_id, NEW.diblokir_id, NEW.dibuat_pada)
  ON CONFLICT (blocker_id, blocked_id) DO NOTHING;
  RETURN NEW;
END;
$block_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_block_from_legacy ON pesan.blokir_arsip;
CREATE TRIGGER mirror_block_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.blokir_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_block_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_presence_to_legacy()
RETURNS trigger AS $presence_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.kehadiran_arsip WHERE user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.kehadiran_arsip (user_id, aktif_pada, percakapan_id)
  VALUES (NEW.user_id, NEW.active_at, NEW.thread_id)
  ON CONFLICT (user_id) DO UPDATE SET
    aktif_pada = EXCLUDED.aktif_pada, percakapan_id = EXCLUDED.percakapan_id;
  RETURN NEW;
END;
$presence_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_presence_to_legacy ON v9.messages_presence;
CREATE TRIGGER mirror_presence_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_presence
FOR EACH ROW EXECUTE FUNCTION v9.mirror_presence_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_presence_from_legacy()
RETURNS trigger AS $presence_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_presence WHERE user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_presence (user_id, active_at, thread_id)
  VALUES (NEW.user_id, NEW.aktif_pada, NEW.percakapan_id)
  ON CONFLICT (user_id) DO UPDATE SET
    active_at = EXCLUDED.active_at, thread_id = EXCLUDED.thread_id;
  RETURN NEW;
END;
$presence_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_presence_from_legacy ON pesan.kehadiran_arsip;
CREATE TRIGGER mirror_presence_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.kehadiran_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_presence_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_push_to_legacy()
RETURNS trigger AS $push_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.langganan_push_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.langganan_push_arsip (id, user_id, endpoint, p256dh, auth, dibuat_pada, gagal_terakhir)
  VALUES (NEW.id, NEW.user_id, NEW.endpoint, NEW.p256dh, NEW.auth, NEW.created_at, NEW.failed_at)
  ON CONFLICT (id) DO UPDATE SET
    user_id = EXCLUDED.user_id, endpoint = EXCLUDED.endpoint,
    p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, gagal_terakhir = EXCLUDED.gagal_terakhir;
  RETURN NEW;
END;
$push_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_push_to_legacy ON v9.messages_push_subscriptions;
CREATE TRIGGER mirror_push_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_push_subscriptions
FOR EACH ROW EXECUTE FUNCTION v9.mirror_push_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_push_from_legacy()
RETURNS trigger AS $push_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_push_subscriptions WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at, failed_at)
  VALUES (NEW.id, NEW.user_id, NEW.endpoint, NEW.p256dh, NEW.auth, NEW.dibuat_pada, NEW.gagal_terakhir)
  ON CONFLICT (id) DO UPDATE SET
    user_id = EXCLUDED.user_id, endpoint = EXCLUDED.endpoint,
    p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, failed_at = EXCLUDED.failed_at;
  RETURN NEW;
END;
$push_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_push_from_legacy ON pesan.langganan_push_arsip;
CREATE TRIGGER mirror_push_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.langganan_push_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_push_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_digest_to_legacy()
RETURNS trigger AS $digest_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.email_ringkasan_arsip WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.email_ringkasan_arsip (id, user_id, dedupe_key, state, attempts, dibuat_pada, diproses_pada)
  VALUES (NEW.id, NEW.user_id, NEW.dedupe_key, NEW.state, NEW.attempts, NEW.created_at, NEW.processed_at)
  ON CONFLICT (id) DO UPDATE SET
    state = EXCLUDED.state, attempts = EXCLUDED.attempts,
    diproses_pada = EXCLUDED.diproses_pada;
  RETURN NEW;
END;
$digest_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_digest_to_legacy ON v9.messages_email_digests;
CREATE TRIGGER mirror_digest_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_email_digests
FOR EACH ROW EXECUTE FUNCTION v9.mirror_digest_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_digest_from_legacy()
RETURNS trigger AS $digest_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_email_digests WHERE id = OLD.id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_email_digests (id, user_id, dedupe_key, state, attempts, created_at, processed_at)
  VALUES (NEW.id, NEW.user_id, NEW.dedupe_key, NEW.state, NEW.attempts, NEW.dibuat_pada, NEW.diproses_pada)
  ON CONFLICT (id) DO UPDATE SET
    state = EXCLUDED.state, attempts = EXCLUDED.attempts,
    processed_at = EXCLUDED.processed_at;
  RETURN NEW;
END;
$digest_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_digest_from_legacy ON pesan.email_ringkasan_arsip;
CREATE TRIGGER mirror_digest_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.email_ringkasan_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_digest_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_reaction_to_legacy()
RETURNS trigger AS $reaction_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.reaksi_arsip WHERE pesan_id = OLD.message_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.reaksi_arsip (pesan_id, user_id, emoji, dibuat_pada)
  VALUES (NEW.message_id, NEW.user_id, NEW.emoji, NEW.created_at)
  ON CONFLICT (pesan_id, user_id) DO UPDATE SET
    emoji = EXCLUDED.emoji, dibuat_pada = EXCLUDED.dibuat_pada;
  RETURN NEW;
END;
$reaction_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_reaction_to_legacy ON v9.messages_reactions;
CREATE TRIGGER mirror_reaction_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_reactions
FOR EACH ROW EXECUTE FUNCTION v9.mirror_reaction_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_reaction_from_legacy()
RETURNS trigger AS $reaction_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_reactions WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_reactions (message_id, user_id, emoji, created_at)
  VALUES (NEW.pesan_id, NEW.user_id, NEW.emoji, NEW.dibuat_pada)
  ON CONFLICT (message_id, user_id) DO UPDATE SET
    emoji = EXCLUDED.emoji, created_at = EXCLUDED.created_at;
  RETURN NEW;
END;
$reaction_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_reaction_from_legacy ON pesan.reaksi_arsip;
CREATE TRIGGER mirror_reaction_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.reaksi_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_reaction_from_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_pin_to_legacy()
RETURNS trigger AS $pin_to_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM pesan.pin_arsip WHERE pesan_id = OLD.message_id;
    RETURN OLD;
  END IF;
  INSERT INTO pesan.pin_arsip (pesan_id, percakapan_id, oleh_id, dibuat_pada)
  VALUES (NEW.message_id, NEW.thread_id, NEW.pinned_by, NEW.created_at)
  ON CONFLICT (pesan_id) DO UPDATE SET
    percakapan_id = EXCLUDED.percakapan_id, oleh_id = EXCLUDED.oleh_id,
    dibuat_pada = EXCLUDED.dibuat_pada;
  RETURN NEW;
END;
$pin_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_pin_to_legacy ON v9.messages_pins;
CREATE TRIGGER mirror_pin_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_pins
FOR EACH ROW EXECUTE FUNCTION v9.mirror_pin_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_pin_from_legacy()
RETURNS trigger AS $pin_from_legacy$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM v9.messages_pins WHERE message_id = OLD.pesan_id;
    RETURN OLD;
  END IF;
  INSERT INTO v9.messages_pins (message_id, thread_id, pinned_by, created_at)
  VALUES (NEW.pesan_id, NEW.percakapan_id, NEW.oleh_id, NEW.dibuat_pada)
  ON CONFLICT (message_id) DO UPDATE SET
    thread_id = EXCLUDED.thread_id, pinned_by = EXCLUDED.pinned_by,
    created_at = EXCLUDED.created_at;
  RETURN NEW;
END;
$pin_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_pin_from_legacy ON pesan.pin_arsip;
CREATE TRIGGER mirror_pin_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.pin_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_pin_from_legacy();

-- ===== 3b. PERBAIKAN TABRAKAN NAMA FUNGSI 0127 vs 0128 (temuan uji kabar
-- dengan lampiran): 0127 (komunitas.lampiran) dan 0128 (pesan.lampiran)
-- sama-sama membuat v9.mirror_attachment_{to,from}_legacy — CREATE OR
-- REPLACE menimpa tubuh lintas domain, sehingga trigger lampiran komunitas
-- menjalankan tubuh pesan (NEW.message_id tidak ada) dan seluruh unggah
-- lampiran kabar komunitas gagal. Pembaikan: fungsi pesan berganti nama
-- khas mirror_msg_attachment_* (trigger pesan diarahkan kepadanya); nama
-- lama dipulihkan ke tubuh komunitas milik 0127 (trigger komunitas tetap
-- menunjuk nama lama). Idempoten. =====

CREATE OR REPLACE FUNCTION v9.mirror_msg_attachment_to_legacy()
RETURNS trigger AS $msg_attachment_to_legacy$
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
$msg_attachment_to_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_attachment_to_legacy ON v9.messages_attachments;
DROP TRIGGER IF EXISTS mirror_msg_attachment_to_legacy ON v9.messages_attachments;
CREATE TRIGGER mirror_msg_attachment_to_legacy
AFTER INSERT OR UPDATE OR DELETE ON v9.messages_attachments
FOR EACH ROW EXECUTE FUNCTION v9.mirror_msg_attachment_to_legacy();

CREATE OR REPLACE FUNCTION v9.mirror_msg_attachment_from_legacy()
RETURNS trigger AS $msg_attachment_from_legacy$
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
$msg_attachment_from_legacy$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS mirror_attachment_from_legacy ON pesan.lampiran_arsip;
DROP TRIGGER IF EXISTS mirror_msg_attachment_from_legacy ON pesan.lampiran_arsip;
CREATE TRIGGER mirror_msg_attachment_from_legacy
AFTER INSERT OR UPDATE OR DELETE ON pesan.lampiran_arsip
FOR EACH ROW WHEN (pg_trigger_depth() = 0)
EXECUTE FUNCTION v9.mirror_msg_attachment_from_legacy();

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

-- ===== 4. VIEW baca (kunci kolom lama) + INSTEAD OF =====
-- Telan unique_violation: semua kecuali permintaan (unique parsial terbuka-
-- percakapan = RAISE pada tabel mentah; dipertahankan identik).

CREATE OR REPLACE VIEW pesan.permintaan AS
SELECT id, thread_id AS percakapan_id, sender_id AS pengirim_id,
  recipient_id AS penerima_id, status, created_at AS dibuat_pada,
  resolved_at AS diselesaikan_pada
FROM v9.messages_requests;

CREATE OR REPLACE FUNCTION v9.permintaan_view_write()
RETURNS trigger AS $permintaan_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.status := COALESCE(NEW.status, 'menunggu');
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    INSERT INTO v9.messages_requests (id, thread_id, sender_id, recipient_id, status, created_at, resolved_at)
    VALUES (NEW.id, NEW.percakapan_id, NEW.pengirim_id, NEW.penerima_id, NEW.status, NEW.dibuat_pada, NEW.diselesaikan_pada);
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_requests SET
      thread_id = NEW.percakapan_id, sender_id = NEW.pengirim_id,
      recipient_id = NEW.penerima_id, status = NEW.status,
      created_at = NEW.dibuat_pada, resolved_at = NEW.diselesaikan_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_requests WHERE id = OLD.id;
  RETURN OLD;
END;
$permintaan_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS permintaan_view_write ON pesan.permintaan;
CREATE TRIGGER permintaan_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.permintaan
FOR EACH ROW EXECUTE FUNCTION v9.permintaan_view_write();

CREATE OR REPLACE VIEW pesan.preferensi AS
SELECT user_id, request_permission AS izin_permintaan_pesan,
  follower_permission AS izin_pengikut, show_online_status AS tampilkan_status_online,
  show_last_seen AS tampilkan_terakhir_dilihat, read_receipts AS tanda_baca,
  typing_indicators AS indikator_mengetik, message_notifications AS notifikasi_pesan,
  group_notifications AS notifikasi_grup, request_notifications AS notifikasi_permintaan,
  push_notifications AS notifikasi_push, message_previews AS pratinjau_pesan,
  notification_sound AS suara_notifikasi, email_digest AS email_ringkasan,
  updated_at AS diperbarui_pada
FROM v9.messages_preferences;

CREATE OR REPLACE FUNCTION v9.preferensi_view_write()
RETURNS trigger AS $preferensi_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.updated_at := COALESCE(NEW.updated_at, now());
    BEGIN
      INSERT INTO v9.messages_preferences (user_id, request_permission, follower_permission,
        show_online_status, show_last_seen, read_receipts, typing_indicators,
        message_notifications, group_notifications, request_notifications,
        push_notifications, message_previews, notification_sound, email_digest, updated_at)
      VALUES (NEW.user_id,
        COALESCE(NEW.izin_permintaan_pesan, 'semua'), COALESCE(NEW.izin_pengikut, 'semua'),
        COALESCE(NEW.tampilkan_status_online, true), COALESCE(NEW.tampilkan_terakhir_dilihat, true),
        COALESCE(NEW.tanda_baca, true), COALESCE(NEW.indikator_mengetik, true),
        COALESCE(NEW.notifikasi_pesan, true), COALESCE(NEW.notifikasi_grup, true),
        COALESCE(NEW.notifikasi_permintaan, true), COALESCE(NEW.notifikasi_push, true),
        COALESCE(NEW.pratinjau_pesan, true), COALESCE(NEW.suara_notifikasi, true),
        COALESCE(NEW.email_ringkasan, false), NEW.updated_at);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_preferences SET
      request_permission = NEW.izin_permintaan_pesan, follower_permission = NEW.izin_pengikut,
      show_online_status = NEW.tampilkan_status_online, show_last_seen = NEW.tampilkan_terakhir_dilihat,
      read_receipts = NEW.tanda_baca, typing_indicators = NEW.indikator_mengetik,
      message_notifications = NEW.notifikasi_pesan, group_notifications = NEW.notifikasi_grup,
      request_notifications = NEW.notifikasi_permintaan, push_notifications = NEW.notifikasi_push,
      message_previews = NEW.pratinjau_pesan, notification_sound = NEW.suara_notifikasi,
      email_digest = NEW.email_ringkasan, updated_at = NEW.diperbarui_pada
    WHERE user_id = OLD.user_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_preferences WHERE user_id = OLD.user_id;
  RETURN OLD;
END;
$preferensi_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS preferensi_view_write ON pesan.preferensi;
CREATE TRIGGER preferensi_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.preferensi
FOR EACH ROW EXECUTE FUNCTION v9.preferensi_view_write();

CREATE OR REPLACE VIEW pesan.blokir AS
SELECT blocker_id AS pemblokir_id, blocked_id AS diblokir_id, created_at AS dibuat_pada
FROM v9.messages_blocks;

CREATE OR REPLACE FUNCTION v9.blokir_view_write()
RETURNS trigger AS $blokir_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    BEGIN
      INSERT INTO v9.messages_blocks (blocker_id, blocked_id, created_at)
      VALUES (NEW.pemblokir_id, NEW.diblokir_id, NEW.dibuat_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_blocks WHERE blocker_id = OLD.pemblokir_id AND blocked_id = OLD.diblokir_id;
  RETURN OLD;
END;
$blokir_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS blokir_view_write ON pesan.blokir;
CREATE TRIGGER blokir_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.blokir
FOR EACH ROW EXECUTE FUNCTION v9.blokir_view_write();

CREATE OR REPLACE VIEW pesan.kehadiran AS
SELECT user_id, active_at AS aktif_pada, thread_id AS percakapan_id
FROM v9.messages_presence;

CREATE OR REPLACE FUNCTION v9.kehadiran_view_write()
RETURNS trigger AS $kehadiran_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.aktif_pada := COALESCE(NEW.aktif_pada, now());
    BEGIN
      INSERT INTO v9.messages_presence (user_id, active_at, thread_id)
      VALUES (NEW.user_id, NEW.aktif_pada, NEW.percakapan_id);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_presence SET
      active_at = NEW.aktif_pada, thread_id = NEW.percakapan_id
    WHERE user_id = OLD.user_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_presence WHERE user_id = OLD.user_id;
  RETURN OLD;
END;
$kehadiran_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS kehadiran_view_write ON pesan.kehadiran;
CREATE TRIGGER kehadiran_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.kehadiran
FOR EACH ROW EXECUTE FUNCTION v9.kehadiran_view_write();

CREATE OR REPLACE VIEW pesan.langganan_push AS
SELECT id, user_id, endpoint, p256dh, auth,
  created_at AS dibuat_pada, failed_at AS gagal_terakhir
FROM v9.messages_push_subscriptions;

CREATE OR REPLACE FUNCTION v9.langganan_push_view_write()
RETURNS trigger AS $langganan_push_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    BEGIN
      INSERT INTO v9.messages_push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at, failed_at)
      VALUES (NEW.id, NEW.user_id, NEW.endpoint, NEW.p256dh, NEW.auth, NEW.dibuat_pada, NEW.gagal_terakhir);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_push_subscriptions SET
      user_id = NEW.user_id, endpoint = NEW.endpoint, p256dh = NEW.p256dh,
      auth = NEW.auth, created_at = NEW.dibuat_pada, failed_at = NEW.gagal_terakhir
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_push_subscriptions WHERE id = OLD.id;
  RETURN OLD;
END;
$langganan_push_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS langganan_push_view_write ON pesan.langganan_push;
CREATE TRIGGER langganan_push_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.langganan_push
FOR EACH ROW EXECUTE FUNCTION v9.langganan_push_view_write();

CREATE OR REPLACE VIEW pesan.email_ringkasan AS
SELECT id, user_id, dedupe_key, state, attempts,
  created_at AS dibuat_pada, processed_at AS diproses_pada
FROM v9.messages_email_digests;

CREATE OR REPLACE FUNCTION v9.email_ringkasan_view_write()
RETURNS trigger AS $email_ringkasan_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.id := COALESCE(NEW.id, gen_random_uuid());
    NEW.state := COALESCE(NEW.state, 'pending');
    NEW.attempts := COALESCE(NEW.attempts, 0);
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    BEGIN
      INSERT INTO v9.messages_email_digests (id, user_id, dedupe_key, state, attempts, created_at, processed_at)
      VALUES (NEW.id, NEW.user_id, NEW.dedupe_key, NEW.state, NEW.attempts, NEW.dibuat_pada, NEW.diproses_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_email_digests SET
      user_id = NEW.user_id, dedupe_key = NEW.dedupe_key, state = NEW.state,
      attempts = NEW.attempts, created_at = NEW.dibuat_pada, processed_at = NEW.diproses_pada
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_email_digests WHERE id = OLD.id;
  RETURN OLD;
END;
$email_ringkasan_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS email_ringkasan_view_write ON pesan.email_ringkasan;
CREATE TRIGGER email_ringkasan_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.email_ringkasan
FOR EACH ROW EXECUTE FUNCTION v9.email_ringkasan_view_write();

CREATE OR REPLACE VIEW pesan.reaksi AS
SELECT message_id AS pesan_id, user_id, emoji, created_at AS dibuat_pada
FROM v9.messages_reactions;

CREATE OR REPLACE FUNCTION v9.reaksi_view_write()
RETURNS trigger AS $reaksi_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    BEGIN
      INSERT INTO v9.messages_reactions (message_id, user_id, emoji, created_at)
      VALUES (NEW.pesan_id, NEW.user_id, NEW.emoji, NEW.dibuat_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_reactions SET emoji = NEW.emoji, created_at = NEW.dibuat_pada
    WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_reactions WHERE message_id = OLD.pesan_id AND user_id = OLD.user_id;
  RETURN OLD;
END;
$reaksi_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS reaksi_view_write ON pesan.reaksi;
CREATE TRIGGER reaksi_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.reaksi
FOR EACH ROW EXECUTE FUNCTION v9.reaksi_view_write();

CREATE OR REPLACE VIEW pesan.pin AS
SELECT message_id AS pesan_id, thread_id AS percakapan_id,
  pinned_by AS oleh_id, created_at AS dibuat_pada
FROM v9.messages_pins;

CREATE OR REPLACE FUNCTION v9.pin_view_write()
RETURNS trigger AS $pin_view_write$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.dibuat_pada := COALESCE(NEW.dibuat_pada, now());
    BEGIN
      INSERT INTO v9.messages_pins (message_id, thread_id, pinned_by, created_at)
      VALUES (NEW.pesan_id, NEW.percakapan_id, NEW.oleh_id, NEW.dibuat_pada);
    EXCEPTION WHEN unique_violation THEN
      RETURN NULL;
    END;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE v9.messages_pins SET
      thread_id = NEW.percakapan_id, pinned_by = NEW.oleh_id, created_at = NEW.dibuat_pada
    WHERE message_id = OLD.pesan_id;
    RETURN NEW;
  END IF;
  DELETE FROM v9.messages_pins WHERE message_id = OLD.pesan_id;
  RETURN OLD;
END;
$pin_view_write$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pin_view_write ON pesan.pin;
CREATE TRIGGER pin_view_write
INSTEAD OF INSERT OR UPDATE OR DELETE ON pesan.pin
FOR EACH ROW EXECUTE FUNCTION v9.pin_view_write();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  pesan.permintaan, pesan.preferensi, pesan.blokir, pesan.kehadiran,
  pesan.langganan_push, pesan.email_ringkasan, pesan.reaksi, pesan.pin
  TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0129_v9_messages_rest_compat.sql', 'sha256:v9-messages-rest-compat-20261130')
ON CONFLICT (name) DO NOTHING;
