-- 0080 — Interaksi pesan lengkap + Web Push + kehadiran.
-- Reaksi, sematan (pin), arsip per-pengguna, penerusan (forward), pesan suara,
-- langganan Web Push (VAPID), dan denyut kehadiran untuk status online nyata.
-- Semua aditif; tidak ada penghapusan/penyusutan data (migrasi tidak destruktif).

-- 1. Penerusan pesan: jejak sumber + jenis 'suara'.
ALTER TABLE pesan.pesan ADD COLUMN teruskan_dari_id uuid REFERENCES pesan.pesan (id) ON DELETE SET NULL;
ALTER TABLE pesan.pesan ADD COLUMN teruskan_dari_nama text;
ALTER TABLE pesan.pesan DROP CONSTRAINT IF EXISTS pesan_jenis_check;
ALTER TABLE pesan.pesan ADD CONSTRAINT pesan_jenis_check
  CHECK (jenis IN ('teks', 'gambar', 'dokumen', 'sistem', 'suara'));

-- 2. Arsip per-pengguna: kolom peserta.arsip_pada sudah ada di 0079
--    (preferensi pribadi) — cukup dipakai penuh oleh UI & API arsip.

-- 3. Reaksi emoji (satu emoji aktif per pengguna per pesan; toggle bebas).
CREATE TABLE pesan.reaksi (
  pesan_id uuid NOT NULL REFERENCES pesan.pesan (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (emoji IN ('👍', '❤️', '😂', '😮', '😢', '🙏')),
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pesan_id, user_id)
);
CREATE INDEX pesan_reaksi_pesan_idx ON pesan.reaksi (pesan_id);

-- 4. Sematan (pin) pesan — satu baris per pesan; peserta lain melihat sematan.
CREATE TABLE pesan.pin (
  pesan_id uuid PRIMARY KEY REFERENCES pesan.pesan (id) ON DELETE CASCADE,
  percakapan_id uuid NOT NULL REFERENCES pesan.percakapan (id) ON DELETE CASCADE,
  oleh_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pesan_pin_percakapan_idx ON pesan.pin (percakapan_id);

-- 5. Langganan Web Push (VAPID) per perangkat.
CREATE TABLE pesan.langganan_push (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  gagal_terakhir timestamptz
);
CREATE INDEX pesan_langganan_push_user_idx ON pesan.langganan_push (user_id);

-- 6. Kehadiran (denyut online) — sumber kebenaran status online lintas instans.
CREATE TABLE pesan.kehadiran (
  user_id uuid PRIMARY KEY REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  aktif_pada timestamptz NOT NULL DEFAULT now(),
  percakapan_id uuid REFERENCES pesan.percakapan (id) ON DELETE SET NULL
);
CREATE INDEX pesan_kehadiran_aktif_idx ON pesan.kehadiran (aktif_pada);

-- 7. Preferensi notifikasi push.
ALTER TABLE pesan.preferensi ADD COLUMN notifikasi_push boolean NOT NULL DEFAULT true;

-- 8. Satu grup komunitas global (idempoten via kunci_unik 'komunitas').
--    Longgarkan CHECK 0079 agar jenis 'komunitas' sah.
ALTER TABLE pesan.percakapan DROP CONSTRAINT IF EXISTS percakapan_jenis_check;
ALTER TABLE pesan.percakapan ADD CONSTRAINT percakapan_jenis_check
  CHECK (jenis IN ('pribadi', 'grup', 'komunitas'));
ALTER TABLE pesan.percakapan DROP CONSTRAINT IF EXISTS percakapan_check;
ALTER TABLE pesan.percakapan ADD CONSTRAINT percakapan_check CHECK (
  (jenis = 'grup' AND kunci_unik IS NULL)
  OR (jenis = 'pribadi' AND kunci_unik IS NOT NULL)
  OR (jenis = 'komunitas' AND kunci_unik IS NOT NULL)
);
CREATE UNIQUE INDEX pesan_percakapan_komunitas_unik ON pesan.percakapan (kunci_unik) WHERE jenis = 'komunitas';

-- Hak akses runtime.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  pesan.reaksi, pesan.pin, pesan.langganan_push, pesan.kehadiran
  TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0080_pesan_interaksi_push.sql', 'sha256:pesan-interaksi-push-20261210')
ON CONFLICT (name) DO NOTHING;
