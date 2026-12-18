-- Langkah 37 — papan rekrutmen anggota baru: kartu calon anggota dengan alur
-- prospek → dihubungi → mendaftar → diterima/ditolak, plus catatan tindak
-- lanjut berjejak. Kartu dapat ditautkan ke formulir minat (membership_interests)
-- atau dibuat manual untuk calon dari kegiatan/luring. Kartu bersifat
-- append-only: identitas kartu tidak dapat diubah dan tidak dapat dihapus;
-- perpindahan tahap & catatan tersimpan sebagai baris pembaruan + audit.

CREATE SEQUENCE IF NOT EXISTS v9.member_recruitment_reference_seq;

CREATE TABLE IF NOT EXISTS v9.member_recruitment_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'RKT-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.member_recruitment_reference_seq')::text, 6, '0')
  ),
  candidate_name text NOT NULL CHECK (length(btrim(candidate_name)) BETWEEN 3 AND 160),
  phone text NOT NULL CHECK (length(btrim(phone)) BETWEEN 8 AND 40),
  source text NOT NULL
    CHECK (source IN ('warga', 'anggota-lama', 'website', 'media-sosial', 'kegiatan', 'lainnya')),
  interest_id uuid REFERENCES v9.membership_interests(id) ON DELETE SET NULL,
  stage text NOT NULL DEFAULT 'prospek'
    CHECK (stage IN ('prospek', 'dihubungi', 'mendaftar', 'diterima', 'ditolak')),
  notes text CHECK (notes IS NULL OR length(btrim(notes)) <= 2000),
  moved_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (interest_id)
);

CREATE INDEX IF NOT EXISTS member_recruitment_cards_org_stage_idx
  ON v9.member_recruitment_cards (organization_id, stage, moved_at DESC);

CREATE TABLE IF NOT EXISTS v9.member_recruitment_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  card_id uuid NOT NULL REFERENCES v9.member_recruitment_cards(id) ON DELETE CASCADE,
  note text NOT NULL CHECK (length(btrim(note)) BETWEEN 2 AND 2000),
  stage_after text CHECK (stage_after IS NULL OR stage_after IN ('prospek', 'dihubungi', 'mendaftar', 'diterima', 'ditolak')),
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS member_recruitment_updates_card_idx
  ON v9.member_recruitment_updates (card_id, created_at DESC);

-- Identitas kartu (referensi, pembuat, waktu pembuatan) immutable; tahap,
-- catatan, dan tautan formulir diperbarui lewat aksi ber-audit. DELETE tidak
-- diblokir agar ON DELETE CASCADE tetap berfungsi.
CREATE OR REPLACE FUNCTION v9.protect_member_recruitment_card()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
      OR NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'recruitment card identity is immutable';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS protect_member_recruitment_card ON v9.member_recruitment_cards;
CREATE TRIGGER protect_member_recruitment_card
  BEFORE UPDATE ON v9.member_recruitment_cards
  FOR EACH ROW EXECUTE FUNCTION v9.protect_member_recruitment_card();

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.member_recruitment_cards TO v9_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON v9.member_recruitment_updates TO v9_app;
GRANT SELECT, UPDATE ON SEQUENCE v9.member_recruitment_reference_seq TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0107_member_recruitment_board.sql', 'sha256:member-recruitment-board-20261230')
ON CONFLICT (name) DO NOTHING;
