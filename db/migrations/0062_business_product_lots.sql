-- Horizon 2 ketertelusuran: lot panen per produk (petak → lot → produk).
-- Satu baris = satu lot panen dengan QR publiknya sendiri.
-- ON DELETE RESTRICT: riwayat lot adalah catatan ketertelusuran yang tidak boleh
-- hilang bersama produk; hapus lot terlebih dahulu bila memang perlu.

CREATE TABLE IF NOT EXISTS v9.business_product_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  product_id uuid NOT NULL,
  lot_code text NOT NULL CHECK (length(btrim(lot_code)) BETWEEN 2 AND 60),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(slug) BETWEEN 2 AND 120),
  harvest_date date,
  plot_label text CHECK (plot_label IS NULL OR length(btrim(plot_label)) BETWEEN 2 AND 160),
  geo_point text CHECK (geo_point IS NULL OR length(geo_point) <= 120),
  geo_polygon text CHECK (geo_polygon IS NULL OR length(geo_polygon) <= 2000),
  quantity_label text CHECK (quantity_label IS NULL OR length(btrim(quantity_label)) BETWEEN 1 AND 80),
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  publication_status text NOT NULL DEFAULT 'private'
    CHECK (publication_status IN ('private', 'published', 'hidden')),
  published_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  UNIQUE (organization_id, lot_code),
  UNIQUE (organization_id, slug),
  FOREIGN KEY (product_id, organization_id, field_key)
    REFERENCES v9.business_products(id, organization_id, field_key) ON DELETE RESTRICT,
  CONSTRAINT business_product_lots_publication_ck CHECK (
    (publication_status = 'published' AND published_by IS NOT NULL AND published_at IS NOT NULL)
    OR (publication_status <> 'published' AND published_at IS NULL AND published_by IS NULL)
  ),
  CONSTRAINT business_product_lots_geo_point_len CHECK (geo_point IS NULL OR length(btrim(geo_point)) >= 3)
);

CREATE INDEX IF NOT EXISTS business_product_lots_product_idx
  ON v9.business_product_lots (product_id, organization_id, harvest_date DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.business_product_lots TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0062_business_product_lots.sql', 'sha256:business-product-lots-v1')
ON CONFLICT (name) DO NOTHING;
