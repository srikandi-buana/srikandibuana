-- Galeri foto produk usaha (Horizon 1 lanjutan): mockup kemasan + foto isi
-- ditampilkan sebagai galeri di halaman publik produk. Satu baris = satu gambar.
-- ON DELETE CASCADE agar foto ikut terhapus saat produk dihapus.

CREATE TABLE IF NOT EXISTS v9.business_product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  product_id uuid NOT NULL,
  image_path text NOT NULL CHECK (length(image_path) BETWEEN 1 AND 300),
  alt_text text CHECK (alt_text IS NULL OR length(alt_text) <= 200),
  caption text CHECK (caption IS NULL OR length(caption) <= 200),
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 19),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT business_product_images_product_fk
    FOREIGN KEY (product_id, organization_id, field_key)
    REFERENCES v9.business_products(id, organization_id, field_key) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS business_product_images_product_idx
  ON v9.business_product_images (product_id, organization_id, position);

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.business_product_images TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0061_business_product_images.sql', 'sha256:business-product-images-v1')
ON CONFLICT (name) DO NOTHING;
