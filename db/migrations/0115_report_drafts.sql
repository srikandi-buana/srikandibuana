-- 0115_report_drafts.sql — Bantuan AI untuk penyusunan laporan (langkah 45).
--
-- Draf laporan organisasi yang disusun AI di atas ringkasan data nyata,
-- lalu disunting petugas. `ai_status` (sent | unavailable | failed) mencatat
-- dengan jujur bagaimana draf awal dihasilkan — kegagalan layanan AI tidak
-- pernah disamarkan menjadi draf palsu; teks yang tersimpan tetap apa adanya.

CREATE TABLE IF NOT EXISTS v9.report_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  period_label text NOT NULL CHECK (char_length(period_label) BETWEEN 1 AND 80),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 50000),
  ai_status text NOT NULL CHECK (ai_status IN ('sent', 'unavailable', 'failed')),
  ai_detail text CHECK (char_length(ai_detail) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_drafts_org_idx
  ON v9.report_drafts (organization_id, updated_at DESC);

GRANT SELECT, INSERT, UPDATE ON v9.report_drafts TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0115_report_drafts.sql', 'sha256:report-drafts-20261230')
ON CONFLICT (name) DO NOTHING;
