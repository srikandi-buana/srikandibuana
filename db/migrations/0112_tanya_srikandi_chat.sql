-- 0112_tanya_srikandi_chat.sql — "Tanya Srikandi" chatbot (LLM API).
--
-- Riwayat percakapan asisten AI internal: setiap pertanyaan pengguna dan
-- jawaban asisten tercatat apa adanya beserta status pengiriman yang jujur
-- (sent | unavailable | failed) — kegagalan layanan AI tidak pernah diubah
-- menjadi jawaban palsu. Tabel ini adalah log percakapan sekaligus akuntabilitas
-- jawaban, sehingga tidak diperlukan baris audit terpisah per pesan.

CREATE TABLE IF NOT EXISTS v9.tanya_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Percakapan baru' CHECK (char_length(title) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tanya_conversations_user_idx
  ON v9.tanya_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS v9.tanya_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations (id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES v9.tanya_conversations (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 8000),
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'unavailable', 'failed')),
  detail text CHECK (char_length(detail) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tanya_messages_conv_idx
  ON v9.tanya_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS tanya_messages_user_idx
  ON v9.tanya_messages (user_id, created_at DESC);

-- v9_app hanya butuh SELECT/INSERT percakapan-pesan + UPDATE judul & stempel waktu.
GRANT SELECT, INSERT, UPDATE ON v9.tanya_conversations TO v9_app;
GRANT SELECT, INSERT ON v9.tanya_messages TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0112_tanya_srikandi_chat.sql', 'sha256:tanya-srikandi-chat-20261230')
ON CONFLICT (name) DO NOTHING;
