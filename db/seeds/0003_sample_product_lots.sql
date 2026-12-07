-- DATA CONTOH (lanjutan 0001/0002): lot panen untuk ketertelusuran Horizon 2.
-- Koordinat geolokasi adalah titik perkiraan tingkat desa — ganti dengan pengukuran
-- petak sebenarnya bila diperlukan untuk keperluan pembeli/EUDR. Bukan data final.

INSERT INTO v9.business_product_lots (
  organization_id, field_key, product_id, lot_code, slug, harvest_date,
  plot_label, geo_point, quantity_label, notes,
  status, publication_status, published_by, published_at, created_by, updated_by
)
SELECT '608ca078-8e53-40c3-aa90-bc32c2bf5757', 'usaha', product.id, s.lot_code, s.slug, s.harvest_date::date,
       s.plot_label, s.geo_point, s.quantity_label, s.notes,
       'active', 'published', 'e9bdf031-515b-41ce-b3e2-570bdfe4291e', now(),
       'e9bdf031-515b-41ce-b3e2-570bdfe4291e', 'e9bdf031-515b-41ce-b3e2-570bdfe4291e'
FROM v9.business_products AS product
INNER JOIN (
  SELECT 'SB-KRK-001' AS sku, 'LOT-2026-001' AS lot_code, 'lot-2026-001' AS slug,
         '2026-11-20' AS harvest_date,
         'Kebun pekarangan barat Dusun Gintung' AS plot_label,
         '-6.9512, 110.1287 (titik perkiraan desa)' AS geo_point,
         '18 kg pisang kepok' AS quantity_label,
         'Panen pagi oleh ibu-ibu anggota; pisang diolah menjadi keripik pada hari yang sama.' AS notes
  UNION ALL SELECT 'SB-SYR-003', 'LOT-2026-002', 'lot-2026-002', '2026-11-27',
         'Bedeng kelompok dekat Balai Dusun Gintung',
         '-6.9498, 110.1305 (titik perkiraan desa)',
         '42 kg aneka sayur',
         'Panen bergilir pagi hari; sayur disortir dan dikemas langsung tanpa menginap di tengkulak.'
  UNION ALL SELECT 'SB-SBL-002', 'LOT-2026-003', 'lot-2026-003', '2026-11-25',
         'Dapur bersama Dusun Gintung',
         '-6.9505, 110.1298 (titik perkiraan desa)',
         '60 botol @200 g',
         'Produksi sambal batch mingguan; cabai dari bedeng anggota, dimasak terbatas agar tetap segar.'
) AS s ON s.sku = product.sku
WHERE product.organization_id = '608ca078-8e53-40c3-aa90-bc32c2bf5757'
  AND NOT EXISTS (
    SELECT 1 FROM v9.business_product_lots AS prior
    WHERE prior.organization_id = product.organization_id AND prior.lot_code = s.lot_code
  );

INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
SELECT '608ca078-8e53-40c3-aa90-bc32c2bf5757', 'e9bdf031-515b-41ce-b3e2-570bdfe4291e',
       'business_product_lot.created', 'business_product_lot', lot.id::text,
       jsonb_build_object('lot_code', lot.lot_code, 'slug', lot.slug, 'note', 'data contoh Horizon 2')
FROM v9.business_product_lots AS lot
WHERE lot.organization_id = '608ca078-8e53-40c3-aa90-bc32c2bf5757'
  AND lot.lot_code LIKE 'LOT-%'
  AND NOT EXISTS (
    SELECT 1 FROM v9.audit_events AS prior
    WHERE prior.action = 'business_product_lot.created' AND prior.entity_id = lot.id::text
  );
