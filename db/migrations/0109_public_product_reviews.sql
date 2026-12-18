-- Langkah 39 — ulasan agribisnis publik (moderasi). Ulasan pengunjung untuk
-- produk katalog (`v9.business_products`) yang tayang publik. Setiap ulasan
-- masuk sebagai 'pending' dan hanya tayang setelah dimoderasi (terbit/tolak/
-- sembunyikan) oleh petugas berwenang. Isi ulasan bersifat tetap (append-only)
-- — yang boleh berubah hanya status moderasi + penanda moderator.

CREATE TABLE IF NOT EXISTS v9.business_product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reviewer_name text NOT NULL,
  reviewer_contact text,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'published', 'rejected', 'hidden')),
  moderated_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  moderated_at timestamptz,
  moderation_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (product_id, organization_id, field_key)
    REFERENCES v9.business_products(id, organization_id, field_key) ON DELETE CASCADE,
  CHECK (length(btrim(reviewer_name)) BETWEEN 2 AND 80),
  CHECK (reviewer_contact IS NULL OR length(btrim(reviewer_contact)) BETWEEN 3 AND 200),
  CHECK (length(btrim(body)) BETWEEN 2 AND 1000),
  CHECK (moderation_note IS NULL OR length(moderation_note) <= 500),
  -- Status termoderasi wajib membawa penanda moderator; 'pending' tanpa penanda.
  CHECK (
    (status IN ('published', 'rejected', 'hidden') AND moderated_by IS NOT NULL AND moderated_at IS NOT NULL)
    OR (status = 'pending' AND moderated_by IS NULL AND moderated_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS product_reviews_tayang_idx
  ON v9.business_product_reviews (product_id, created_at DESC)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS product_reviews_antrian_idx
  ON v9.business_product_reviews (organization_id, status, created_at DESC);

-- Append-only: isi ulasan tak dapat diubah/dihapus; hanya kolom moderasi yang
-- boleh diperbarui oleh aksi moderasi berwenang.
CREATE OR REPLACE FUNCTION v9.protect_product_review() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Ulasan produk bersifat tetap dan tidak dapat dihapus.';
  END IF;
  IF NEW.product_id <> OLD.product_id
    OR NEW.organization_id <> OLD.organization_id
    OR NEW.field_key <> OLD.field_key
    OR NEW.reviewer_name IS DISTINCT FROM OLD.reviewer_name
    OR NEW.reviewer_contact IS DISTINCT FROM OLD.reviewer_contact
    OR NEW.rating <> OLD.rating
    OR NEW.body IS DISTINCT FROM OLD.body
    OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Isi ulasan produk tidak dapat diubah setelah dikirim.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS protect_product_review ON v9.business_product_reviews;
CREATE TRIGGER protect_product_review
  BEFORE UPDATE OR DELETE ON v9.business_product_reviews
  FOR EACH ROW EXECUTE FUNCTION v9.protect_product_review();

GRANT SELECT, INSERT ON v9.business_product_reviews TO v9_app;
GRANT UPDATE (status, moderated_by, moderated_at, moderation_note) ON v9.business_product_reviews TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0109_public_product_reviews.sql', 'sha256:public-product-reviews-20261230')
ON CONFLICT (name) DO NOTHING;
