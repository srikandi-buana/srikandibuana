-- Langkah 38 — obrolan grup per bidang: satu percakapan grup tetap per bidang
-- (organisasi/pertanian/pelatihan/usaha). Kolom `bidang` hanya melekat pada
-- grup (bukan percakapan pribadi) dan unik — satu grup resmi per bidang.
-- Keanggotaan bersifat terbuka bagi pengguna yang berhak atas bidang tersebut
-- (bergabung saat pertama membuka, diatur aplikasi).

ALTER TABLE pesan.percakapan ADD COLUMN IF NOT EXISTS bidang text;

ALTER TABLE pesan.percakapan DROP CONSTRAINT IF EXISTS percakapan_bidang_check;
ALTER TABLE pesan.percakapan
  ADD CONSTRAINT percakapan_bidang_check
  CHECK (bidang IS NULL OR (bidang IN ('organisasi', 'pertanian', 'pelatihan', 'usaha') AND jenis = 'grup'));

CREATE UNIQUE INDEX IF NOT EXISTS percakapan_bidang_unik_idx
  ON pesan.percakapan (bidang)
  WHERE bidang IS NOT NULL;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0108_pesan_grup_bidang.sql', 'sha256:pesan-grup-bidang-20261230')
ON CONFLICT (name) DO NOTHING;
