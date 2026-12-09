-- 0075 — Lampiran kabar: tautan, foto, dan dokumen pada komunitas.topik.
--
-- Kabar (topik berjenis 'status') kini mendukung lampiran seperti rujukan
-- UI/UX 2026-12-09. Foto & dokumen memakai layanan berkas organisasi yang
-- sama (v9.file_assets — Cloudinary atau fallback v9.file_blobs, disajikan
-- lewat /api/files/[id] dengan cakupan 'organization' agar seangkatan dapat
-- melihatnya di feed). Tautan disimpan sebagai URL.

CREATE TABLE IF NOT EXISTS komunitas.lampiran (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topik_id uuid NOT NULL REFERENCES komunitas.topik (id) ON DELETE CASCADE,
  jenis text NOT NULL CHECK (jenis IN ('foto', 'dokumen', 'tautan')),
  asset_id uuid REFERENCES v9.file_assets (id) ON DELETE RESTRICT,
  judul text NOT NULL,
  url text,
  urutan int NOT NULL DEFAULT 0,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lampiran_sumber_check CHECK (
    (jenis = 'tautan' AND url IS NOT NULL AND asset_id IS NULL)
    OR (jenis IN ('foto', 'dokumen') AND asset_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS lampiran_topik_idx ON komunitas.lampiran (topik_id, urutan);

GRANT SELECT, INSERT, DELETE ON komunitas.lampiran TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0075_community_kabar_attachments.sql', 'sha256:komunitas-kabar-lampiran-20261209')
ON CONFLICT (name) DO NOTHING;
