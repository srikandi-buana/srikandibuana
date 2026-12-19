-- 0117 — Sensor IoT kolam & lahan (langkah 49).
--
-- Perangkat sensor mendaftar dengan token (hanya hash yang disimpan), lalu
-- mengirim pembacaan lewat API. Ambang batas diisi pengurus per perangkat
-- (TIDAK ada ambang bawaan yang dikarang). Pelanggaran ambang membuka
-- peringatan yang menutup otomatis saat kondisi kembali aman.
-- Pembacaan bersifat apa adanya: nilai di luar batas wajar metrik ditolak
-- (sensor rusak/typo), bukan "dibersihkan".

CREATE TABLE IF NOT EXISTS v9.sensor_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  device_code text NOT NULL,
  name text NOT NULL,
  target_kind text NOT NULL CHECK (target_kind IN ('lahan', 'kolam', 'kandang', 'lainnya')),
  target_label text NOT NULL DEFAULT '',
  location_note text NOT NULL DEFAULT '',
  secret_hash char(64) NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'retired')),
  thresholds jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(thresholds) = 'object'),
  last_seen_at timestamptz,
  created_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, device_code),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications (field_key, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS sensor_devices_org_idx
  ON v9.sensor_devices (organization_id, status);

CREATE TABLE IF NOT EXISTS v9.sensor_readings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE RESTRICT,
  device_id uuid NOT NULL REFERENCES v9.sensor_devices (id) ON DELETE CASCADE,
  metric text NOT NULL CHECK (char_length(metric) BETWEEN 2 AND 40),
  value double precision NOT NULL CHECK (value >= -1000000 AND value <= 1000000),
  unit text NOT NULL DEFAULT '',
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sensor_readings_device_time_idx
  ON v9.sensor_readings (device_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS sensor_readings_org_metric_time_idx
  ON v9.sensor_readings (organization_id, metric, recorded_at DESC);

CREATE TABLE IF NOT EXISTS v9.sensor_alerts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE RESTRICT,
  device_id uuid NOT NULL REFERENCES v9.sensor_devices (id) ON DELETE CASCADE,
  metric text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('di_batas_atas', 'di_batas_bawah')),
  value double precision NOT NULL,
  min_value double precision,
  max_value double precision,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE INDEX IF NOT EXISTS sensor_alerts_open_idx
  ON v9.sensor_alerts (device_id, metric, opened_at DESC)
  WHERE closed_at IS NULL;

GRANT SELECT, INSERT, UPDATE ON v9.sensor_devices TO v9_app;
GRANT SELECT, INSERT ON v9.sensor_readings TO v9_app;
GRANT SELECT, INSERT, UPDATE ON v9.sensor_alerts TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0117_sensor_readings.sql', 'sha256:sensor-readings-20261230')
ON CONFLICT (name) DO NOTHING;
