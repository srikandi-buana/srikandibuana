-- Forum komunitas publik: kategori topik dan apresiasi.
-- Kategori mengikuti contoh tampilan forum (Diskusi Aktif / Berbagi Pengetahuan /
-- Kolaborasi Nyata). Apresiasi adalah tanda suka, satu kali per akun per topik,
-- hanya untuk topik yang sudah terbit; dapat dicabut kembali oleh pemiliknya.

ALTER TABLE v9.member_community_topics
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'diskusi';

ALTER TABLE v9.member_community_topics
  DROP CONSTRAINT IF EXISTS member_community_topics_kind_check;

ALTER TABLE v9.member_community_topics
  ADD CONSTRAINT member_community_topics_kind_check
    CHECK (kind IN ('diskusi', 'pengetahuan', 'kolaborasi'));

CREATE TABLE IF NOT EXISTS v9.member_community_appreciations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  topic_id uuid NOT NULL REFERENCES v9.member_community_topics(id) ON DELETE CASCADE,
  membership_id uuid,
  author_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (topic_id, author_user_id)
);

COMMENT ON TABLE v9.member_community_appreciations IS
  'One appreciation per account per published community topic; toggled by its owner.';

-- The application role needs explicit table grants (pattern from 0029).
-- Toggle needs DELETE in addition to SELECT/INSERT.
GRANT SELECT, INSERT, DELETE ON TABLE v9.member_community_appreciations TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0059_member_community_categories_appreciation.sql', 'sha256:v9-community-categories-appreciation-20261203')
ON CONFLICT (name) DO NOTHING;
