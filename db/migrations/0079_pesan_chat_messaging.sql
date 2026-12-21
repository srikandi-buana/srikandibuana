-- 0079 — Chat Pribadi & Pesan (modul PESAN V9.2).
--
-- Sistem komunikasi resmi dalam ekosistem Srikandi Buana: percakapan pribadi
-- (DM) dan grup. Prinsip (docs/CHAT-PRIBADI-V9.2-2026-12-10.md):
--   - Satu identitas: rujukan akun via user_id (v9.user_accounts) — tanpa sistem identitas kedua.
--   - Skema `pesan` TERPISAH dari `komunitas` (chat tidak dicampur forum/feed).
--   - Privasi: isi percakapan hanya untuk peserta; permintaan pesan; blokir;
--     preferensi (tanda baca, mengetik, kehadiran) dihormati di server.
--   - Lampiran memakai layanan berkas existing (v9.file_assets).
--   - Migrasi murni aditif — tanpa operasi destruktif.

CREATE SCHEMA IF NOT EXISTS pesan;

GRANT USAGE ON SCHEMA pesan TO v9_app;

-- A. Percakapan — 'pribadi' (dua orang, anti-duplikat via kunci_unik) dan 'grup'.
CREATE TABLE pesan.percakapan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jenis text NOT NULL CHECK (jenis IN ('pribadi', 'grup')),
  judul text,
  foto_asset_id uuid REFERENCES v9.file_assets (id) ON DELETE SET NULL,
  -- Pasangan uuid terurut ("a:b" dengan a<b) — satu percakapan pribadi per pasangan.
  kunci_unik text,
  dibuat_oleh uuid NOT NULL REFERENCES v9.user_accounts (id),
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada timestamptz NOT NULL DEFAULT now(),
  terakhir_pesan_pada timestamptz,
  CHECK (
    (jenis = 'grup' AND kunci_unik IS NULL)
    OR (jenis = 'pribadi' AND kunci_unik IS NOT NULL)
  ),
  CHECK (judul IS NULL OR length(btrim(judul)) BETWEEN 1 AND 120)
);

CREATE UNIQUE INDEX percakapan_pribadi_unik_idx
  ON pesan.percakapan (kunci_unik) WHERE jenis = 'pribadi';
CREATE INDEX percakapan_terakhir_idx ON pesan.percakapan (terakhir_pesan_pada DESC NULLS LAST);

-- B. Peserta — keanggotaan percakapan + status per-orang (arsip, bisu, baca, hadir, mengetik).
CREATE TABLE pesan.peserta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  percakapan_id uuid NOT NULL REFERENCES pesan.percakapan (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  peran text NOT NULL DEFAULT 'anggota' CHECK (peran IN ('anggota', 'admin')),
  bergabung_pada timestamptz NOT NULL DEFAULT now(),
  keluar_pada timestamptz,
  terakhir_baca_pada timestamptz,
  arsip_pada timestamptz,
  bisu_pada timestamptz,
  -- Denyut kehadiran (diperbarui oleh polling status) — sumber status "online/terakhir dilihat".
  aktif_pada timestamptz NOT NULL DEFAULT now(),
  mengetik_pada timestamptz,
  UNIQUE (percakapan_id, user_id)
);

CREATE INDEX peserta_user_aktif_idx ON pesan.peserta (user_id) WHERE keluar_pada IS NULL;

-- C. Pesan — teks/gambar/dokumen + pesan sistem (riwayat perubahan anggota grup).
CREATE TABLE pesan.pesan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  percakapan_id uuid NOT NULL REFERENCES pesan.percakapan (id) ON DELETE CASCADE,
  pengirim_id uuid NOT NULL REFERENCES v9.user_accounts (id),
  jenis text NOT NULL DEFAULT 'teks' CHECK (jenis IN ('teks', 'gambar', 'dokumen', 'sistem')),
  isi text NOT NULL DEFAULT '',
  balas_ke_id uuid REFERENCES pesan.pesan (id) ON DELETE SET NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diubah_pada timestamptz,
  dihapus_pada timestamptz,
  ditarik_pada timestamptz,
  CHECK (length(isi) <= 4000)
);

CREATE INDEX pesan_perca_waktu_idx ON pesan.pesan (percakapan_id, dibuat_pada DESC, id DESC);
CREATE INDEX pesan_pengirim_idx ON pesan.pesan (pengirim_id, dibuat_pada DESC);

