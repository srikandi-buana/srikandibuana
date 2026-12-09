-- Horizon 1 ketertelusuran produk: cerita petani, asal usaha, label mitra.
-- Kolom ini melengkapi etalase publik /produk/[slug] dengan bahan "cerita & QR"
-- tanpa mengubah makna kolom yang sudah ada.

ALTER TABLE v9.business_products
  ADD COLUMN IF NOT EXISTS origin_label text,
  ADD COLUMN IF NOT EXISTS farmer_story text,
  ADD COLUMN IF NOT EXISTS partner_labels text[] NOT NULL DEFAULT '{}';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'business_products_origin_label_len'
      AND conrelid = 'v9.business_products'::regclass
  ) THEN
    ALTER TABLE v9.business_products
      ADD CONSTRAINT business_products_origin_label_len
      CHECK (origin_label IS NULL OR length(btrim(origin_label)) BETWEEN 2 AND 160);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'business_products_farmer_story_len'
      AND conrelid = 'v9.business_products'::regclass
  ) THEN
    ALTER TABLE v9.business_products
      ADD CONSTRAINT business_products_farmer_story_len
      CHECK (farmer_story IS NULL OR (length(btrim(farmer_story)) BETWEEN 10 AND 4000));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'business_products_partner_labels_size'
      AND conrelid = 'v9.business_products'::regclass
  ) THEN
    ALTER TABLE v9.business_products
      ADD CONSTRAINT business_products_partner_labels_size
      CHECK (cardinality(partner_labels) <= 10);
  END IF;
END $$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0060_product_story_traceability.sql', 'sha256:product-story-traceability-v1')
ON CONFLICT (name) DO NOTHING;
