-- 0116_member_checkins.sql — Absensi GPS anggota (langkah 46).
--
-- Check-in anggota dengan koordinat GPS apa adanya (latitude, longitude,
-- akurasi perangkat). Koordinat disimpan apa adanya untuk verifikasi —
-- TIDAK ADA klaim "hadir di lokasi" palsu: validasi hanya memastikan
-- koordinat masuk akal (wilayah Indonesia) dan akurasi perangkat wajar.
-- `ref_id` (opsional) menautkan check-in ke kegiatan/pelatihan/rapat
-- terkait; tanpa tautan, check-in tetap tercatat sebagai 'mandiri'.

CREATE TABLE IF NOT EXISTS v9.member_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('kegiatan', 'pelatihan', 'rapat', 'mandiri')),
  ref_id uuid,
  latitude numeric(9,6) NOT NULL,
  longitude numeric(9,6) NOT NULL,
  accuracy_m numeric(8,2) NOT NULL,
  note text CHECK (char_length(note) <= 300),
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (latitude BETWEEN -11.0 AND 6.2),
  CHECK (longitude BETWEEN 95.0 AND 141.2),
  CHECK (accuracy_m > 0 AND accuracy_m <= 5000)
);

CREATE INDEX IF NOT EXISTS member_checkins_user_idx
  ON v9.member_checkins (user_id, checked_in_at DESC);
CREATE INDEX IF NOT EXISTS member_checkins_org_idx
  ON v9.member_checkins (organization_id, created_at DESC);

GRANT SELECT, INSERT ON v9.member_checkins TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0116_member_checkins.sql', 'sha256:member-checkins-20261230')
ON CONFLICT (name) DO NOTHING;