-- D. Tanda terima/dibaca — status pesan akurat (mengirim→terkirim→dibaca; "diterima perangkat" tanpa infra push disamakan dengan terkirim).
CREATE TABLE pesan.pembaca (
  pesan_id uuid NOT NULL REFERENCES pesan.pesan (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  terkirim_pada timestamptz NOT NULL DEFAULT now(),
  dibaca_pada timestamptz,
  PRIMARY KEY (pesan_id, user_id)
);

CREATE INDEX pesan_pembaca_user_idx ON pesan.pembaca (user_id, dibaca_pada);

-- E. Lampiran — file_service existing (v9.file_assets), validasi jenis & ukuran di sisi aplikasi.
CREATE TABLE pesan.lampiran (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pesan_id uuid NOT NULL REFERENCES pesan.pesan (id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES v9.file_assets (id) ON DELETE RESTRICT,
  nama_berkas text NOT NULL,
  mime_type text NOT NULL,
  ukuran bigint NOT NULL CHECK (ukuran BETWEEN 1 AND 3145728),
  UNIQUE (pesan_id, asset_id),
  CHECK (length(btrim(nama_berkas)) BETWEEN 1 AND 180)
);

CREATE INDEX pesan_lampiran_asset_idx ON pesan.lampiran (asset_id);

-- F. Permintaan pesan — DM pertama tidak otomatis menjadi percakapan aktif.
CREATE TABLE pesan.permintaan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  percakapan_id uuid NOT NULL REFERENCES pesan.percakapan (id) ON DELETE CASCADE,
  pengirim_id uuid NOT NULL REFERENCES v9.user_accounts (id),
  penerima_id uuid NOT NULL REFERENCES v9.user_accounts (id),
  status text NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'diterima', 'ditolak', 'diblokir')),
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diselesaikan_pada timestamptz,
  CHECK (pengirim_id <> penerima_id)
);

CREATE UNIQUE INDEX pesan_permintaan_terbuka_unik_idx
  ON pesan.permintaan (percakapan_id) WHERE status = 'menunggu';
CREATE INDEX pesan_permintaan_penerima_idx
  ON pesan.permintaan (penerima_id, status, dibuat_pada DESC);

-- G/H. Preferensi pesan — SATU sistem preferensi (bagian 08 Sosial & 09/10 Komunikasi).
CREATE TABLE pesan.preferensi (
  user_id uuid PRIMARY KEY REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  izin_permintaan_pesan text NOT NULL DEFAULT 'semua'
    CHECK (izin_permintaan_pesan IN ('semua', 'diikuti', 'tidak_ada')),
  izin_pengikut text NOT NULL DEFAULT 'semua' CHECK (izin_pengikut IN ('semua', 'tidak_ada')),
  tampilkan_status_online boolean NOT NULL DEFAULT true,
  tampilkan_terakhir_dilihat boolean NOT NULL DEFAULT true,
  tanda_baca boolean NOT NULL DEFAULT true,
  indikator_mengetik boolean NOT NULL DEFAULT true,
  notifikasi_pesan boolean NOT NULL DEFAULT true,
  notifikasi_grup boolean NOT NULL DEFAULT true,
  notifikasi_permintaan boolean NOT NULL DEFAULT true,
  pratinjau_pesan boolean NOT NULL DEFAULT true,
  suara_notifikasi boolean NOT NULL DEFAULT true,
  email_ringkasan boolean NOT NULL DEFAULT false,
  diperbarui_pada timestamptz NOT NULL DEFAULT now()
);

-- I. Blokir — ditegakkan server-side pada semua jalur kirim & permintaan.
CREATE TABLE pesan.blokir (
  pemblokir_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  diblokir_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pemblokir_id, diblokir_id),
  CHECK (pemblokir_id <> diblokir_id)
);

-- Pesan yang disembunyikan per-orang ("hapus untuk diri sendiri" — bukan untuk semua).
CREATE TABLE pesan.sembunyi (
  pesan_id uuid NOT NULL REFERENCES pesan.pesan (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pesan_id, user_id)
);

-- Antrean ringkasan email pesan — batching harian oleh cron existing,
-- tanpa isi pesan sensitif (dedupe_key mencegah email ganda).
CREATE TABLE pesan.email_ringkasan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  dedupe_key text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sending', 'accepted', 'failed')),
  attempts int NOT NULL DEFAULT 0,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diproses_pada timestamptz
);

CREATE INDEX pesan_email_ringkasan_antre_idx ON pesan.email_ringkasan (state, dibuat_pada);

GRANT SELECT, INSERT, UPDATE, DELETE ON
  pesan.percakapan, pesan.peserta, pesan.pesan, pesan.pembaca,
  pesan.lampiran, pesan.permintaan, pesan.preferensi, pesan.blokir,
  pesan.sembunyi, pesan.email_ringkasan
  TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0079_pesan_chat_messaging.sql', 'sha256:pesan-chat-messaging-20261210')
ON CONFLICT (name) DO NOTHING;
